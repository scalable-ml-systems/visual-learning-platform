const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");

const ROOT = process.cwd();
const INVENTORY = path.join(ROOT, "reports/m4.6.4b/pre-run-inventory.json");
const REGISTRY = path.join(ROOT, "curriculum/.production/regeneration-4b.json");
const REGISTRY_LOCK = `${REGISTRY}.lock`;
const CANDIDATE_ROOT = path.join(ROOT, "animations/.cache/candidates/m4.6.4b");
const PUBLIC_ROOT = path.join(ROOT, "public/review-candidates/m4.6.4b");
const REPORT_DIR = path.join(ROOT, "reports/m4.6.4b");
const PILOT_ROOT = "/tmp/m4.6.4a-candidates";
const PILOTS = new Set([
  "periodic-table",
  "equivalent-ratios",
  "states-of-matter",
]);
const MAX_RETRIES = 2;

function hashInputs(lessonId) {
  const lessonPath = path.join(ROOT, "lessons", `${lessonId}-video.json`);
  const lesson = JSON.parse(fs.readFileSync(lessonPath, "utf8"));
  const files = [
    lessonPath,
    path.join(ROOT, "curriculum", `${lessonId}.json`),
    path.join(ROOT, "animations", lesson.animation.source),
    ...[
      "animations/build.py",
      "animations/narrate.py",
      "animations/check.py",
      "animations/pacing.json",
      "animations/pacing_report.py",
      "animations/spoken_forms.py",
      "animations/visual_scene.py",
      "animations/fraction_visuals.py",
      "scripts/qa/instructional-quality.cjs",
      "scripts/qa/mathematical-validation.cjs",
      "scripts/qa/visual-quality.cjs",
      "scripts/qa/pacing-quality.cjs",
      "config/instructional-quality.yaml",
      "config/visual-quality.json",
    ].map((relative) => path.join(ROOT, relative)),
  ].filter((file) => fs.existsSync(file));
  const hash = crypto.createHash("sha256");
  for (const file of files)
    hash
      .update(path.relative(ROOT, file))
      .update("\0")
      .update(fs.readFileSync(file))
      .update("\0");
  return { hash: hash.digest("hex"), lesson };
}

function discover() {
  const catalog = JSON.parse(
    fs.readFileSync(path.join(ROOT, "lessons/visual-catalog.json"), "utf8"),
  );
  const rows = catalog.map((entry) => ({
    lesson: entry.lesson,
    title: entry.lesson.title,
    subject: entry.lesson.subject,
    source: "catalog",
  }));
  if (!rows.some((row) => row.lesson.id === "equivalent-fractions")) {
    const lesson = JSON.parse(
      fs.readFileSync(
        path.join(ROOT, "lessons/equivalent-fractions-video.json"),
        "utf8",
      ),
    );
    rows.push({
      lesson,
      title: lesson.title,
      subject: lesson.subject,
      source: "existing-special-review-route",
    });
  }
  const ids = new Set();
  for (const row of rows) {
    if (!row.lesson?.id || ids.has(row.lesson.id))
      throw Error(`Invalid or duplicate catalog lesson ID: ${row.lesson?.id}`);
    ids.add(row.lesson.id);
    const lessonPath = path.join(
      ROOT,
      "lessons",
      `${row.lesson.id}-video.json`,
    );
    const sourcePath = path.join(
      ROOT,
      "animations",
      row.lesson.animation.source,
    );
    if (!fs.existsSync(lessonPath) || !fs.existsSync(sourcePath))
      throw Error(
        `Missing authored lesson or Manim source for ${row.lesson.id}`,
      );
  }
  if (rows.length !== 19)
    throw Error(
      `Expected 19 existing visual lessons; discovered ${rows.length}`,
    );
  return rows.sort((a, b) => a.lesson.id.localeCompare(b.lesson.id));
}

function parseArgs(args) {
  const result = { all: false, dryRun: false, resume: false, failed: false };
  for (const arg of args) {
    if (arg === "--all") result.all = true;
    else if (arg === "--dry-run") result.dryRun = true;
    else if (arg === "--resume") result.resume = true;
    else if (arg === "--failed") result.failed = true;
    else throw Error(`Unknown regeneration option: ${arg}`);
  }
  if (result.resume && result.failed)
    throw Error("Choose --resume or --failed.");
  if (!result.all && !result.resume && !result.failed)
    throw Error("Use --all, --all --dry-run, --all --resume, or --failed.");
  return result;
}

function readRegistry() {
  if (!fs.existsSync(REGISTRY))
    return { version: 1, lessons: {}, startedAt: null, updatedAt: null };
  return JSON.parse(fs.readFileSync(REGISTRY, "utf8"));
}

function writeRegistry(update) {
  fs.mkdirSync(path.dirname(REGISTRY), { recursive: true });
  let fd;
  const deadline = Date.now() + 30_000;
  const wait = new Int32Array(new SharedArrayBuffer(4));
  while (fd === undefined) {
    try {
      fd = fs.openSync(REGISTRY_LOCK, "wx", 0o600);
      fs.writeFileSync(fd, `${process.pid}\n`);
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      try {
        const owner = Number(fs.readFileSync(REGISTRY_LOCK, "utf8").trim());
        if (Number.isInteger(owner) && owner > 0) {
          try {
            process.kill(owner, 0);
          } catch (probeError) {
            if (probeError.code === "ESRCH")
              fs.rmSync(REGISTRY_LOCK, { force: true });
          }
        }
      } catch (readError) {
        if (readError.code === "ENOENT") continue;
      }
      if (Date.now() > deadline)
        throw Error("Timed out acquiring candidate registry lock");
      Atomics.wait(wait, 0, 0, 25);
    }
  }
  try {
    const latest = readRegistry();
    const merged = {
      ...latest,
      ...update,
      lessons: { ...latest.lessons, ...(update.lessons ?? {}) },
      updatedAt: new Date().toISOString(),
    };
    const temp = `${REGISTRY}.${process.pid}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(temp, `${JSON.stringify(merged, null, 2)}\n`, {
      flag: "wx",
    });
    const file = fs.openSync(temp, "r");
    fs.fsyncSync(file);
    fs.closeSync(file);
    fs.renameSync(temp, REGISTRY);
  } finally {
    fs.closeSync(fd);
    fs.rmSync(REGISTRY_LOCK, { force: true });
  }
}

function run(command, args, options = {}) {
  const output = spawnSync(command, args, {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
    ...options,
  });
  if (output.error) throw output.error;
  return {
    code: output.status ?? 1,
    stdout: output.stdout ?? "",
    stderr: output.stderr ?? "",
  };
}

function logFor(id) {
  return path.join(REPORT_DIR, "logs", `${id}.log`);
}

function saveLog(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, text);
}

function summarizeStatuses(checks) {
  const result = {
    PASSED: 0,
    ERROR: 0,
    REVIEW: 0,
    INFO: 0,
    UNCHECKED: 0,
    NOT_APPLICABLE: 0,
  };
  for (const check of checks)
    if (result[check.status] !== undefined) result[check.status]++;
  return result;
}

async function candidateQa(id, folder) {
  const lessonValidator = require("../../animations/validate.cjs");
  const contentAudit = require("../../animations/curriculum.cjs");
  const instructional = require("../qa/instructional-quality.cjs");
  const mathematical = require("../qa/mathematical-validation.cjs");
  const visual = require("../qa/visual-quality.cjs");
  const pacing = require("../qa/pacing-quality.cjs");
  const { lesson } = hashInputs(id);
  const sourcePath = path.join(ROOT, "animations", lesson.animation.source);
  const source = fs.readFileSync(sourcePath, "utf8");
  const specPath = path.join(ROOT, "curriculum", `${id}.json`);
  const input = fs.existsSync(specPath)
    ? JSON.parse(fs.readFileSync(specPath, "utf8"))
    : null;
  lessonValidator(id);
  const instructionalResult = instructional.inspectLesson(id);
  const scientific = input
    ? contentAudit(lesson, input, source)
    : {
        summary: { ERROR: 0, REVIEW: 0, INFO: 0 },
        findings: [],
        reason: "No curriculum input; source traceability unavailable.",
      };
  const math =
    lesson.subject === "Math"
      ? mathematical.validateLessonMath(lesson, input, source)
      : { checks: mathematical.notApplicableChecks(), findings: [] };
  const visualResult = await visual.inspectLesson(id, {
    candidateFolder: folder,
    noCache: true,
    skipBrowser: true,
  });
  const pacingResult = pacing.inspectLesson(id, {
    candidateFolder: folder,
    noCache: true,
  });
  const ffmpeg = path.join(ROOT, "animations/.cache/render/bin/ffmpeg");
  const decode = run(ffmpeg, [
    "-v",
    "error",
    "-i",
    path.join(folder, "final.mp4"),
    "-f",
    "null",
    "-",
  ]);
  const decodeCheck = {
    status: decode.code === 0 ? "PASSED" : "ERROR",
    ruleId: "full-decode",
    reason:
      decode.code === 0
        ? "FFmpeg decoded the complete candidate MP4 without errors."
        : decode.stderr.trim() || "FFmpeg failed to decode the candidate MP4.",
  };
  const checks = [
    ...instructionalResult.findings.map((item) => ({
      status: item.severity,
      ruleId: item.ruleId,
      reason: item.reason,
    })),
    ...scientific.findings.map((item) => ({
      status: item.classification,
      ruleId: item.category,
      reason: item.reason,
    })),
    ...math.checks.map((item) => ({
      status:
        item.status === "failed"
          ? "ERROR"
          : item.status === "passed"
            ? "PASSED"
            : item.status === "unchecked"
              ? "UNCHECKED"
              : item.status,
      ruleId: item.id,
      reason: item.reason,
    })),
    ...visualResult.checks,
    ...pacingResult.checks,
    decodeCheck,
  ];
  const mediaFiles = [
    "final.mp4",
    "poster.jpg",
    "captions.vtt",
    "voice.wav",
    "timeline.json",
    "pacing-report.json",
  ];
  const assetChecks = mediaFiles.map((name) => {
    const file = path.join(folder, name);
    return {
      status:
        fs.existsSync(file) && fs.statSync(file).size > 0 ? "PASSED" : "ERROR",
      ruleId: `asset-${name}`,
      reason:
        fs.existsSync(file) && fs.statSync(file).size > 0
          ? `${name} exists and is non-empty.`
          : `${name} is missing or empty.`,
    };
  });
  checks.push(...assetChecks);
  const finalCounts = summarizeStatuses(checks);
  const report = {
    lessonId: id,
    candidateFolder: path.relative(ROOT, folder),
    checkedAt: new Date().toISOString(),
    summary: finalCounts,
    instructional: {
      errors: instructionalResult.findings.filter((x) => x.severity === "ERROR")
        .length,
      reviews: instructionalResult.findings.filter(
        (x) => x.severity === "REVIEW",
      ).length,
      info: instructionalResult.findings.filter((x) => x.severity === "INFO")
        .length,
    },
    scientific: scientific.summary,
    mathematical: { checks: math.checks, findings: math.findings },
    visual: visualResult,
    pacing: pacingResult,
    media: {
      decode: decodeCheck,
      durationSeconds: pacingResult.videoDurationSeconds,
      fileSizeBytes: fs.statSync(path.join(folder, "final.mp4")).size,
    },
    narration: {
      authoredSpeed: lesson.narration.speed,
      resolvedSpeed: (() => {
        try {
          return JSON.parse(
            fs.readFileSync(path.join(folder, "lesson.json"), "utf8"),
          ).narration.speed;
        } catch {
          return lesson.narration.speed;
        }
      })(),
      speedAdjustments: (() => {
        try {
          return JSON.parse(
            fs.readFileSync(
              path.join(folder, "speed-adjustments.json"),
              "utf8",
            ),
          );
        } catch {
          return [];
        }
      })(),
    },
    findings: checks.filter((item) =>
      ["ERROR", "REVIEW", "UNCHECKED"].includes(item.status),
    ),
  };
  const out = path.join(folder, "candidate-qa.json");
  fs.writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`);
  return report;
}

function copyCandidate(id, folder) {
  const destination = path.join(PUBLIC_ROOT, id);
  fs.mkdirSync(destination, { recursive: true });
  const paths = {};
  for (const [sourceName, targetName, key] of [
    ["final.mp4", "final.mp4", "video"],
    ["poster.jpg", "poster.jpg", "poster"],
    ["captions.vtt", "captions.vtt", "captions"],
  ]) {
    const source = path.join(folder, sourceName);
    if (!fs.existsSync(source) || fs.statSync(source).size === 0) continue;
    const target = path.join(destination, targetName);
    const temporary = `${target}.${process.pid}.tmp`;
    fs.copyFileSync(source, temporary);
    fs.renameSync(temporary, target);
    paths[key] = `/review-candidates/m4.6.4b/${id}/${targetName}`;
  }
  return paths;
}

function baseline(id) {
  const pacing = require("../qa/pacing-quality.cjs");
  return pacing.inspectLesson(id, { noCache: true });
}

function chooseStatus(qa) {
  if (qa.summary.ERROR) return "QA_FAILED";
  if (
    qa.summary.REVIEW ||
    qa.summary.UNCHECKED ||
    qa.instructional.reviews ||
    qa.scientific?.REVIEW
  )
    return "NEEDS_REVIEW";
  return "RENDERED";
}

function candidateFilesValid(folder) {
  return [
    "final.mp4",
    "poster.jpg",
    "captions.vtt",
    "voice.wav",
    "timeline.json",
    "candidate-qa.json",
  ].every((name) => {
    const file = path.join(folder, name);
    return fs.existsSync(file) && fs.statSync(file).size > 0;
  });
}

function candidateMatchesInput(record, inputHash, folder) {
  return Boolean(
    record?.inputHash === inputHash &&
      record?.candidateFolder &&
      path.resolve(record.candidateFolder) === path.resolve(folder) &&
      candidateFilesValid(folder),
  );
}

async function processLesson(row, options, baselineData) {
  const id = row.lesson.id;
  const { hash: inputHash } = hashInputs(id);
  const folder = path.join(CANDIDATE_ROOT, `${id}-video`);
  const registry = readRegistry();
  const previous = registry.lessons[id];
  const cachedValid = candidateMatchesInput(
    previous,
    inputHash,
    previous?.candidateFolder ?? folder,
  );
  if (cachedValid && !options.failed) {
    const qa = await candidateQa(id, previous.candidateFolder);
    if (qa.summary.ERROR === 0) {
      const paths = copyCandidate(id, previous.candidateFolder);
      writeRegistry({
        lessons: {
          [id]: {
            ...previous,
            status: chooseStatus(qa),
            qa,
            publicPaths: paths,
            reused: true,
            lastUpdated: new Date().toISOString(),
          },
        },
      });
      console.log(`REUSED ${id} ${paths.video}`);
      return;
    }
  }
  const attemptLimit = MAX_RETRIES + 1;
  let lastFailure = null;
  for (let attempt = 1; attempt <= attemptLimit; attempt++) {
    const start = Date.now();
    writeRegistry({
      lessons: {
        [id]: {
          ...(readRegistry().lessons[id] ?? {}),
          lessonId: id,
          title: row.title,
          subject: row.subject,
          status: "RENDERING",
          inputHash,
          attemptCount: attempt,
          retries: attempt - 1,
          original: baselineData[id],
          startedAt: new Date().toISOString(),
          lastUpdated: new Date().toISOString(),
        },
      },
    });
    console.log(`RENDER ${id} attempt ${attempt}/${attemptLimit}`);
    const logPath = logFor(id);
    try {
      fs.mkdirSync(folder, { recursive: true });
      const cacheSource = path.join(ROOT, "animations/.cache", `${id}-video`);
      if (fs.existsSync(cacheSource)) {
        for (const file of fs
          .readdirSync(cacheSource)
          .filter((name) => name.endsWith(".npz"))) {
          const target = path.join(folder, file);
          if (!fs.existsSync(target))
            fs.copyFileSync(path.join(cacheSource, file), target);
        }
      }
      const render = run("bash", ["animations/render.sh", id], {
        env: { ...process.env, VISUAL_CANDIDATE_DIR: CANDIDATE_ROOT },
      });
      saveLog(
        logPath,
        `\n===== attempt ${attempt} render =====\n${render.stdout}\n${render.stderr}\n`,
      );
      if (render.code !== 0)
        throw Error(
          `render command exited ${render.code}: ${render.stderr.trim().slice(-1200)}`,
        );
      const qa = await candidateQa(id, folder);
      if (!fs.existsSync(path.join(folder, "final.mp4")))
        throw Error("Render finished without final.mp4");
      const publicPaths = copyCandidate(id, folder);
      const status = chooseStatus(qa);
      const now = new Date().toISOString();
      writeRegistry({
        lessons: {
          [id]: {
            lessonId: id,
            title: row.title,
            subject: row.subject,
            status,
            inputHash,
            candidateFolder: folder,
            publicPaths,
            original: baselineData[id],
            qa,
            renderingSeconds: (Date.now() - start) / 1000,
            fileSizeBytes: fs.statSync(path.join(folder, "final.mp4")).size,
            attempts: attempt,
            reused: false,
            reviewUrl: `/review/visual/${id}`,
            lastUpdated: now,
          },
        },
      });
      console.log(
        `${status} ${id} ${(Date.now() - start) / 1000}s · ${qa.summary.ERROR} errors · ${qa.summary.REVIEW} review · ${qa.summary.UNCHECKED} unchecked`,
      );
      return;
    } catch (error) {
      lastFailure = error.message;
      saveLog(
        logPath,
        `\n===== attempt ${attempt} failure =====\n${error.stack ?? error.message}\n`,
      );
      writeRegistry({
        lessons: {
          [id]: {
            ...(readRegistry().lessons[id] ?? {}),
            lessonId: id,
            title: row.title,
            subject: row.subject,
            status: "RENDERING",
            inputHash,
            attemptCount: attempt,
            retries: attempt - 1,
            failureReason: lastFailure,
            lastUpdated: new Date().toISOString(),
          },
        },
      });
      console.error(`FAILED ${id} attempt ${attempt}: ${lastFailure}`);
    }
  }
  writeRegistry({
    lessons: {
      [id]: {
        ...(readRegistry().lessons[id] ?? {}),
        lessonId: id,
        title: row.title,
        subject: row.subject,
        status: "BLOCKED",
        inputHash,
        failureReason: lastFailure,
        lastUpdated: new Date().toISOString(),
      },
    },
  });
}

async function main(args = process.argv.slice(2)) {
  const options = parseArgs(args);
  const rows = discover();
  const currentInventory = JSON.parse(fs.readFileSync(INVENTORY, "utf8"));
  if (rows.length !== currentInventory.lessonsDiscovered)
    throw Error(
      "Catalog inventory changed since preservation snapshot; stop and reconcile first.",
    );
  const disk = fs.statfsSync(ROOT);
  const free = Number(disk.bavail) * Number(disk.bsize);
  if (free < 1024 ** 3)
    throw Error(`Less than 1 GiB free; current free space ${free} bytes.`);
  const registry = readRegistry();
  let selected = rows;
  if (options.failed)
    selected = rows.filter((row) =>
      ["QA_FAILED", "BLOCKED"].includes(
        registry.lessons[row.lesson.id]?.status,
      ),
    );
  if (options.resume)
    selected = rows.filter(
      (row) =>
        !["RENDERED", "NEEDS_REVIEW"].includes(
          registry.lessons[row.lesson.id]?.status,
        ) ||
        registry.lessons[row.lesson.id]?.inputHash !==
          hashInputs(row.lesson.id).hash,
    );
  selected = [
    ...selected.filter((row) => PILOTS.has(row.lesson.id)),
    ...selected.filter((row) => !PILOTS.has(row.lesson.id)),
  ];
  const baselineData = {};
  for (const row of rows) {
    const old = registry.lessons[row.lesson.id]?.original;
    baselineData[row.lesson.id] = old ?? baseline(row.lesson.id);
  }
  if (options.dryRun) {
    console.log(
      `Inventory ${rows.length}; pilot reuse ${[...PILOTS].filter((id) => rows.some((row) => row.lesson.id === id)).length}; to regenerate ${rows.filter((row) => !PILOTS.has(row.lesson.id)).length}; selected ${selected.length}; free ${Math.round(free / 1024 ** 3)} GiB.`,
    );
    for (const row of selected)
      console.log(
        `${PILOTS.has(row.lesson.id) ? "VERIFY/REUSE" : "RENDER"}\t${row.lesson.id}\t${row.title}`,
      );
    return;
  }
  fs.mkdirSync(CANDIDATE_ROOT, { recursive: true });
  fs.mkdirSync(PUBLIC_ROOT, { recursive: true });
  writeRegistry({
    startedAt: registry.startedAt ?? new Date().toISOString(),
    inventoryCount: rows.length,
    snapshot: "reports/m4.6.4b/pre-run-inventory.json",
    lessons: Object.fromEntries(
      rows.map((row) => [
        row.lesson.id,
        registry.lessons[row.lesson.id] ?? {
          lessonId: row.lesson.id,
          title: row.title,
          subject: row.subject,
          status: "QUEUED",
          inputHash: hashInputs(row.lesson.id).hash,
          original: baselineData[row.lesson.id],
          reviewUrl: `/review/visual/${row.lesson.id}`,
          lastUpdated: new Date().toISOString(),
        },
      ]),
    ),
  });
  console.log(
    `Sequential candidate run: ${selected.length} lesson(s), at most ${MAX_RETRIES} retries each.`,
  );
  for (const row of selected) {
    if (PILOTS.has(row.lesson.id)) {
      const pilot = path.join(PILOT_ROOT, `${row.lesson.id}-video`);
      if (!fs.existsSync(path.join(pilot, "final.mp4"))) {
        console.error(
          `Pilot candidate missing; regenerating ${row.lesson.id} from authored lesson source.`,
        );
        await processLesson(row, { ...options, failed: true }, baselineData);
        continue;
      }
      console.log(`VERIFY PILOT ${row.lesson.id}`);
      const validation = run("bash", ["animations/render.sh", row.lesson.id], {
        env: { ...process.env, VISUAL_CANDIDATE_DIR: PILOT_ROOT },
      });
      saveLog(
        logFor(row.lesson.id),
        `\n===== M4.6.4a pilot verification =====\n${validation.stdout}\n${validation.stderr}\n`,
      );
      if (validation.code !== 0) {
        console.error(
          `Pilot integrity/cache validation failed; regenerating ${row.lesson.id} from source.`,
        );
        await processLesson(row, { ...options, failed: true }, baselineData);
        continue;
      }
      const pilotFolder = path.join(PILOT_ROOT, `${row.lesson.id}-video`);
      const qa = await candidateQa(row.lesson.id, pilotFolder);
      const localFolder = path.join(CANDIDATE_ROOT, `${row.lesson.id}-video`);
      fs.mkdirSync(localFolder, { recursive: true });
      for (const name of fs.readdirSync(pilotFolder))
        if (
          [
            "final.mp4",
            "poster.jpg",
            "captions.vtt",
            "voice.wav",
            "timeline.json",
            "pacing-report.json",
            "render.json",
            "lesson.json",
          ].includes(name)
        )
          fs.copyFileSync(
            path.join(pilotFolder, name),
            path.join(localFolder, name),
          );
      fs.writeFileSync(
        path.join(localFolder, "candidate-qa.json"),
        `${JSON.stringify(qa, null, 2)}\n`,
      );
      const publicPaths = copyCandidate(row.lesson.id, localFolder);
      writeRegistry({
        lessons: {
          [row.lesson.id]: {
            lessonId: row.lesson.id,
            title: row.title,
            subject: row.subject,
            status: chooseStatus(qa),
            inputHash: hashInputs(row.lesson.id).hash,
            candidateFolder: localFolder,
            publicPaths,
            original: baselineData[row.lesson.id],
            qa,
            renderingSeconds: 0,
            fileSizeBytes: fs.statSync(path.join(localFolder, "final.mp4"))
              .size,
            attempts: 0,
            reused: true,
            reviewUrl: `/review/visual/${row.lesson.id}`,
            lastUpdated: new Date().toISOString(),
          },
        },
      });
      console.log(
        `PILOT REUSED ${row.lesson.id} · ${qa.summary.ERROR} errors · ${qa.summary.REVIEW} review · ${qa.summary.UNCHECKED} unchecked`,
      );
      continue;
    }
    await processLesson(row, options, baselineData);
  }
  const final = readRegistry();
  console.log("Production outcomes:");
  for (const row of rows)
    console.log(
      `${final.lessons[row.lesson.id]?.status ?? "BLOCKED"}\t${row.lesson.id}`,
    );
}

if (require.main === module)
  main().catch((error) => {
    console.error(error.stack ?? error.message);
    process.exitCode = 1;
  });
module.exports = {
  discover,
  parseArgs,
  hashInputs,
  candidateQa,
  chooseStatus,
  candidateFilesValid,
  candidateMatchesInput,
  copyCandidate,
  writeRegistry,
  readRegistry,
  MAX_RETRIES,
};
