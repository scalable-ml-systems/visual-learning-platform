const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const test = require("node:test");
const commandsPath = path.resolve("scripts/curriculum/commands.cjs");

function childWrite(target, id) {
  return new Promise((resolve, reject) => {
    const source = `const {writeManifest}=require(${JSON.stringify(commandsPath)});writeManifest({version:1,lessons:{[${JSON.stringify(id)}]:{lessonId:${JSON.stringify(id)},status:"authored",inputHash:${JSON.stringify(id)},lastUpdated:new Date().toISOString()}}},{manifestPath:${JSON.stringify(target)},lockTimeoutMs:10000});`;
    const child = spawn(process.execPath, ["-e", source], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.once("error", reject);
    child.once("close", (code) =>
      code === 0 ? resolve() : reject(Error(stderr || `writer exited ${code}`)),
    );
  });
}

test("concurrent atomic manifest writes preserve every independent lesson update", async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "manifest-race-"));
  const target = path.join(folder, "manifest.json");
  try {
    fs.writeFileSync(
      target,
      JSON.stringify({
        version: 1,
        lessons: {
          existing: {
            lessonId: "existing",
            status: "rendered",
            lastUpdated: new Date().toISOString(),
          },
        },
      }),
    );
    await Promise.all(
      Array.from({ length: 12 }, (_, index) =>
        childWrite(target, `lesson-${index}`),
      ),
    );
    const manifest = JSON.parse(fs.readFileSync(target, "utf8"));
    assert.equal(Object.keys(manifest.lessons).length, 13);
    assert.equal(manifest.lessons.existing.status, "rendered");
    for (let index = 0; index < 12; index++)
      assert.equal(
        manifest.lessons[`lesson-${index}`].inputHash,
        `lesson-${index}`,
      );
    assert.equal(fs.existsSync(`${target}.lock`), false);
    assert.deepEqual(
      fs.readdirSync(folder).filter((file) => file.endsWith(".tmp")),
      [],
    );
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
