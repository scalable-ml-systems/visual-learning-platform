const { spawnSync } = require("node:child_process");
const path = require("node:path");

const root = path.resolve(__dirname, "../..");
const commands = [
  ["Instructional QA", "instructional-quality.cjs", ["all"]],
  ["Narration and pacing QA", "pacing-quality.cjs", ["all"]],
];
let failed = false;
for (const [label, script, args] of commands) {
  process.stdout.write(`\n=== ${label} ===\n`);
  const result = spawnSync(
    process.execPath,
    [path.join(__dirname, script), ...args],
    {
      cwd: root,
      stdio: "inherit",
    },
  );
  if (result.error || result.status !== 0) failed = true;
}
process.exitCode = failed ? 1 : 0;
