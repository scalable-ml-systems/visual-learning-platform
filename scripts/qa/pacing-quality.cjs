const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const instructional = require("./instructional-quality.cjs");

const ROOT = process.cwd();
const POLICY_PATH = path.join(ROOT, "animations/pacing.json");
const REPORT_DIR = path.join(ROOT, "reports/pacing-qa");
const REPORT_JSON = path.join(REPORT_DIR, "pacing-quality.json");
const REPORT_MD = path.join(REPORT_DIR, "pacing-quality.md");
const CACHE_PATH = path.join(ROOT, "animations/.cache/pacing-qa-cache.json");
const PYTHON_REPORTER = path.join(ROOT, "animations/pacing_report.py");
const SPOKEN_FORMS = path.join(ROOT, "animations/spoken_forms.py");
const QA_VERSION = "m4.6.4a.1";

function finding(lessonId, status, ruleId, reason, details = {}) {
  return { lessonId, status, ruleId, reason, ...details };
}

function hashFiles(files, extra = []) {
  const hash = crypto.createHash("sha256");
  for (const file of files) {
    hash.update(file);
    hash.update("\0");
    hash.update(fs.existsSync(file) ? fs.readFileSync(file) : "<missing>");
    hash.update("\0");
  }
  for (const value of extra) hash.update(String(value));
  return hash.digest("hex");
}

function countWords(lines) {
  return lines.reduce(
    (sum, line) =>
      sum +
      (String(line).match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)?.length ??
        0),
    0,
  );
}

function sourceAudit(lesson, timeline, policy, animationSource = "") {
  const checks = [];
  const scenes = lesson.scenes ?? [];
  if (
    !scenes.length ||
    scenes.some(
      (scene) =>
        !Array.isArray(scene.lines) ||
        scene.lines.some((line) => !String(line).trim()),
    )
  ) {
    checks.push(
      finding(
        lesson.id,
        "ERROR",
        "narration-script-empty",
        "Narration is missing or contains an empty line.",
      ),
    );
  } else {
    checks.push(
      finding(
        lesson.id,
        "PASSED",
        "narration-script-present",
        "Every narration scene contains non-empty lines.",
      ),
    );
  }
  const fixedWaits = [];
  const waitPatterns = [
    /self\.until\(\s*self\.cue\([^)]*\)\s*\+\s*(\d+(?:\.\d+)?)\s*\)/g,
    /self\.wait\(\s*(\d+(?:\.\d+)?)\s*\)/g,
  ];
  for (const pattern of waitPatterns) {
    for (const match of animationSource.matchAll(pattern)) {
      const seconds = Number(match[1]);
      if (
        seconds >
        Number(policy.pauseRangesSeconds?.sceneTransition?.maximum ?? 1.5)
      ) {
        fixedWaits.push({
          seconds,
          line: animationSource.slice(0, match.index).split("\n").length,
          source: match[0],
        });
      }
    }
  }
  if (fixedWaits.length) {
    const severity = fixedWaits.some((wait) => wait.seconds > 4)
      ? "ERROR"
      : "REVIEW";
    checks.push(
      finding(
        lesson.id,
        severity,
        "fixed-animation-wait",
        `${fixedWaits.length} Manim wait(s) exceed the configured scene-transition pause; verify each is active visual work rather than dead time.`,
        { fixedWaits },
      ),
    );
  }
  const lines = scenes.flatMap((scene) => scene.lines ?? []);
  const words = countWords(lines);
  checks.push(
    finding(
      lesson.id,
      "INFO",
      "narration-word-count",
      `Narration contains ${words} words; speech rate is measured separately from the rendered audio.`,
      { wordCount: words },
    ),
  );

  const declaredSceneSeconds = scenes.reduce(
    (sum, scene) => sum + Number(scene.durationSeconds ?? 0),
    0,
  );
  const fixedLegacyDuration =
    scenes.length > 0 &&
    scenes.every((scene) => Number(scene.durationSeconds) > 0) &&
    Math.abs(
      declaredSceneSeconds -
        Number(lesson.durationSeconds ?? declaredSceneSeconds),
    ) <=
      1 / Number(policy.frameRate || 16);
  if (fixedLegacyDuration) {
    checks.push(
      finding(
        lesson.id,
        "REVIEW",
        "legacy-fixed-scene-duration",
        "Lesson metadata assigns a duration to every scene and the values sum to the lesson duration. The current narrator-driven generator ignores these targets, but an existing cached timeline may still contain the old fixed allocation.",
        {
          declaredSceneDurationSeconds: Number(declaredSceneSeconds.toFixed(3)),
          lessonDurationSeconds: lesson.durationSeconds,
        },
      ),
    );
  } else {
    checks.push(
      finding(
        lesson.id,
        "PASSED",
        "narration-driven-duration-metadata",
        "No matching per-scene duration allocation was found in lesson metadata.",
      ),
    );
  }

  if (!timeline) {
    checks.push(
      finding(
        lesson.id,
        "UNCHECKED",
        "timeline-not-generated",
        "No generated narration timeline is available yet; scene timing can only be checked after Kokoro clips are measured.",
      ),
    );
    return { checks, wordCount: words, lines };
  }
  if (scenes.some((scene) => scene.visualStartSeconds === undefined)) {
    checks.push(
      finding(
        lesson.id,
        "UNCHECKED",
        "visual-narration-onset",
        "Scene metadata does not identify when the relevant visual appears, so narration-to-visual onset cannot be verified deterministically.",
      ),
    );
  }
  if (timeline.length !== scenes.length) {
    checks.push(
      finding(
        lesson.id,
        "ERROR",
        "timeline-scene-count",
        `Timeline has ${timeline.length} scenes for ${scenes.length} lesson scenes.`,
      ),
    );
    return { checks, wordCount: words, lines };
  }
  let lastEnd = 0;
  const sceneChecks = [];
  for (const [index, scene] of timeline.entries()) {
    const expected = scenes[index];
    const start = Number(scene.start);
    const end = Number(scene.end);
    const timing = scene.timing ?? [];
    if (index > 0 && start - lastEnd > 2) {
      const previous = timeline[index - 1];
      const transition = previous.pausesAfter?.at(-1);
      if (!transition?.reason) {
        const gapSeconds = start - lastEnd;
        checks.push(
          finding(
            lesson.id,
            gapSeconds > 4 ? "ERROR" : "REVIEW",
            "scene-transition-dead-gap",
            `There is an unexplained ${gapSeconds.toFixed(2)} second gap before scene ${index + 1}.`,
            {
              scene: index + 1,
              startSeconds: lastEnd,
              endSeconds: start,
              seconds: Number(gapSeconds.toFixed(3)),
            },
          ),
        );
      }
    }
    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      end <= start ||
      start < lastEnd - 0.05
    ) {
      checks.push(
        finding(
          lesson.id,
          "ERROR",
          "invalid-scene-timeline",
          `Scene ${index + 1} has invalid or overlapping timing.`,
          { scene: index + 1, startSeconds: start, endSeconds: end },
        ),
      );
      continue;
    }
    if (timing.length !== (expected.lines ?? []).length) {
      checks.push(
        finding(
          lesson.id,
          "ERROR",
          "timeline-caption-count",
          `Scene ${index + 1} has ${timing.length} narration intervals for ${(expected.lines ?? []).length} lines.`,
          { scene: index + 1 },
        ),
      );
      continue;
    }
    const firstCue = timing.length ? Number(timing[0][0]) : end;
    const lastCueEnd = timing.length ? Number(timing.at(-1)[1]) : start;
    if (lastCueEnd > end + 0.05) {
      checks.push(
        finding(
          lesson.id,
          "ERROR",
          "narration-beyond-scene",
          `Scene ${index + 1} narration ends after its associated scene.`,
          { scene: index + 1, cueEndSeconds: lastCueEnd, sceneEndSeconds: end },
        ),
      );
    }
    const visualLead = firstCue - start;
    const visualStart = Number(expected.visualStartSeconds);
    if (Number.isFinite(visualStart) && firstCue < visualStart - 0.25) {
      const earlySeconds = visualStart - firstCue;
      checks.push(
        finding(
          lesson.id,
          earlySeconds > 2 ? "ERROR" : "REVIEW",
          "narration-before-relevant-visual",
          `Scene ${index + 1} narration begins ${earlySeconds.toFixed(2)} seconds before its metadata-marked relevant visual.`,
          {
            scene: index + 1,
            startSeconds: firstCue,
            endSeconds: visualStart,
            seconds: Number(earlySeconds.toFixed(3)),
          },
        ),
      );
    }
    if (visualLead > 2) {
      checks.push(
        finding(
          lesson.id,
          visualLead > 4 ? "ERROR" : "REVIEW",
          "visual-before-narration",
          `Scene ${index + 1} begins ${visualLead.toFixed(2)} seconds before its first narration cue.`,
          {
            scene: index + 1,
            seconds: Number(visualLead.toFixed(3)),
            startSeconds: start,
            firstNarrationSeconds: firstCue,
          },
        ),
      );
    }
    const finalGap = end - lastCueEnd;
    const declaredPause = scene.pausesAfter?.at(-1);
    if (finalGap > 2 && !declaredPause?.reason) {
      checks.push(
        finding(
          lesson.id,
          finalGap > 4 ? "ERROR" : "REVIEW",
          "scene-narration-dead-gap",
          `Narration ends ${finalGap.toFixed(2)} seconds before scene ${index + 1} ends, without a documented visual or thinking-time reason.`,
          {
            scene: index + 1,
            seconds: Number(finalGap.toFixed(3)),
            startSeconds: lastCueEnd,
            endSeconds: end,
          },
        ),
      );
    }
    sceneChecks.push({
      scene: index + 1,
      startSeconds: start,
      endSeconds: end,
      firstNarrationSeconds: firstCue,
      lastNarrationSeconds: lastCueEnd,
      visualLeadSeconds: Number(visualLead.toFixed(3)),
      postNarrationSeconds: Number(finalGap.toFixed(3)),
    });
    lastEnd = end;
  }
  if (
    !checks.some(
      (item) =>
        item.ruleId === "invalid-scene-timeline" ||
        item.ruleId === "timeline-caption-count" ||
        item.ruleId === "timeline-scene-count",
    )
  )
    checks.push(
      finding(
        lesson.id,
        "PASSED",
        "timeline-structure",
        "Scene count, narration cue count, order, and cue boundaries agree.",
        { scenes: sceneChecks },
      ),
    );
  const cues = timeline.flatMap((scene) => scene.timing ?? []);
  const cueDuration = cues.reduce(
    (sum, [start, end]) => sum + Number(end) - Number(start),
    0,
  );
  return {
    checks,
    wordCount: words,
    lines,
    sceneChecks,
    timelineSpeechDurationSeconds: cueDuration,
  };
}

function parseVtt(text) {
  const normalized = text.replace(/^\uFEFF/, "").replace(/\r/g, "");
  const blocks = normalized
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean);
  const cues = [];
  const toSeconds = (stamp) => {
    const match = /^(?:(\d+):)?(\d{2}):(\d{2})[.,](\d{3})$/.exec(stamp);
    if (!match) return NaN;
    return (
      Number(match[1] ?? 0) * 3600 +
      Number(match[2]) * 60 +
      Number(match[3]) +
      Number(match[4]) / 1000
    );
  };
  for (const block of blocks) {
    if (block === "WEBVTT" || block.startsWith("NOTE ")) continue;
    const lines = block.split("\n");
    const timingIndex = lines.findIndex((line) => line.includes("-->"));
    if (timingIndex < 0) continue;
    const [start, end] = lines[timingIndex]
      .split("-->")
      .map((part) => part.trim().split(/\s+/)[0]);
    cues.push({
      start: toSeconds(start),
      end: toSeconds(end),
      text: lines
        .slice(timingIndex + 1)
        .join(" ")
        .trim(),
    });
  }
  return cues;
}

function normalizeCompare(text) {
  return String(text)
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.?!,;:]+$/g, "")
    .toLowerCase();
}

function captionAudit(lesson, cues, timeline, videoDuration, policy) {
  const findings = [];
  const expected = (lesson.scenes ?? []).flatMap((scene) => scene.lines ?? []);
  if (!cues.length)
    return [
      finding(
        lesson.id,
        "ERROR",
        "captions-empty",
        "Caption file contains no timed narration cues.",
      ),
    ];
  if (cues.length !== expected.length)
    findings.push(
      finding(
        lesson.id,
        "ERROR",
        "caption-count",
        `Found ${cues.length} caption cues for ${expected.length} narration lines.`,
        { expected: expected.length, actual: cues.length },
      ),
    );
  for (const [index, cue] of cues.entries()) {
    const sourceText = expected[index];
    if (
      !Number.isFinite(cue.start) ||
      !Number.isFinite(cue.end) ||
      cue.start < 0 ||
      cue.end <= cue.start ||
      cue.end > videoDuration + 0.1
    )
      findings.push(
        finding(
          lesson.id,
          "ERROR",
          "caption-bounds",
          `Caption ${index + 1} has invalid timing or extends beyond the video.`,
          {
            cue: index + 1,
            startSeconds: cue.start,
            endSeconds: cue.end,
            videoDurationSeconds: videoDuration,
          },
        ),
      );
    if (index > 0 && cue.start < cues[index - 1].end - 0.01)
      findings.push(
        finding(
          lesson.id,
          "ERROR",
          "caption-overlap",
          `Caption ${index + 1} overlaps the preceding cue.`,
          {
            cue: index + 1,
            startSeconds: cue.start,
            previousEndSeconds: cues[index - 1].end,
          },
        ),
      );
    if (
      sourceText !== undefined &&
      normalizeCompare(cue.text) !== normalizeCompare(sourceText)
    )
      findings.push(
        finding(
          lesson.id,
          "ERROR",
          "caption-content-mismatch",
          `Caption ${index + 1} does not match its narration line.`,
          { cue: index + 1, caption: cue.text, narration: sourceText },
        ),
      );
    const seconds = cue.end - cue.start;
    const words = countWords([cue.text]);
    const readingRate = words / seconds;
    if (seconds < Number(policy.minimumCaptionSeconds))
      findings.push(
        finding(
          lesson.id,
          "REVIEW",
          "caption-too-short",
          `Caption ${index + 1} displays for ${seconds.toFixed(2)} seconds.`,
          {
            cue: index + 1,
            startSeconds: cue.start,
            endSeconds: cue.end,
            seconds: Number(seconds.toFixed(3)),
          },
        ),
      );
    if (readingRate > Number(policy.maxCaptionWordsPerSecond))
      findings.push(
        finding(
          lesson.id,
          "REVIEW",
          "caption-reading-rate",
          `Caption ${index + 1} requires ${readingRate.toFixed(2)} words per second.`,
          {
            cue: index + 1,
            wordsPerSecond: Number(readingRate.toFixed(2)),
            startSeconds: cue.start,
            endSeconds: cue.end,
          },
        ),
      );
    const timelineCue = timeline?.flatMap((scene) => scene.timing ?? [])[index];
    if (
      timelineCue &&
      (Math.abs(cue.start - Number(timelineCue[0])) >
        Number(policy.maxCaptionDriftSeconds) ||
        Math.abs(cue.end - Number(timelineCue[1])) >
          Number(policy.maxCaptionDriftSeconds))
    )
      findings.push(
        finding(
          lesson.id,
          "ERROR",
          "caption-timeline-drift",
          `Caption ${index + 1} differs from the narration timeline by more than ${policy.maxCaptionDriftSeconds} seconds.`,
          {
            cue: index + 1,
            startSeconds: cue.start,
            endSeconds: cue.end,
            timelineStartSeconds: timelineCue[0],
            timelineEndSeconds: timelineCue[1],
          },
        ),
      );
  }
  if (!findings.length)
    findings.push(
      finding(
        lesson.id,
        "PASSED",
        "caption-sync",
        "Captions match narration text and scene timing, do not overlap, and remain within video bounds.",
        { cues: cues.length },
      ),
    );
  return findings;
}

function normalizationAudit(lesson, normalizedLines) {
  const sourceLines = (lesson.scenes ?? []).flatMap(
    (scene) => scene.lines ?? [],
  );
  const transformations = sourceLines.flatMap((line, index) =>
    normalizedLines[index] !== line
      ? [{ index, sourceText: line, spokenText: normalizedLines[index] }]
      : [],
  );
  return {
    status: "PASSED",
    sourceLines: sourceLines.length,
    transformations,
    pronunciationEvidence:
      "UNCHECKED: text normalization is deterministic; actual spoken phoneme pronunciation is not verified without a trusted audio transcript or human listening review.",
  };
}

function classifySpeechRate(wordsPerMinute, policy) {
  if (!Number.isFinite(wordsPerMinute)) return "UNCHECKED";
  const range = policy.narrationWordsPerMinute;
  if (
    wordsPerMinute < range.severeMinimum ||
    wordsPerMinute > range.severeMaximum
  )
    return "ERROR";
  if (wordsPerMinute < range.minimum || wordsPerMinute > range.maximum)
    return "REVIEW";
  return "PASSED";
}

function durationSync(wavDuration, videoDuration, tolerance = 0.25) {
  if (
    !Number.isFinite(wavDuration) ||
    !Number.isFinite(videoDuration) ||
    wavDuration <= 0 ||
    videoDuration <= 0
  )
    return {
      status: "ERROR",
      reason: "Narration or video duration is missing or empty.",
      differenceSeconds: null,
    };
  const difference = Math.abs(wavDuration - videoDuration);
  return {
    status: difference > tolerance ? "ERROR" : "PASSED",
    reason:
      difference > tolerance
        ? `Narration WAV and final video durations differ by ${difference.toFixed(3)} seconds.`
        : "Narration WAV and final video durations agree.",
    differenceSeconds: Number(difference.toFixed(3)),
  };
}

function speechNormalization(lines) {
  const result = spawnSync("python3", [SPOKEN_FORMS, JSON.stringify(lines)], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 1024 * 1024,
  });
  if (result.status !== 0)
    throw Error(result.stderr.trim() || "Spoken-form normalizer failed");
  return JSON.parse(result.stdout);
}

function runPacingMeasure(
  lesson,
  lessonPath,
  timelinePath,
  wavPath,
  videoPath,
  wordCount,
) {
  if (!fs.existsSync(videoPath))
    return { error: "Published video is missing." };
  const temporary = path.join(
    os.tmpdir(),
    `pacing-${lesson.id}-${process.pid}-${crypto.randomUUID()}.json`,
  );
  const result = spawnSync(
    "python3",
    [
      PYTHON_REPORTER,
      videoPath,
      "--timeline",
      timelinePath,
      "--wav",
      wavPath,
      "--words",
      String(wordCount),
      "--lesson-json",
      lessonPath,
      "--output",
      temporary,
    ],
    { cwd: ROOT, encoding: "utf8", maxBuffer: 1024 * 1024 * 8 },
  );
  try {
    if (!fs.existsSync(temporary))
      throw Error(
        result.stderr.trim() ||
          result.stdout.trim() ||
          "Pacing analysis did not return a report",
      );
    const report = JSON.parse(fs.readFileSync(temporary, "utf8"));
    return { ...report, analyzerExitCode: result.status };
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

function findLesson(id, options = {}) {
  const lessonPath = path.join(ROOT, "lessons", `${id}-video.json`);
  if (!fs.existsSync(lessonPath))
    throw Error(`Missing lesson JSON ${lessonPath}`);
  const lesson = JSON.parse(fs.readFileSync(lessonPath, "utf8"));
  const folder = options.candidateFolder
    ? path.resolve(options.candidateFolder)
    : path.join(ROOT, "animations/.cache", `${id}-video`);
  const timelinePath = path.join(folder, "timeline.json");
  const wavPath = path.join(folder, "voice.wav");
  const videoPath = options.candidateFolder
    ? path.join(folder, "final.mp4")
    : path.join(ROOT, "public", String(lesson.video).replace(/^\//, ""));
  const captionPath = options.candidateFolder
    ? path.join(folder, "captions.vtt")
    : path.join(ROOT, "public", String(lesson.captions).replace(/^\//, ""));
  const animationPath = lesson.animation?.source
    ? path.join(ROOT, "animations", lesson.animation.source)
    : null;
  const animationSource =
    animationPath && fs.existsSync(animationPath)
      ? fs.readFileSync(animationPath, "utf8")
      : "";
  const timeline = fs.existsSync(timelinePath)
    ? JSON.parse(fs.readFileSync(timelinePath, "utf8"))
    : null;
  const captionText = fs.existsSync(captionPath)
    ? fs.readFileSync(captionPath, "utf8")
    : "";
  return {
    lesson,
    lessonPath,
    folder,
    timelinePath,
    wavPath,
    videoPath,
    captionPath,
    animationPath,
    animationSource,
    timeline,
    captionText,
  };
}

function cacheKey(files, policy) {
  return hashFiles(
    [
      ...files,
      POLICY_PATH,
      PYTHON_REPORTER,
      SPOKEN_FORMS,
      path.join(ROOT, "animations/narrate.py"),
      path.join(ROOT, "animations/check.py"),
      path.join(ROOT, "scripts/qa/pacing-quality.cjs"),
      path.join(ROOT, "scripts/qa/instructional-quality.cjs"),
    ],
    [QA_VERSION, policy],
  );
}

function inspectLesson(id, options = {}) {
  const debug = (message) => {
    if (process.env.PACING_QA_DEBUG)
      process.stderr.write(`[pacing-qa] ${id} ${message}\n`);
  };
  const loaded = findLesson(id, options);
  debug("loaded files");
  const policy =
    options.policy ?? JSON.parse(fs.readFileSync(POLICY_PATH, "utf8"));
  const key = cacheKey(
    [
      loaded.lessonPath,
      loaded.timelinePath,
      loaded.wavPath,
      loaded.videoPath,
      loaded.captionPath,
      loaded.animationPath,
    ].filter(Boolean),
    policy,
  );
  const cache = fs.existsSync(CACHE_PATH)
    ? JSON.parse(fs.readFileSync(CACHE_PATH, "utf8"))
    : {};
  const cacheId = options.candidateFolder
    ? `${id}::candidate::${crypto.createHash("sha256").update(path.resolve(options.candidateFolder)).digest("hex").slice(0, 12)}`
    : id;
  if (!options.noCache && cache[cacheId]?.key === key)
    return { ...cache[cacheId].result, cache: "hit" };

  const source = sourceAudit(
    loaded.lesson,
    loaded.timeline,
    policy,
    loaded.animationSource,
  );
  debug("source audit complete");
  const normalizedLines = speechNormalization(source.lines);
  debug("spoken form normalization complete");
  const normalization = normalizationAudit(loaded.lesson, normalizedLines);
  const checks = [...source.checks];
  const metrics =
    fs.existsSync(loaded.videoPath) && fs.existsSync(loaded.timelinePath)
      ? runPacingMeasure(
          loaded.lesson,
          loaded.lessonPath,
          loaded.timelinePath,
          loaded.wavPath,
          loaded.videoPath,
          countWords(normalizedLines),
        )
      : {
          error: !fs.existsSync(loaded.videoPath)
            ? "Published video is missing."
            : "Generated narration timeline is missing.",
        };
  debug("audio and video metrics complete");
  if (metrics.error) {
    checks.push(
      finding(id, "ERROR", "audio-video-media-missing", metrics.error),
    );
  } else {
    if (
      metrics.audioStreamDurationSeconds === null ||
      metrics.audioStreamDurationSeconds === undefined
    ) {
      checks.push(
        finding(
          id,
          "ERROR",
          "video-audio-stream-missing",
          "The final MP4 has no measurable audio stream.",
        ),
      );
    } else if (
      Math.abs(
        metrics.audioStreamDurationSeconds - metrics.videoDurationSeconds,
      ) > 0.25
    ) {
      checks.push(
        finding(
          id,
          "ERROR",
          "video-audio-cutoff",
          `The MP4 audio stream ends ${Math.abs(metrics.audioStreamDurationSeconds - metrics.videoDurationSeconds).toFixed(2)} seconds away from the video duration.`,
          {
            audioStreamDurationSeconds: metrics.audioStreamDurationSeconds,
            videoDurationSeconds: metrics.videoDurationSeconds,
          },
        ),
      );
    }
    for (const row of metrics.silentIntervals ?? []) {
      if (["ERROR", "REVIEW"].includes(row.status)) {
        checks.push(
          finding(
            id,
            row.status,
            "unexplained-silence",
            `Unexplained silence lasts ${row.durationSeconds.toFixed(2)} seconds (${row.startSeconds.toFixed(2)}–${row.endSeconds.toFixed(2)}s).`,
            {
              startSeconds: row.startSeconds,
              endSeconds: row.endSeconds,
              durationSeconds: row.durationSeconds,
              staticOverlap: row.staticOverlap,
              scene: row.scene,
              reason: row.reason,
            },
          ),
        );
      }
    }
    if (metrics.openingSilenceStatus !== "PASSED")
      checks.push(
        finding(
          id,
          metrics.openingSilenceStatus,
          "opening-silence",
          `Opening silence is ${metrics.openingSilenceSeconds.toFixed(2)} seconds.`,
          { startSeconds: 0, endSeconds: metrics.openingSilenceSeconds },
        ),
      );
    if (metrics.closingSilenceStatus !== "PASSED")
      checks.push(
        finding(
          id,
          metrics.closingSilenceStatus,
          "closing-silence",
          `Closing silence is ${metrics.closingSilenceSeconds.toFixed(2)} seconds.`,
          {
            startSeconds: Number(
              (
                metrics.videoDurationSeconds - metrics.closingSilenceSeconds
              ).toFixed(3),
            ),
            endSeconds: metrics.videoDurationSeconds,
          },
        ),
      );
    const wordsPerMinute = metrics.narrationWordsPerMinute;
    if (wordsPerMinute !== null && wordsPerMinute !== undefined) {
      const range = policy.narrationWordsPerMinute;
      checks.push(
        finding(
          id,
          classifySpeechRate(wordsPerMinute, policy),
          "narration-speech-rate",
          `Effective narration rate is ${wordsPerMinute.toFixed(1)} WPM across authored narration cue windows. Acoustic-active rate is reported separately as articulation rate (${metrics.articulationRateWpm?.toFixed(1) ?? "unavailable"} WPM at ${policy.silenceThresholdDb} dB).`,
          {
            wordsPerMinute,
            target: [range.minimum, range.maximum],
            estimated: true,
            speechSeconds: metrics.activeNarrationDurationSeconds,
            utteranceSeconds: metrics.utteranceDurationSeconds,
            articulationRateWpm: metrics.articulationRateWpm,
            fullTrackWpm: metrics.fullTrackWpm,
            acousticSilenceThresholdDb: policy.silenceThresholdDb,
            wordCount: metrics.wordCount,
          },
        ),
      );
    } else
      checks.push(
        finding(
          id,
          "UNCHECKED",
          "narration-speech-rate",
          "Speech rate could not be estimated because audio activity or narration word count is unavailable.",
        ),
      );

    const levels = metrics.audioLevels ?? {};
    if (levels.peakVolumeDb === null || levels.meanVolumeDb === null) {
      checks.push(
        finding(
          id,
          "UNCHECKED",
          "audio-level-analysis",
          "FFmpeg did not return both peak and mean audio levels.",
          levels,
        ),
      );
    } else if (
      levels.peakVolumeDb !== null &&
      levels.peakVolumeDb >= policy.audioLoudness.clippingPeakVolumeDb
    )
      checks.push(
        finding(
          id,
          "ERROR",
          "audio-clipping",
          "Audio reaches the configured clipping limit.",
          levels,
        ),
      );
    else if (
      levels.peakVolumeDb !== null &&
      levels.peakVolumeDb >= policy.audioLoudness.reviewPeakVolumeDb
    )
      checks.push(
        finding(
          id,
          "REVIEW",
          "audio-peak-level",
          "Peak audio level is close to full scale; listen for distortion.",
          levels,
        ),
      );
    else if (
      levels.meanVolumeDb !== null &&
      (levels.meanVolumeDb < policy.audioLoudness.minimumMeanVolumeDb ||
        levels.meanVolumeDb > policy.audioLoudness.maximumMeanVolumeDb)
    )
      checks.push(
        finding(
          id,
          "REVIEW",
          "audio-loudness",
          "Mean audio level falls outside the configured local playback range.",
          levels,
        ),
      );
    else
      checks.push(
        finding(
          id,
          "PASSED",
          "audio-loudness-and-clipping",
          "Measured mean and peak audio levels are within configured limits; no peak reached the clipping threshold.",
          levels,
        ),
      );
    if (metrics.narrationWav?.error || !metrics.narrationWav?.available)
      checks.push(
        finding(
          id,
          "ERROR",
          "narration-wav-missing",
          metrics.narrationWav?.error ?? "Narration WAV is missing or empty.",
        ),
      );
    else {
      const sync = durationSync(
        metrics.narrationWav.durationSeconds,
        metrics.videoDurationSeconds,
      );
      checks.push(
        finding(id, sync.status, "narration-video-duration", sync.reason, {
          wavDurationSeconds: metrics.narrationWav.durationSeconds,
          videoDurationSeconds: metrics.videoDurationSeconds,
          differenceSeconds: sync.differenceSeconds,
        }),
      );
      if (
        metrics.narrationWav.sceneRmsRangeDb >
        policy.audioLoudness.maximumSceneRmsRangeDb
      )
        checks.push(
          finding(
            id,
            "REVIEW",
            "scene-loudness-consistency",
            `Scene RMS level range is ${metrics.narrationWav.sceneRmsRangeDb} dB.`,
            {
              rangeDb: metrics.narrationWav.sceneRmsRangeDb,
              scenes: metrics.narrationWav.sceneRmsDb,
            },
          ),
        );
      else
        checks.push(
          finding(
            id,
            "PASSED",
            "scene-loudness-consistency",
            "Per-scene narration RMS is within the configured range.",
            {
              rangeDb: metrics.narrationWav.sceneRmsRangeDb,
              scenes: metrics.narrationWav.sceneRmsDb,
            },
          ),
        );
    }
    const cues = parseVtt(loaded.captionText);
    checks.push(
      ...captionAudit(
        loaded.lesson,
        cues,
        loaded.timeline,
        metrics.videoDurationSeconds,
        policy,
      ),
    );
  }

  let contentQa;
  try {
    const instructionalReport = instructional.inspectLesson(id);
    const narrationFindings = instructionalReport.findings.filter(
      (item) =>
        item.section === "narration" ||
        /narration|duplicate-sentence|complex-sentence|long-sentence|academic-term/.test(
          item.ruleId,
        ),
    );
    contentQa = {
      source: "M4.6.1 instructional QA",
      reusedFindingCount: narrationFindings.length,
      findings: narrationFindings,
    };
  } catch (error) {
    contentQa = {
      source: "M4.6.1 instructional QA",
      reusedFindingCount: 0,
      findings: [],
      error: error.message,
    };
  }
  debug("instructional content QA complete");
  checks.push(
    finding(
      id,
      "UNCHECKED",
      "spoken-pronunciation-audio",
      "Actual phoneme pronunciation is not verified by text normalization; listen to the local audio during parent review.",
    ),
  );
  const result = {
    lessonId: id,
    title: loaded.lesson.title,
    subject: loaded.lesson.subject,
    videoDurationSeconds: metrics.videoDurationSeconds ?? null,
    narrationDurationSeconds: metrics.utteranceDurationSeconds ?? null,
    wordsPerMinute: metrics.narrationWordsPerMinute ?? null,
    articulationRateWpm: metrics.articulationRateWpm ?? null,
    activeSpeechDurationSeconds: metrics.activeNarrationDurationSeconds ?? null,
    fullTrackWpm: metrics.fullTrackWpm ?? null,
    totalSilencePercent: metrics.silencePercent ?? null,
    longestUnexplainedPauseSeconds: Math.max(
      0,
      ...(metrics.silentIntervals ?? [])
        .filter((row) => !row.reason)
        .map((row) => row.durationSeconds),
    ),
    pausesOverTwoSeconds: (metrics.excessiveUnexplainedPauses ?? []).filter(
      (row) => row.durationSeconds > policy.reviewUnexplainedSilenceSeconds,
    ).length,
    pausesOverFourSeconds: (metrics.excessiveUnexplainedPauses ?? []).filter(
      (row) => row.durationSeconds > policy.errorUnexplainedSilenceSeconds,
    ).length,
    staticAndSilentIntervals: metrics.staticFramesDuringSilence ?? [],
    estimatedRemovableDeadTimeSeconds:
      metrics.estimatedRemovableDeadTimeSeconds ?? 0,
    recommendedCorrectedDurationSeconds:
      metrics.recommendedCorrectedDurationSeconds ?? null,
    silentIntervals: metrics.silentIntervals ?? [],
    sceneTimingFindings: checks.filter((item) =>
      /scene|timeline/.test(item.ruleId),
    ),
    captionFindings: checks.filter((item) => item.ruleId.startsWith("caption")),
    speechNormalization: normalization,
    narrationContentQa: contentQa,
    audioSummary: {
      audioStreamDurationSeconds: metrics.audioStreamDurationSeconds ?? null,
      averagePauseSeconds: metrics.averagePauseSeconds ?? null,
      maximumPauseSeconds: metrics.maximumPauseSeconds ?? null,
      openingSilenceSeconds: metrics.openingSilenceSeconds ?? null,
      openingSilenceStatus: metrics.openingSilenceStatus ?? "UNCHECKED",
      closingSilenceSeconds: metrics.closingSilenceSeconds ?? null,
      closingSilenceStatus: metrics.closingSilenceStatus ?? "UNCHECKED",
      audioLevels: metrics.audioLevels ?? null,
      narrationWav: metrics.narrationWav
        ? {
            available: metrics.narrationWav.available,
            durationSeconds: metrics.narrationWav.durationSeconds,
            sceneRmsRangeDb: metrics.narrationWav.sceneRmsRangeDb,
          }
        : null,
      intentionalVisualOnlyIntervals:
        metrics.intentionalVisualOnlyIntervals ?? [],
      trailingSilence: metrics.trailingSilence ?? null,
    },
    checks,
    cache: "miss",
    cacheKey: key,
  };
  cache[cacheId] = { key, result };
  fs.mkdirSync(path.dirname(CACHE_PATH), { recursive: true });
  fs.writeFileSync(CACHE_PATH, `${JSON.stringify(cache, null, 2)}\n`);
  return result;
}

function unitLessonIds(unitId) {
  const parsed = spawnSync(
    "python3",
    [path.join(ROOT, "scripts/curriculum/parse_yaml.py"), unitId],
    { cwd: ROOT, encoding: "utf8" },
  );
  if (parsed.status !== 0)
    throw Error(parsed.stderr.trim() || `Curriculum not found: ${unitId}`);
  const unit = JSON.parse(parsed.stdout);
  return unit.lessons.map((item) => {
    if (item.id === "three-states-of-matter") return "states-of-matter";
    if (fs.existsSync(path.join(ROOT, "lessons", `${item.id}-video.json`)))
      return item.id;
    return (
      instructional
        .allLessonIds()
        .find(
          (id) =>
            JSON.parse(
              fs.readFileSync(
                path.join(ROOT, "lessons", `${id}-video.json`),
                "utf8",
              ),
            ).title === item.title,
        ) ?? item.id
    );
  });
}

function summarize(results, scope) {
  const checks = results.flatMap((lesson) => lesson.checks);
  const counts = Object.fromEntries(
    ["PASSED", "ERROR", "REVIEW", "INFO", "UNCHECKED", "NOT_APPLICABLE"].map(
      (status) => [
        status,
        checks.filter((item) => item.status === status).length,
      ],
    ),
  );
  const groups = new Map();
  for (const item of checks) {
    if (["PASSED", "INFO", "NOT_APPLICABLE"].includes(item.status)) continue;
    const rows = groups.get(item.ruleId) ?? [];
    rows.push({
      lessonId: item.lessonId,
      status: item.status,
      startSeconds: item.startSeconds,
      endSeconds: item.endSeconds,
      reason: item.reason,
    });
    groups.set(item.ruleId, rows);
  }
  const ranked = [...results].sort((a, b) => {
    const rank = (item) =>
      item.checks.some((entry) => entry.status === "ERROR")
        ? 2
        : item.checks.some((entry) => entry.status === "REVIEW")
          ? 1
          : 0;
    return (
      rank(b) - rank(a) ||
      b.pausesOverFourSeconds - a.pausesOverFourSeconds ||
      b.estimatedRemovableDeadTimeSeconds -
        a.estimatedRemovableDeadTimeSeconds ||
      b.totalSilencePercent - a.totalSilencePercent
    );
  });
  return {
    schemaVersion: 1,
    policyVersion: JSON.parse(fs.readFileSync(POLICY_PATH, "utf8")).version,
    generatedAt: new Date().toISOString(),
    scope,
    lessonsInspected: results.length,
    ...counts,
    applicableChecks: checks.filter((item) => item.status !== "NOT_APPLICABLE")
      .length,
    coveragePercent:
      counts.PASSED + counts.ERROR + counts.REVIEW
        ? Math.round(
            (1000 * (counts.PASSED + counts.ERROR + counts.REVIEW)) /
              (counts.PASSED + counts.ERROR + counts.REVIEW + counts.UNCHECKED),
          ) / 10
        : 0,
    estimatedTotalRemovableDeadTimeSeconds:
      Math.round(
        results.reduce(
          (sum, lesson) => sum + lesson.estimatedRemovableDeadTimeSeconds,
          0,
        ) * 1000,
      ) / 1000,
    worstFive: ranked.slice(0, 5).map((lesson) => ({
      lessonId: lesson.lessonId,
      title: lesson.title,
      videoDurationSeconds: lesson.videoDurationSeconds,
      wordsPerMinute: lesson.wordsPerMinute,
      totalSilencePercent: lesson.totalSilencePercent,
      longestUnexplainedPauseSeconds: lesson.longestUnexplainedPauseSeconds,
      pausesOverTwoSeconds: lesson.pausesOverTwoSeconds,
      pausesOverFourSeconds: lesson.pausesOverFourSeconds,
      estimatedRemovableDeadTimeSeconds:
        lesson.estimatedRemovableDeadTimeSeconds,
    })),
    groupedFindings: [...groups.entries()].map(([rootCause, findings]) => ({
      rootCause,
      count: findings.length,
      findings,
    })),
    lessons: results,
  };
}

function markdown(report) {
  const lines = [
    "# Narration, Silence and Video Pacing QA",
    "",
    `Scope ${report.scope} · ${report.lessonsInspected} lessons · Policy v${report.policyVersion}`,
    `Passed ${report.PASSED} · Errors ${report.ERROR} · Review ${report.REVIEW} · Info ${report.INFO} · Unchecked ${report.UNCHECKED} · Not applicable ${report.NOT_APPLICABLE} · Coverage ${report.coveragePercent}%`,
    `Estimated removable dead time: ${report.estimatedTotalRemovableDeadTimeSeconds.toFixed(1)} seconds. This estimate only counts unclassified silence above the 2-second allowance and is not a recommendation to cut meaningful demonstrations.`,
    "",
    "## Worst five",
    "",
    "| Lesson | Duration | Cue window | Effective WPM | Articulation WPM | Silence | Longest unexplained | >2s | >4s | Estimated removable |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
  ];
  for (const row of report.worstFive)
    lines.push(
      `| ${row.lessonId} | ${row.videoDurationSeconds?.toFixed(1) ?? "—"}s | ${row.narrationDurationSeconds?.toFixed(1) ?? "—"}s | ${row.wordsPerMinute?.toFixed(1) ?? "—"} | ${row.articulationRateWpm?.toFixed(1) ?? "—"} | ${row.totalSilencePercent?.toFixed(1) ?? "—"}% | ${row.longestUnexplainedPauseSeconds.toFixed(1)}s | ${row.pausesOverTwoSeconds} | ${row.pausesOverFourSeconds} | ${row.estimatedRemovableDeadTimeSeconds.toFixed(1)}s |`,
    );
  lines.push("", "## Shared root causes", "");
  for (const group of report.groupedFindings) {
    lines.push(`### ${group.rootCause} (${group.count})`, "");
    for (const row of group.findings)
      lines.push(
        `- **${row.status} · ${row.lessonId}**${row.startSeconds !== undefined ? ` at ${row.startSeconds.toFixed(2)}–${row.endSeconds.toFixed(2)}s` : ""} — ${row.reason}`,
      );
    lines.push("");
  }
  lines.push("## Lesson details", "");
  for (const lesson of report.lessons) {
    lines.push(
      `### ${lesson.title} (${lesson.lessonId})`,
      "",
      `Duration ${lesson.videoDurationSeconds?.toFixed(2) ?? "unavailable"}s · narration cue window ${lesson.narrationDurationSeconds?.toFixed(2) ?? "unavailable"}s · effective rate ${lesson.wordsPerMinute?.toFixed(1) ?? "unavailable"} WPM · articulation estimate ${lesson.articulationRateWpm?.toFixed(1) ?? "unavailable"} WPM · silence ${lesson.totalSilencePercent?.toFixed(1) ?? "unavailable"}% · longest unexplained ${lesson.longestUnexplainedPauseSeconds.toFixed(2)}s · removable estimate ${lesson.estimatedRemovableDeadTimeSeconds.toFixed(2)}s · corrected-duration estimate ${lesson.recommendedCorrectedDurationSeconds?.toFixed(2) ?? "unavailable"}s`,
      "",
      `Normalization changes ${lesson.speechNormalization.transformations.length}; actual pronunciation ${lesson.speechNormalization.pronunciationEvidence}`,
      "",
    );
    for (const check of lesson.checks)
      lines.push(
        `- **${check.status} · ${check.ruleId}** — ${check.reason}${check.startSeconds !== undefined ? ` (${check.startSeconds.toFixed(2)}–${check.endSeconds.toFixed(2)}s)` : ""}`,
      );
    lines.push("");
  }
  return `${lines.join("\n")}\n`;
}

function run(scope, ids, options = {}) {
  const results = [...new Set(ids)].map((id) => {
    try {
      return inspectLesson(id, options);
    } catch (error) {
      return {
        lessonId: id,
        title: id,
        videoDurationSeconds: null,
        narrationDurationSeconds: null,
        articulationRateWpm: null,
        wordsPerMinute: null,
        totalSilencePercent: null,
        longestUnexplainedPauseSeconds: 0,
        pausesOverTwoSeconds: 0,
        pausesOverFourSeconds: 0,
        estimatedRemovableDeadTimeSeconds: 0,
        speechNormalization: {
          transformations: [],
          pronunciationEvidence: "UNCHECKED",
        },
        checks: [finding(id, "ERROR", "pacing-qa-runner", error.message)],
      };
    }
  });
  let reportResults = results;
  if (scope !== "all" && fs.existsSync(REPORT_JSON)) {
    try {
      const previous = JSON.parse(fs.readFileSync(REPORT_JSON, "utf8"));
      const cache = fs.existsSync(CACHE_PATH)
        ? JSON.parse(fs.readFileSync(CACHE_PATH, "utf8"))
        : {};
      const replaced = new Set(results.map((lesson) => lesson.lessonId));
      const current = (previous.lessons ?? []).filter(
        (lesson) =>
          !replaced.has(lesson.lessonId) &&
          lesson.cacheKey &&
          cache[lesson.lessonId]?.key === lesson.cacheKey,
      );
      reportResults = [...current, ...results];
    } catch {
      reportResults = results;
    }
  }
  const report = summarize(reportResults, scope);
  report.scopeSummary = summarize(results, scope);
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.writeFileSync(REPORT_JSON, `${JSON.stringify(report, null, 2)}\n`);
  fs.writeFileSync(REPORT_MD, markdown(report));
  console.log(
    `Pacing QA ${scope}: ${report.scopeSummary.lessonsInspected} scoped lesson(s) · ${report.scopeSummary.PASSED} passed · ${report.scopeSummary.ERROR} errors · ${report.scopeSummary.REVIEW} review · ${report.scopeSummary.UNCHECKED} unchecked; consolidated report has ${report.lessonsInspected} current lessons`,
  );
  console.log(
    `Reports: ${path.relative(ROOT, REPORT_JSON)}, ${path.relative(ROOT, REPORT_MD)}`,
  );
  for (const lesson of results)
    console.log(
      `${lesson.lessonId}\tERROR ${lesson.checks.filter((item) => item.status === "ERROR").length}\tREVIEW ${lesson.checks.filter((item) => item.status === "REVIEW").length}\tUNCHECKED ${lesson.checks.filter((item) => item.status === "UNCHECKED").length}\t${lesson.videoDurationSeconds ?? "no-video"}s\t${lesson.pausesOverTwoSeconds} pauses >2s`,
    );
  return report;
}

function cli(args = process.argv.slice(2)) {
  const [scope, id] = args;
  if (scope === "lesson" && id) return run(`lesson:${id}`, [id]);
  if (scope === "unit" && id) return run(`unit:${id}`, unitLessonIds(id));
  if (scope === "all" && !id) return run("all", instructional.allLessonIds());
  throw Error(
    "Usage: pacing-quality.cjs lesson <lesson-id> | unit <unit-id> | all",
  );
}

module.exports = {
  countWords,
  sourceAudit,
  parseVtt,
  normalizeCompare,
  captionAudit,
  normalizationAudit,
  classifySpeechRate,
  durationSync,
  cacheKey,
  summarize,
  inspectLesson,
  run,
  unitLessonIds,
};

if (require.main === module) {
  try {
    const report = cli();
    if ((report.scopeSummary?.ERROR ?? report.ERROR) > 0) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
