const { createHash } = require("node:crypto");
const fs = require("node:fs");
const validate = require("./validate.cjs");

function approvalFor(approval, revision) {
  return approval?.revision === revision &&
    typeof approval.reviewer === "string" &&
    approval.reviewer.trim() &&
    approval.confirmed === true
    ? { status: "approved", reviewer: approval.reviewer.trim() }
    : { status: "draft", reviewer: null };
}

function registrationFor(approval, revision, draftOnly = false) {
  return draftOnly
    ? { status: "draft", reviewer: null }
    : approvalFor(approval, revision);
}

function register(id) {
  if (id === "equivalent-fractions") return;
  const lesson = validate(id, true);
  const source = fs.readFileSync(
    `animations/${lesson.animation.source}`,
    "utf8",
  );
  const report = validate.auditLesson(lesson, source);
  const dir = `animations/.cache/${id}-video`;
  const manifest = JSON.parse(fs.readFileSync(`${dir}/lesson.json`, "utf8"));
  if (!require("node:util").isDeepStrictEqual(manifest, lesson))
    throw Error("Content changed during render. Rebuild.");
  const timing = JSON.parse(
    fs.readFileSync(`${dir}/timeline.json`, "utf8"),
  ).map((s) => s.timing);
  const hash = createHash("sha256").update(
    JSON.stringify({ lesson, report, timing, source }),
  );
  for (const asset of [lesson.video, lesson.captions, lesson.poster])
    hash.update(fs.readFileSync(`public${asset}`));
  const revision = hash.digest("hex");
  const approvals = JSON.parse(
    fs.readFileSync("curriculum/approvals.json", "utf8"),
  );
  const entry = {
    lesson,
    report,
    timing,
    revision,
    ...registrationFor(
      approvals[id],
      revision,
      process.env.VISUAL_DRAFT_ONLY === "1",
    ),
  };
  const path = "lessons/visual-catalog.json";
  const catalog = JSON.parse(fs.readFileSync(path, "utf8")).filter(
    (e) => e.lesson.id !== id,
  );
  catalog.push(entry);
  catalog.sort((a, b) => a.lesson.id.localeCompare(b.lesson.id));
  const temp = `lessons/visual-catalog-${process.pid}.json`;
  fs.writeFileSync(temp, JSON.stringify(catalog));
  fs.renameSync(temp, path);
  console.log(`${entry.status} /review/visual/${id} (${revision})`);
}
module.exports = approvalFor;
module.exports.registrationFor = registrationFor;
module.exports.register = register;
if (require.main === module) register(process.argv[2]);
