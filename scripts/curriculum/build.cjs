const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
const lessonValidator = require("../../animations/validate.cjs");
const contentAudit = require("../../animations/curriculum.cjs");
const instructionalQuality = require("../qa/instructional-quality.cjs");
const visualGeometry = require("../qa/visual-geometry.cjs");
const pacingQuality = require("../qa/pacing-quality.cjs");
const {
  unitSchema,
  readManifest,
  writeManifest,
  upsertLessonRecord,
} = require("./commands.cjs");

const ROOT = process.cwd();
const REPORT_PATH = "curriculum/.production/batch-report.json";
const LOCK_PATH = "curriculum/.production/build.lock";
const MIN_FREE_BYTES = 1024 ** 3;
const MAX_RETRIES = 3;
const COMPLETED = new Set(["rendered", "approved"]);

function parseArgs(args) {
  const [curriculumId, ...rest] = args;
  if (!curriculumId)
    throw Error("Usage: curriculum:build -- <unit-id> [options]");
  const options = {
    curriculumId,
    dryRun: false,
    lessonId: null,
    resume: false,
    retryFailed: false,
    limit: Infinity,
  };
  for (let index = 0; index < rest.length; index++) {
    const arg = rest[index];
    if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--resume") options.resume = true;
    else if (arg === "--retry-failed") options.retryFailed = true;
    else if (arg === "--lesson") {
      options.lessonId = rest[++index];
      if (!options.lessonId) throw Error("--lesson requires a lesson ID");
    } else if (arg === "--limit") {
      const value = Number(rest[++index]);
      if (!Number.isInteger(value) || value < 1)
        throw Error("--limit requires a positive integer");
      options.limit = value;
    } else throw Error(`Unknown curriculum build option: ${arg}`);
  }
  if (options.resume && options.retryFailed)
    throw Error("Choose --resume or --retry-failed for one run");
  return options;
}

function loadUnit(curriculumId) {
  const parsed = spawnSync(
    "python3",
    ["scripts/curriculum/parse_yaml.py", curriculumId],
    { encoding: "utf8" },
  );
  if (parsed.status !== 0)
    throw Error(parsed.stderr.trim() || "Could not load curriculum YAML");
  return unitSchema.parse(JSON.parse(parsed.stdout));
}

function contentForLesson(lessonId) {
  const lesson = lessonValidator(lessonId);
  const input = JSON.parse(
    fs.readFileSync(path.join(ROOT, "curriculum", `${lessonId}.json`), "utf8"),
  );
  const source = fs.readFileSync(
    path.join(ROOT, "animations", lesson.animation.source),
    "utf8",
  );
  const report = contentAudit(lesson, input, source);
  return { lesson, report };
}

function digestFiles(files) {
  const hash = crypto.createHash("sha256");
  for (const file of files) {
    hash.update(file);
    hash.update("\0");
    hash.update(
      fs.readFileSync(path.isAbsolute(file) ? file : path.join(ROOT, file)),
    );
    hash.update("\0");
  }
  return hash.digest("hex");
}

function inputDigest(lesson) {
  const files = [
    `curriculum/${lesson.id}.json`,
    `lessons/${lesson.id}-video.json`,
    `animations/${lesson.animation.source}`,
    "animations/build.py",
    "animations/narrate.py",
    "animations/check.py",
    "animations/pacing.json",
    "animations/pacing_report.py",
    "animations/spoken_forms.py",
    "animations/visual_scene.py",
    "animations/curriculum.cjs",
    "animations/validate.cjs",
    "scripts/qa/visual-geometry.cjs",
    "scripts/qa/visual-quality.cjs",
    "scripts/qa/pacing-quality.cjs",
    "config/visual-quality.json",
    "reports/visual-qa/observations.json",
    "components/VisualLessonPlayer.tsx",
    "package.json",
    "animations/weights.sha256",
    "lib/visualLessonSchema.ts",
  ];
  return digestFiles(files);
}

function probeVideo(videoPath, ffprobePath) {
  const executable =
    ffprobePath ||
    (fs.existsSync(path.join(ROOT, "animations/.cache/render/bin/ffprobe"))
      ? path.join(ROOT, "animations/.cache/render/bin/ffprobe")
      : "ffprobe");
  const probe = spawnSync(
    executable,
    ["-v", "error", "-show_streams", "-show_format", "-of", "json", videoPath],
    { encoding: "utf8" },
  );
  if (probe.status !== 0)
    throw Error(probe.stderr.trim() || "ffprobe rejected the MP4");
  return JSON.parse(probe.stdout);
}

function assertPlayableProbe(probe, expectedDuration) {
  const streams = probe.streams ?? [];
  const video = streams.find((stream) => stream.codec_type === "video");
  const audio = streams.find((stream) => stream.codec_type === "audio");
  if (!video || !audio)
    throw Error("MP4 must contain both video and audio streams");
  if (video.codec_name !== "h264" || audio.codec_name !== "aac")
    throw Error("MP4 stream codecs must be H.264 video and AAC audio");
  const duration = Number(probe.format?.duration);
  if (!Number.isFinite(duration) || duration <= 0)
    throw Error("MP4 has no finite positive duration");
  if (Math.abs(duration - expectedDuration) > 2 / 16)
    throw Error(
      `MP4 duration ${duration} differs from lesson duration ${expectedDuration}`,
    );
  return {
    durationSeconds: duration,
    fileSizeBytes: Number(probe.format?.size) || 0,
    videoCodec: video.codec_name,
    audioCodec: audio.codec_name,
    videoStreamDurationSeconds: Number(video.duration),
    audioStreamDurationSeconds: Number(audio.duration),
  };
}

function publishedPaths(lesson) {
  return {
    video: path.join(ROOT, "public", lesson.video.replace(/^\//, "")),
    poster: path.join(ROOT, "public", lesson.poster.replace(/^\//, "")),
    captions: path.join(ROOT, "public", lesson.captions.replace(/^\//, "")),
  };
}

function inspectPublished(lesson, options = {}) {
  const paths = publishedPaths(lesson);
  try {
    for (const file of Object.values(paths))
      if (!fs.existsSync(file) || fs.statSync(file).size === 0)
        throw Error(`Missing or empty output: ${file}`);
    const probe = (options.probe ?? probeVideo)(
      paths.video,
      options.ffprobePath,
    );
    const media = assertPlayableProbe(probe, lesson.durationSeconds);
    lessonValidator(lesson.id, true);
    return { valid: true, paths, media };
  } catch (error) {
    return { valid: false, paths, reason: error.message };
  }
}

function planLessons(unit, manifest, options, details) {
  const selected = options.lessonId
    ? unit.lessons.filter((lesson) => lesson.id === options.lessonId)
    : unit.lessons;
  if (options.lessonId && selected.length === 0)
    throw Error(`Lesson ${options.lessonId} is not in ${options.curriculumId}`);
  const rows = [];
  const selectedIds = new Set(selected.map((lesson) => lesson.id));
  let attempted = 0;
  for (const lesson of [...selected].sort((a, b) => a.sequence - b.sequence)) {
    const record = manifest.lessons[lesson.id];
    const detail = details[lesson.id];
    const status = record?.status ?? (detail ? "authored" : "planned");
    const existingRenderHash = record?.renderInputHash ?? record?.inputHash;
    const row = {
      lessonId: lesson.id,
      sequence: lesson.sequence,
      status,
      action: "skip",
      reason: "No eligible authored lesson assets.",
      validation: detail?.summary ?? { ERROR: 0, REVIEW: 0, INFO: 0 },
      instructionalQuality: detail?.instructionalQuality ?? null,
      visualQuality: detail?.visualQuality ?? null,
      pacingPreflight: detail?.pacingPreflight ?? null,
      inputHash: detail?.inputHash ?? null,
      media: detail?.media ?? null,
      lesson,
    };

    if (options.retryFailed && status !== "failed") {
      row.reason =
        "--retry-failed selects only lessons currently marked failed.";
    } else if (
      status === "failed" &&
      options.retryFailed &&
      (record.retryCount ?? 0) >= MAX_RETRIES
    ) {
      row.reason = `Retry limit ${MAX_RETRIES} has been reached.`;
    } else if (COMPLETED.has(status)) {
      row.reason = "Preserving existing completed lesson.";
    } else if (!detail) {
      row.reason = "Lesson JSON, curriculum input, or Manim source is missing.";
      row.action = "blocked";
    } else if (
      status === "needs-review" &&
      existingRenderHash === detail.inputHash &&
      detail.media.valid
    ) {
      row.reason = "Unchanged draft output is valid; keeping it in review.";
    } else if (detail.summary.ERROR > 0) {
      row.reason = `${detail.summary.ERROR} ERROR finding(s) block rendering.`;
      row.action = "blocked";
    } else if (status === "rendering" && !options.resume) {
      row.reason = "Interrupted rendering record; pass --resume to recover.";
    } else if (
      status === "rendering" &&
      options.resume &&
      existingRenderHash === detail.inputHash &&
      detail.media.valid
    ) {
      row.action = "recover";
      row.reason =
        "Interrupted manifest update; valid output can be recovered.";
    } else if (
      !options.retryFailed &&
      status === "failed" &&
      existingRenderHash === detail.inputHash
    ) {
      row.reason = "Unchanged failed input; pass --retry-failed to retry.";
    } else {
      const blockers = lesson.prerequisites.filter((prerequisiteId) => {
        const prerequisiteStatus = manifest.lessons[prerequisiteId]?.status;
        return (
          !COMPLETED.has(prerequisiteStatus) &&
          prerequisiteStatus !== "needs-review" &&
          !(selectedIds.has(prerequisiteId) && attempted > 0)
        );
      });
      if (blockers.length) {
        row.action = "blocked";
        row.reason = `Prerequisites are not rendered or selected earlier: ${blockers.join(", ")}.`;
      } else if (attempted >= options.limit) {
        row.reason = `Render limit ${options.limit} reached.`;
      } else {
        row.action = "render";
        row.reason = detail.summary.REVIEW
          ? `Draft render allowed with ${detail.summary.REVIEW} REVIEW finding(s).`
          : "Validation passed; ready to render.";
        attempted++;
      }
    }
    rows.push(row);
  }
  return rows;
}

function readWavDuration(file) {
  const data = fs.readFileSync(file);
  if (data.length < 44 || data.toString("ascii", 0, 4) !== "RIFF")
    throw Error("Invalid narration WAV header");
  const rate = data.readUInt32LE(24);
  const bytes = data.readUInt32LE(40);
  if (!rate) throw Error("Narration WAV sample rate is zero");
  return bytes / 2 / rate;
}

function freeSpaceBytes(directory = ROOT) {
  const stats = fs.statfsSync(directory);
  return stats.bavail * stats.bsize;
}

function atomicJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, `${JSON.stringify(value, null, 2)}\n`);
  fs.renameSync(temp, file);
}

function acquireLock() {
  fs.mkdirSync(path.dirname(LOCK_PATH), { recursive: true });
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = fs.openSync(LOCK_PATH, "wx");
      fs.writeFileSync(
        fd,
        JSON.stringify({
          pid: process.pid,
          startedAt: new Date().toISOString(),
        }),
      );
      return () => {
        fs.closeSync(fd);
        fs.rmSync(LOCK_PATH, { force: true });
      };
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      let pid = null;
      try {
        pid = JSON.parse(fs.readFileSync(LOCK_PATH, "utf8")).pid;
        process.kill(pid, 0);
        throw Error(`Another curriculum build is running (PID ${pid}).`);
      } catch (readError) {
        if (readError.message.startsWith("Another curriculum build"))
          throw readError;
        fs.rmSync(LOCK_PATH, { force: true });
      }
    }
  }
  throw Error("Could not acquire curriculum build lock");
}

function updateRecord(manifest, row, values) {
  const record = upsertLessonRecord(manifest, {
    id: row.lessonId,
    inputHash: row.inputHash,
    outputPaths: values.outputPaths,
    validationErrors: values.validationErrors ?? [],
  });
  Object.assign(record, values.record ?? {});
  return record;
}

function outputPaths(lesson, draftPreviewUrl) {
  const files = publishedPaths(lesson);
  const catalog = path.join(ROOT, "lessons", "visual-catalog.json");
  const entry = fs.existsSync(catalog)
    ? JSON.parse(fs.readFileSync(catalog, "utf8")).find(
        (item) => item.lesson?.id === lesson.id,
      )
    : null;
  return {
    specification: path.join(ROOT, "lessons", `${lesson.id}-video.json`),
    curriculumInput: path.join(ROOT, "curriculum", `${lesson.id}.json`),
    animation: path.join(ROOT, "animations", lesson.animation.source),
    catalog: entry ? catalog : null,
    video: fs.existsSync(files.video) ? lesson.video : null,
    captions: fs.existsSync(files.captions) ? lesson.captions : null,
    poster: fs.existsSync(files.poster) ? lesson.poster : null,
    preview: draftPreviewUrl,
  };
}

function formatSummary(item) {
  const qa = item.instructionalQuality?.summary;
  const qaSummary = qa
    ? ` · QA ERROR ${qa.ERROR} · REVIEW ${qa.REVIEW} · INFO ${qa.INFO}`
    : "";
  const visual = item.visualQuality?.summary;
  const visualSummary = visual
    ? ` · Visual ERROR ${visual.ERROR} · REVIEW ${visual.REVIEW} · UNCHECKED ${visual.UNCHECKED}`
    : "";
  return `${item.lessonId}\t${item.action}\t${item.status}\tERROR ${item.validation.ERROR} · REVIEW ${item.validation.REVIEW} · INFO ${item.validation.INFO}${qaSummary}${visualSummary}\t${item.reason}`;
}

function runRender(lessonId) {
  return spawnSync("npm", ["run", "visual:build", "--", lessonId], {
    cwd: ROOT,
    env: {
      ...process.env,
      VISUAL_DRAFT_ONLY: "1",
      OMP_NUM_THREADS: "1",
      OPENBLAS_NUM_THREADS: "1",
      MKL_NUM_THREADS: "1",
      ONNX_PROVIDER: "CPUExecutionProvider",
    },
    encoding: "utf8",
    maxBuffer: 1024 * 1024 * 16,
  });
}

function buildDetails(unit) {
  const details = {};
  for (const item of unit.lessons) {
    const specPath = path.join(ROOT, "lessons", `${item.id}-video.json`);
    const inputPath = path.join(ROOT, "curriculum", `${item.id}.json`);
    const animationPath = path.join(
      ROOT,
      "animations",
      `${item.id.replaceAll("-", "_")}.py`,
    );
    if (
      ![specPath, inputPath, animationPath].every((file) => fs.existsSync(file))
    ) {
      details[item.id] = null;
      continue;
    }
    try {
      const { lesson, report } = contentForLesson(item.id);
      const contentSummary = contentAudit.summarizeFindings(report.findings);
      const qaReport = instructionalQuality.inspectLesson(item.id);
      const qaSummary = {
        ERROR: qaReport.findings.filter(
          (finding) => finding.severity === "ERROR",
        ).length,
        REVIEW: qaReport.findings.filter(
          (finding) => finding.severity === "REVIEW",
        ).length,
        INFO: qaReport.findings.filter((finding) => finding.severity === "INFO")
          .length,
      };
      const geometryChecks = visualGeometry.validateGeometry(
        lesson,
        fs.readFileSync(
          path.join(ROOT, "animations", lesson.animation.source),
          "utf8",
        ),
      );
      const pacingSource = pacingQuality.sourceAudit(
        lesson,
        null,
        JSON.parse(
          fs.readFileSync(path.join(ROOT, "animations/pacing.json"), "utf8"),
        ),
        fs.readFileSync(
          path.join(ROOT, "animations", lesson.animation.source),
          "utf8",
        ),
      );
      const pacingPreflightChecks = pacingSource.checks.filter(
        (finding) => finding.ruleId !== "timeline-not-generated",
      );
      const visualSummary = {
        ERROR: geometryChecks.filter((finding) => finding.status === "ERROR")
          .length,
        REVIEW: geometryChecks.filter((finding) => finding.status === "REVIEW")
          .length,
        INFO: geometryChecks.filter((finding) => finding.status === "INFO")
          .length,
        UNCHECKED: geometryChecks.filter(
          (finding) => finding.status === "UNCHECKED",
        ).length,
      };
      const summary = {
        ERROR:
          contentSummary.ERROR +
          qaSummary.ERROR +
          visualSummary.ERROR +
          pacingPreflightChecks.filter((finding) => finding.status === "ERROR")
            .length,
        REVIEW:
          contentSummary.REVIEW +
          qaSummary.REVIEW +
          visualSummary.REVIEW +
          pacingPreflightChecks.filter((finding) => finding.status === "REVIEW")
            .length,
        INFO: contentSummary.INFO + qaSummary.INFO + visualSummary.INFO,
      };
      const hash = inputDigest(lesson);
      details[item.id] = {
        lesson,
        report,
        instructionalQuality: {
          summary: qaSummary,
          findings: qaReport.findings,
          metrics: qaReport.metrics,
        },
        visualQuality: { summary: visualSummary, findings: geometryChecks },
        pacingPreflight: {
          checks: pacingPreflightChecks,
          REVIEW: pacingPreflightChecks.filter(
            (finding) => finding.status === "REVIEW",
          ).length,
          ERROR: pacingPreflightChecks.filter(
            (finding) => finding.status === "ERROR",
          ).length,
        },
        summary,
        inputHash: hash,
        media: inspectPublished(lesson),
      };
    } catch (error) {
      details[item.id] = { structuralError: error.message };
    }
  }
  return details;
}

function planWithDetails(unit, manifest, options, details) {
  const safeDetails = {};
  for (const lesson of unit.lessons) {
    const detail = details[lesson.id];
    if (detail?.structuralError) {
      safeDetails[lesson.id] = {
        inputHash: null,
        summary: { ERROR: 1, REVIEW: 0, INFO: 0 },
        media: { valid: false, reason: detail.structuralError },
      };
    } else safeDetails[lesson.id] = detail;
  }
  const rows = planLessons(unit, manifest, options, safeDetails);
  for (const row of rows) {
    const detail = details[row.lessonId];
    if (detail?.structuralError) {
      row.action = "blocked";
      row.reason = `Structural validation failed: ${detail.structuralError}`;
    }
    if (detail) {
      if (detail.lesson) row.lesson = detail.lesson;
      row.prerequisites =
        unit.lessons.find((item) => item.id === row.lessonId)?.prerequisites ??
        [];
      row.inputHash = detail.inputHash ?? null;
      row.validation = detail.summary ?? { ERROR: 1, REVIEW: 0, INFO: 0 };
      row.media = detail.media ?? null;
      row.report = detail.report ?? null;
      row.instructionalQuality = detail.instructionalQuality ?? null;
    }
  }
  return rows;
}

function attemptCount(record) {
  return (record?.attemptCount ?? 0) + 1;
}

function persistRecord(manifest, row, recordData) {
  const paths = outputPaths(row.lesson, recordData.draftPreviewUrl ?? null);
  const record = updateRecord(manifest, row, {
    outputPaths: paths,
    validationErrors: recordData.validationErrors ?? [],
    record: {
      status: recordData.status,
      renderInputHash: row.inputHash,
      failureReason: recordData.failureReason ?? null,
      renderingDurationSeconds: recordData.renderingDurationSeconds ?? null,
      narrationDurationSeconds: recordData.narrationDurationSeconds ?? null,
      spokenDurationSeconds: recordData.spokenDurationSeconds ?? null,
      finalVideoDurationSeconds: recordData.finalVideoDurationSeconds ?? null,
      fileSizeBytes: recordData.fileSizeBytes ?? null,
      validationFindings: recordData.validation ?? row.validation,
      validationIssueDetails: row.report?.findings ?? [],
      instructionalQualitySummary: row.instructionalQuality?.summary ?? null,
      instructionalQualityFindings: row.instructionalQuality?.findings ?? [],
      visualQualitySummary:
        recordData.visualQuality?.summary ?? row.visualQuality?.summary ?? null,
      visualQualityFindings:
        recordData.visualQuality?.checks ?? row.visualQuality?.findings ?? [],
      attemptCount: recordData.attemptCount ?? 1,
      retryCount: recordData.retryCount ?? 0,
      lastUpdated: new Date().toISOString(),
    },
  });
  return record;
}

function verifyBuiltLesson(lesson, options = {}) {
  const inspected = inspectPublished(lesson, options);
  if (!inspected.valid) throw Error(inspected.reason);
  return inspected;
}

function draftPreview(lessonId) {
  if (
    lessonId === "equivalent-fractions" &&
    fs.existsSync(path.join(ROOT, "public/videos/equivalent-fractions.mp4"))
  )
    return "/review/visual/equivalent-fractions";
  const file = path.join(ROOT, "lessons", "visual-catalog.json");
  if (!fs.existsSync(file)) return null;
  const entry = JSON.parse(fs.readFileSync(file, "utf8")).find(
    (item) => item.lesson?.id === lessonId,
  );
  if (!entry) return null;
  if (entry.status !== "draft")
    throw Error(
      `Expected draft catalog entry for ${lessonId}; found ${entry.status}`,
    );
  return `/review/visual/${lessonId}`;
}

function readPacingReport(lessonId) {
  const file = path.join(
    ROOT,
    "animations/.cache",
    `${lessonId}-video`,
    "pacing-report.json",
  );
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
}

function runVisualQa(lessonId, options = {}) {
  if (options.inspectVisual) return options.inspectVisual(lessonId);
  const result = spawnSync(
    process.execPath,
    [path.join(ROOT, "scripts/qa/visual-quality.cjs"), "lesson", lessonId],
    { cwd: ROOT, encoding: "utf8", maxBuffer: 1024 * 1024 * 8 },
  );
  const file = path.join(ROOT, "reports/visual-qa/visual-quality.json");
  if (!fs.existsSync(file))
    throw Error(result.stderr?.trim() || "Visual QA did not write its report");
  const report = JSON.parse(fs.readFileSync(file, "utf8"));
  const lesson = report.lessons.find((entry) => entry.lessonId === lessonId);
  if (!lesson) throw Error(`Visual QA report omitted ${lessonId}`);
  return { ...lesson, commandStatus: result.status };
}

function runPacingQa(lessonId, options = {}) {
  if (options.inspectPacing) return options.inspectPacing(lessonId);
  const result = spawnSync(
    process.execPath,
    [path.join(ROOT, "scripts/qa/pacing-quality.cjs"), "lesson", lessonId],
    { cwd: ROOT, encoding: "utf8", maxBuffer: 1024 * 1024 * 8 },
  );
  const file = path.join(ROOT, "reports/pacing-qa/pacing-quality.json");
  if (!fs.existsSync(file))
    throw Error(result.stderr?.trim() || "Pacing QA did not write its report");
  const report = JSON.parse(fs.readFileSync(file, "utf8"));
  const lesson = report.lessons.find((entry) => entry.lessonId === lessonId);
  if (!lesson) throw Error(`Pacing QA report omitted ${lessonId}`);
  return { ...lesson, commandStatus: result.status };
}

function runBatch(options, injected = {}) {
  const unit = injected.unit ?? loadUnit(options.curriculumId);
  const manifest = injected.manifest ?? readManifest();
  const details = injected.details ?? buildDetails(unit);
  const rows = planWithDetails(unit, manifest, options, details);
  console.log(
    `PLAN ${options.curriculumId}${options.dryRun ? " (dry run)" : ""}`,
  );
  for (const row of rows) console.log(formatSummary(row));
  if (options.dryRun)
    return { dryRun: true, rows, reportPath: null, manifestChanged: false };

  const release = injected.acquireLock ? injected.acquireLock() : acquireLock();
  const saveManifest = injected.writeManifest ?? writeManifest;
  const reportItems = [];
  try {
    for (const row of rows) {
      if (row.action === "skip") {
        const prior = manifest.lessons[row.lessonId] ?? {};
        if (prior.status === "needs-review" && row.media?.valid && row.report) {
          const audioFile = path.join(
            ROOT,
            "animations/.cache",
            `${row.lessonId}-video`,
            "voice.wav",
          );
          persistRecord(manifest, row, {
            status: "needs-review",
            failureReason: null,
            narrationDurationSeconds: fs.existsSync(audioFile)
              ? readWavDuration(audioFile)
              : (prior.narrationDurationSeconds ?? null),
            renderingDurationSeconds: prior.renderingDurationSeconds ?? null,
            finalVideoDurationSeconds: row.media.media?.durationSeconds ?? null,
            fileSizeBytes: row.media.media?.fileSizeBytes ?? null,
            validation: row.validation,
            attemptCount: prior.attemptCount ?? 1,
            retryCount: prior.retryCount ?? 0,
            draftPreviewUrl:
              prior.outputPaths?.preview ?? draftPreview(row.lessonId),
          });
          saveManifest(manifest);
        }
        const refreshed = manifest.lessons[row.lessonId] ?? prior;
        reportItems.push({
          lessonId: row.lessonId,
          status: "skipped",
          productionStatus: refreshed.status ?? row.status,
          reason: row.reason,
          narrationDurationSeconds: refreshed.narrationDurationSeconds ?? null,
          renderingDurationSeconds: refreshed.renderingDurationSeconds ?? null,
          finalVideoDurationSeconds:
            refreshed.finalVideoDurationSeconds ??
            row.media?.media?.durationSeconds ??
            null,
          fileSizeBytes:
            refreshed.fileSizeBytes ?? row.media?.media?.fileSizeBytes ?? null,
          validation: row.validation,
          validationFindings:
            row.report?.findings ?? refreshed.validationIssueDetails ?? [],
          instructionalQuality: row.instructionalQuality,
          draftPreviewUrl:
            refreshed.outputPaths?.preview ?? draftPreview(row.lessonId),
          pacing: readPacingReport(row.lessonId),
          cache: {
            disposition: COMPLETED.has(refreshed.status)
              ? "preserving existing completed assets"
              : row.media?.valid
                ? "valid unchanged output reused"
                : "no valid output",
          },
        });
        continue;
      }
      if (row.action === "blocked") {
        const record = manifest.lessons[row.lessonId];
        if (!COMPLETED.has(record?.status)) {
          persistRecord(manifest, row, {
            status: "failed",
            failureReason: row.reason,
            validationErrors: [
              ...(row.report?.findings.filter(
                (finding) =>
                  finding.classification === "ERROR" ||
                  finding.severity === "ERROR",
              ) ?? []),
              ...(row.instructionalQuality?.findings.filter(
                (finding) => finding.severity === "ERROR",
              ) ?? []),
            ],
            attemptCount: record?.attemptCount ?? 0,
            retryCount: record?.retryCount ?? 0,
          });
          saveManifest(manifest);
        }
        reportItems.push({
          lessonId: row.lessonId,
          status: "blocked",
          reason: row.reason,
          validation: row.validation,
          instructionalQuality: row.instructionalQuality,
        });
        continue;
      }

      const previous = manifest.lessons[row.lessonId];
      const unavailablePrerequisites = (row.prerequisites ?? []).filter(
        (prerequisiteId) => {
          const prerequisiteStatus = manifest.lessons[prerequisiteId]?.status;
          return (
            !COMPLETED.has(prerequisiteStatus) &&
            prerequisiteStatus !== "needs-review"
          );
        },
      );
      if (unavailablePrerequisites.length) {
        const reason = `Prerequisite did not finish rendering: ${unavailablePrerequisites.join(", ")}.`;
        persistRecord(manifest, row, {
          status: "failed",
          failureReason: reason,
          validation: row.validation,
          validationErrors: [reason],
          attemptCount: previous?.attemptCount ?? 0,
          retryCount: previous?.retryCount ?? 0,
        });
        saveManifest(manifest);
        reportItems.push({
          lessonId: row.lessonId,
          status: "blocked",
          productionStatus: "failed",
          reason,
          validation: row.validation,
          validationFindings: row.report?.findings ?? [],
          instructionalQuality: row.instructionalQuality,
        });
        continue;
      }
      const retryCount = options.retryFailed
        ? (previous?.retryCount ?? 0) + 1
        : (previous?.retryCount ?? 0);
      if (row.action === "recover") {
        const verified = verifyBuiltLesson(row.lesson);
        const previewUrl = draftPreview(row.lessonId);
        const folder = path.join(
          ROOT,
          "animations/.cache",
          `${row.lessonId}-video`,
        );
        const narrationDurationSeconds = readWavDuration(
          path.join(folder, "voice.wav"),
        );
        const timeline = JSON.parse(
          fs.readFileSync(path.join(folder, "timeline.json"), "utf8"),
        );
        const spokenDurationSeconds = timeline
          .flatMap((scene) => scene.timing)
          .reduce((sum, cue) => sum + cue[1] - cue[0], 0);
        persistRecord(manifest, row, {
          status: row.validation.REVIEW ? "needs-review" : "rendered",
          failureReason: null,
          renderingDurationSeconds: 0,
          narrationDurationSeconds,
          spokenDurationSeconds,
          finalVideoDurationSeconds: verified.media.durationSeconds,
          fileSizeBytes: verified.media.fileSizeBytes,
          validation: row.validation,
          instructionalQuality: row.instructionalQuality,
          attemptCount: previous?.attemptCount ?? 1,
          retryCount: previous?.retryCount ?? 0,
          draftPreviewUrl: previewUrl,
        });
        saveManifest(manifest);
        reportItems.push({
          lessonId: row.lessonId,
          status: row.validation.REVIEW ? "needs-review" : "rendered",
          reason:
            "Recovered verified output after interrupted manifest update.",
          validation: row.validation,
          video: row.lesson.video,
          previewUrl,
          pacing: readPacingReport(row.lessonId),
        });
        continue;
      }

      const available = (injected.freeSpaceBytes ?? freeSpaceBytes)();
      if (available < (injected.minFreeBytes ?? MIN_FREE_BYTES)) {
        const reason = `Available disk space ${available} bytes is below the ${injected.minFreeBytes ?? MIN_FREE_BYTES} byte safety floor.`;
        persistRecord(manifest, row, {
          status: "failed",
          failureReason: reason,
          validation: row.validation,
          attemptCount: attemptCount(previous),
          retryCount,
        });
        saveManifest(manifest);
        reportItems.push({
          lessonId: row.lessonId,
          status: "failed",
          reason,
          validation: row.validation,
        });
        continue;
      }

      persistRecord(manifest, row, {
        status: "rendering",
        failureReason: null,
        validation: row.validation,
        attemptCount: attemptCount(previous),
        retryCount,
      });
      saveManifest(manifest);
      const started = process.hrtime.bigint();
      let renderOutput;
      try {
        renderOutput = (injected.render ?? runRender)(row.lessonId);
        if (renderOutput.status !== 0)
          throw Error(
            renderOutput.stderr?.trim() ||
              renderOutput.stdout?.trim() ||
              `visual:build exited with ${renderOutput.status}`,
          );
        const verified = (injected.verify ?? verifyBuiltLesson)(row.lesson);
        const folder = path.join(
          ROOT,
          "animations/.cache",
          `${row.lessonId}-video`,
        );
        const narrationDurationSeconds = readWavDuration(
          path.join(folder, "voice.wav"),
        );
        const timeline = JSON.parse(
          fs.readFileSync(path.join(folder, "timeline.json"), "utf8"),
        );
        const spokenDurationSeconds = timeline
          .flatMap((scene) => scene.timing)
          .reduce((sum, cue) => sum + cue[1] - cue[0], 0);
        const previewUrl = draftPreview(row.lessonId);
        const renderingDurationSeconds =
          Number(process.hrtime.bigint() - started) / 1e9;
        const visualQuality = injected.render
          ? row.visualQuality
          : runVisualQa(row.lessonId, injected);
        row.visualQuality = visualQuality;
        const pacingQuality = injected.render
          ? (injected.inspectPacing?.(row.lessonId) ?? row.pacing ?? null)
          : runPacingQa(row.lessonId, injected);
        row.pacingQuality = pacingQuality;
        const visualErrors =
          visualQuality?.checks?.filter((finding) => finding.status === "ERROR")
            .length ?? 0;
        const visualReviews =
          visualQuality?.checks?.filter(
            (finding) =>
              finding.status === "REVIEW" || finding.status === "UNCHECKED",
          ).length ?? 0;
        const pacingErrors =
          pacingQuality?.checks?.filter((finding) => finding.status === "ERROR")
            .length ?? 0;
        const state =
          row.validation.REVIEW || visualErrors || visualReviews || pacingErrors
            ? "needs-review"
            : "rendered";
        persistRecord(manifest, row, {
          status: state,
          failureReason: null,
          renderingDurationSeconds,
          narrationDurationSeconds,
          spokenDurationSeconds,
          finalVideoDurationSeconds: verified.media.durationSeconds,
          fileSizeBytes: verified.media.fileSizeBytes,
          validation: row.validation,
          visualQuality,
          pacingPreflight: row.pacingPreflight,
          pacingQuality,
          attemptCount: attemptCount(previous),
          retryCount,
          draftPreviewUrl: previewUrl,
        });
        saveManifest(manifest);
        const rendererCache = {
          narrationHits: (
            renderOutput.stdout?.match(/^Narration cache hit:/gm) ?? []
          ).length,
          animationHit: /^Animation cache hit:/m.test(
            renderOutput.stdout ?? "",
          ),
        };
        reportItems.push({
          lessonId: row.lessonId,
          status: state,
          narrationDurationSeconds,
          spokenDurationSeconds,
          renderingDurationSeconds,
          finalVideoDurationSeconds: verified.media.durationSeconds,
          fileSizeBytes: verified.media.fileSizeBytes,
          validation: row.validation,
          validationFindings: row.report.findings,
          instructionalQuality: row.instructionalQuality,
          visualQuality,
          draftPreviewUrl: previewUrl,
          pacing: pacingQuality ?? readPacingReport(row.lessonId),
          cache: rendererCache,
          failureDetails: null,
        });
      } catch (error) {
        const renderingDurationSeconds =
          Number(process.hrtime.bigint() - started) / 1e9;
        const reason = error.message;
        persistRecord(manifest, row, {
          status: "failed",
          failureReason: reason,
          renderingDurationSeconds,
          validation: row.validation,
          attemptCount: attemptCount(previous),
          retryCount,
        });
        saveManifest(manifest);
        reportItems.push({
          lessonId: row.lessonId,
          status: "failed",
          renderingDurationSeconds,
          reason,
          failureDetails: {
            stdout: renderOutput?.stdout ?? "",
            stderr: renderOutput?.stderr ?? "",
          },
          validation: row.validation,
          validationFindings: row.report?.findings ?? [],
          instructionalQuality: row.instructionalQuality,
        });
      }
    }
  } finally {
    release();
  }

  const report = {
    schemaVersion: 1,
    curriculumId: options.curriculumId,
    generatedAt: new Date().toISOString(),
    dryRun: false,
    approved: false,
    batchPolicy: {
      sequential: true,
      draftOnly: true,
      reviewPermitsRender: true,
      errorsBlockRender: true,
      maximumFailedRetries: MAX_RETRIES,
      minimumFreeDiskBytes: MIN_FREE_BYTES,
    },
    items: reportItems,
  };
  if (injected.writeReport) injected.writeReport(report);
  else atomicJson(path.join(ROOT, REPORT_PATH), report);
  console.log(`Production report: ${REPORT_PATH}`);
  return {
    dryRun: false,
    rows,
    report,
    reportPath: REPORT_PATH,
    manifestChanged: true,
  };
}

if (require.main === module) {
  try {
    runBatch(parseArgs(process.argv.slice(2)));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = {
  MAX_RETRIES,
  parseArgs,
  planLessons,
  inputDigest,
  digestFiles,
  parseMeasurements: contentAudit.parseMeasurements,
  probeVideo,
  assertPlayableProbe,
  inspectPublished,
  readWavDuration,
  loadUnit,
  contentForLesson,
  buildDetails,
  runBatch,
};
