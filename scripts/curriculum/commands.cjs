const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { z } = require("zod");

const root = process.cwd();
const dataRoot = path.join(root, "curriculum");
const stateDir = path.join(dataRoot, ".production");
const manifestPath = path.join(stateDir, "manifest.json");
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const reference = z
  .object({
    id: slug,
    source: z.string().url(),
    title: z.string().min(1),
    approved: z.boolean(),
  })
  .strict();
const lessonSchema = z
  .object({
    id: slug,
    sequence: z.number().int().positive(),
    title: z.string().min(1),
    standard: z.string().min(1),
    gradeNote: z.string().optional(),
    prerequisites: z.array(slug),
    durationSeconds: z.number().int().positive(),
    vocabulary: z.array(slug).min(1),
    assessmentQuestions: z.literal(4),
  })
  .strict();
const unitSchema = z
  .object({
    curriculumId: slug,
    subject: z.string().min(1),
    grade: z.number().int().min(1).max(12),
    unit: z.string().min(1),
    learningObjectives: z.array(z.string().min(1)).min(1),
    standards: z
      .array(
        z
          .object({ id: z.string().min(1), lessons: z.array(slug).min(1) })
          .strict(),
      )
      .min(1),
    references: z.array(reference).min(1),
    lessons: z.array(lessonSchema).min(1),
    instructionalStyle: z.string().min(1),
  })
  .strict();

function unitFile(id) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id || ""))
    throw Error("Expected curriculum ID");
  const matches = [];
  for (const subject of fs.readdirSync(dataRoot, { withFileTypes: true })) {
    if (!subject.isDirectory()) continue;
    const subjectPath = path.join(dataRoot, subject.name);
    for (const grade of fs.readdirSync(subjectPath, { withFileTypes: true })) {
      if (!grade.isDirectory() || !/^grade\d+$/.test(grade.name)) continue;
      const candidate = path.join(subjectPath, grade.name, `${id}.yaml`);
      if (fs.existsSync(candidate)) matches.push(candidate);
    }
  }
  if (!matches.length) throw Error(`Curriculum not found: ${id}`);
  if (matches.length > 1) throw Error(`Curriculum ID is ambiguous: ${id}`);
  return matches[0];
}
function readManifest() {
  if (!fs.existsSync(manifestPath)) return { version: 1, lessons: {} };
  const data = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  if (data.version !== 1 || !data.lessons || typeof data.lessons !== "object")
    throw Error("Invalid production manifest");
  return data;
}
function writeManifest(manifest, options = {}) {
  const destination = options.manifestPath ?? manifestPath;
  const lockPath = options.lockPath ?? `${destination}.lock`;
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  let lockFd;
  const deadline = Date.now() + (options.lockTimeoutMs ?? 10000);
  const waitBuffer = new Int32Array(new SharedArrayBuffer(4));
  while (lockFd === undefined) {
    try {
      lockFd = fs.openSync(lockPath, "wx", 0o600);
      fs.writeFileSync(
        lockFd,
        JSON.stringify({
          pid: process.pid,
          startedAt: new Date().toISOString(),
        }),
      );
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      try {
        const lock = JSON.parse(fs.readFileSync(lockPath, "utf8"));
        let alive = false;
        try {
          process.kill(lock.pid, 0);
          alive = true;
        } catch (pidError) {
          if (pidError.code !== "ESRCH") alive = true;
        }
        if (!alive) fs.rmSync(lockPath, { force: true });
      } catch (readError) {
        if (readError.code === "ENOENT") continue;
        const age = Date.now() - fs.statSync(lockPath).mtimeMs;
        if (age > 30000) fs.rmSync(lockPath, { force: true });
      }
      if (Date.now() >= deadline)
        throw Error(
          `Timed out waiting for production manifest lock ${lockPath}`,
        );
      Atomics.wait(waitBuffer, 0, 0, 20);
    }
  }

  try {
    const latest = fs.existsSync(destination)
      ? JSON.parse(fs.readFileSync(destination, "utf8"))
      : { version: 1, lessons: {} };
    if (
      latest.version !== 1 ||
      !latest.lessons ||
      typeof latest.lessons !== "object"
    )
      throw Error("Invalid production manifest during atomic update");
    const merged = {
      ...latest,
      ...manifest,
      version: 1,
      lessons: { ...latest.lessons },
    };
    for (const [lessonId, incoming] of Object.entries(manifest.lessons ?? {})) {
      const current = latest.lessons[lessonId];
      const incomingTime = Date.parse(incoming.lastUpdated ?? "") || 0;
      const currentTime = Date.parse(current?.lastUpdated ?? "") || 0;
      if (!current || incomingTime >= currentTime)
        merged.lessons[lessonId] = incoming;
    }
    const temporary = `${destination}.${process.pid}.${crypto.randomUUID()}.tmp`;
    const fd = fs.openSync(temporary, "wx", 0o600);
    try {
      fs.writeFileSync(fd, `${JSON.stringify(merged, null, 2)}\n`);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(temporary, destination);
  } finally {
    fs.closeSync(lockFd);
    fs.rmSync(lockPath, { force: true });
  }
}
function outputs(id) {
  const assetId = id === "three-states-of-matter" ? "states-of-matter" : id;
  const existing = path.join(root, "lessons", `${assetId}-video.json`);
  const catalog = path.join(root, "lessons", "visual-catalog.json");
  const registered =
    fs.existsSync(catalog) &&
    JSON.parse(fs.readFileSync(catalog, "utf8")).some(
      (x) => x.id === assetId || x.lesson?.id === assetId,
    );
  return {
    specification: fs.existsSync(existing) ? existing : null,
    catalog: registered ? catalog : null,
    video: fs.existsSync(path.join(root, "public", "videos", `${assetId}.mp4`))
      ? `/videos/${assetId}.mp4`
      : null,
  };
}
function upsertLessonRecord(
  manifest,
  {
    id,
    inputHash,
    outputPaths,
    validationErrors = [],
    now = new Date().toISOString(),
  },
) {
  const previous = manifest.lessons[id];
  const detectedStatus = outputPaths.video
    ? "rendered"
    : outputPaths.specification
      ? "authored"
      : "planned";
  const status =
    !previous || previous.status === "planned"
      ? detectedStatus
      : previous.status;
  manifest.lessons[id] = {
    ...(previous ?? {}),
    lessonId: id,
    status,
    version: previous
      ? previous.version + (previous.inputHash === inputHash ? 0 : 1)
      : 1,
    inputHash,
    ...(previous?.renderInputHash
      ? { renderInputHash: previous.renderInputHash }
      : {}),
    outputPaths: previous?.outputPaths
      ? { ...previous.outputPaths, ...outputPaths }
      : outputPaths,
    validationErrors,
    lastUpdated: now,
  };
  return manifest.lessons[id];
}
function analyzeUnit(unit) {
  unit = unitSchema.parse(unit);
  const errors = [];
  const ids = new Set();
  const sequences = new Set();
  const standardIds = new Set(unit.standards.map((s) => s.id));
  if (standardIds.size !== unit.standards.length)
    errors.push("Duplicate curriculum standard IDs");
  if (new Set(unit.references.map((r) => r.id)).size !== unit.references.length)
    errors.push("Duplicate reference IDs");
  for (const standard of unit.standards)
    for (const lessonId of standard.lessons) {
      if (!unit.lessons.some((l) => l.id === lessonId))
        errors.push(`Standard ${standard.id} names unknown lesson ${lessonId}`);
    }
  for (const lesson of unit.lessons) {
    if (ids.has(lesson.id)) errors.push(`Duplicate lesson ID ${lesson.id}`);
    ids.add(lesson.id);
    if (sequences.has(lesson.sequence))
      errors.push(`Duplicate lesson sequence ${lesson.sequence}`);
    sequences.add(lesson.sequence);
    const enrichment =
      lesson.standard === "supporting enrichment for 8.MS-PS1-1";
    if (!standardIds.has(lesson.standard) && !enrichment)
      errors.push(`${lesson.id} uses undeclared standard ${lesson.standard}`);
    if (
      !enrichment &&
      !unit.standards.some(
        (s) => s.id === lesson.standard && s.lessons.includes(lesson.id),
      )
    )
      errors.push(`${lesson.id} standard mapping is inconsistent`);
    if (enrichment && unit.standards.some((s) => s.lessons.includes(lesson.id)))
      errors.push(
        `${lesson.id} enrichment must not claim direct standards coverage`,
      );
    const standardGrade = Number(lesson.standard.match(/^(\d+)\./)?.[1]);
    const expectedNote =
      standardGrade >= 8
        ? "Grade 8 core material"
        : standardGrade >= 6
          ? `Grade ${standardGrade} prerequisite reinforcement`
          : `Foundational prerequisite (Grade ${standardGrade})`;
    if (lesson.gradeNote && lesson.gradeNote !== expectedNote)
      errors.push(`${lesson.id} needs the classification “${expectedNote}”`);
    if (standardGrade < 8 && lesson.gradeNote !== expectedNote)
      errors.push(`${lesson.id} needs the classification “${expectedNote}”`);
    for (const ref of unit.references)
      if (!ref.title || !ref.source)
        errors.push(`${lesson.id} has invalid reference metadata`);
  }
  for (const lesson of unit.lessons)
    for (const prereq of lesson.prerequisites) {
      if (!ids.has(prereq))
        errors.push(`${lesson.id} has missing prerequisite ${prereq}`);
      else if (prereq === lesson.id)
        errors.push(`${lesson.id} cannot require itself`);
      else if (
        unit.lessons.find((l) => l.id === prereq).sequence >= lesson.sequence
      )
        errors.push(`${lesson.id} prerequisite ${prereq} must appear earlier`);
    }
  const byId = new Map(unit.lessons.map((l) => [l.id, l]));
  const active = new Set();
  const done = new Set();
  function visit(lessonId) {
    if (active.has(lessonId)) {
      errors.push(`Circular prerequisite dependency at ${lessonId}`);
      return;
    }
    if (done.has(lessonId)) return;
    active.add(lessonId);
    for (const p of byId.get(lessonId)?.prerequisites || [])
      if (byId.has(p)) visit(p);
    active.delete(lessonId);
    done.add(lessonId);
  }
  for (const l of unit.lessons) visit(l.id);
  const refs = new Set(unit.references.map((r) => r.id));
  for (const l of unit.lessons)
    for (const word of l.vocabulary)
      if (word.length < 2)
        errors.push(`${l.id} has invalid vocabulary key ${word}`);
  return { unit, errors, refs };
}
function validate(id, options = {}) {
  const file = unitFile(id);
  const parsed = options.unit || null;
  if (!parsed)
    throw Error(
      "Parsed curriculum JSON must be provided on stdin by scripts/curriculum/run.sh",
    );
  const { unit, errors, refs } = analyzeUnit(parsed);
  const manifest = readManifest();
  const detected = unit.lessons.map((l) => {
    const existing = outputs(l.id);
    const priorStatus = manifest.lessons[l.id]?.status;
    const detectedStatus = existing.video
      ? "rendered"
      : existing.specification
        ? "authored"
        : "planned";
    return {
      id: l.id,
      existing,
      status:
        priorStatus && priorStatus !== "planned" ? priorStatus : detectedStatus,
    };
  });
  if (errors.length && !options.quiet)
    process.stderr.write(`${errors.map((e) => `- ${e}`).join("\n")}\n`);
  return { file, unit, errors, detected, refs };
}
function command(action, id, opts = {}) {
  const result = validate(id, { unit: opts.unit });
  const manifest = readManifest();
  if (result.errors.length) {
    const inputHash = require("node:crypto")
      .createHash("sha256")
      .update(fs.readFileSync(result.file))
      .digest("hex");
    for (const item of result.detected)
      upsertLessonRecord(manifest, {
        id: item.id,
        inputHash,
        outputPaths: item.existing,
        validationErrors: result.errors,
      });
    writeManifest(manifest);
    console.log(`INVALID ${id}: ${result.errors.length} error(s)`);
    process.exitCode = 1;
    return;
  }
  if (action === "validate") {
    const inputHash = require("node:crypto")
      .createHash("sha256")
      .update(fs.readFileSync(result.file))
      .digest("hex");
    for (const item of result.detected)
      upsertLessonRecord(manifest, {
        id: item.id,
        inputHash,
        outputPaths: item.existing,
      });
    writeManifest(manifest);
    console.log(
      `VALID ${id}: ${result.unit.lessons.length} lessons, ${result.unit.references.length} references`,
    );
    for (const item of result.detected)
      console.log(
        `${item.id}\t${item.status}\t${item.existing.specification || "no lesson JSON"}`,
      );
  } else if (action === "plan") {
    console.log(`PLAN ${id}`);
    for (const item of result.detected)
      console.log(
        `${item.id}\t${item.status}\t${item.existing.specification ? "preserve existing lesson" : "pending authoring"}`,
      );
  } else if (action === "status") {
    console.log(`STATUS ${id}`);
    for (const item of result.detected) {
      const record = manifest.lessons[item.id];
      console.log(
        `${item.id}\t${record?.status || item.status}\t${record?.inputHash || "untracked"}\t${record?.lastUpdated || "not recorded"}`,
      );
    }
    const reviewReportPath = path.join(root, "knowledge/reviews", `${id}.json`);
    if (fs.existsSync(reviewReportPath)) {
      const reviewReport = JSON.parse(
        fs.readFileSync(reviewReportPath, "utf8"),
      ).latestReport;
      if (reviewReport) {
        console.log(
          `CLAIMS\t${reviewReport.claims.uniqueScientificClaims} unique\t${reviewReport.claims.statuses.APPROVED} approved\t${reviewReport.claims.pendingHumanReviews} pending or stale`,
        );
        console.log(
          `LESSON APPROVAL\t${reviewReport.lessonsEligibleForApproval.length} eligible\t${reviewReport.lessonsBlockedFromApproval.length} blocked`,
        );
      }
    }
  }
}
if (require.main === module) command(process.argv[2], process.argv[3]);
module.exports = {
  validate,
  command,
  unitFile,
  unitSchema,
  analyzeUnit,
  readManifest,
  writeManifest,
  outputs,
  upsertLessonRecord,
};
