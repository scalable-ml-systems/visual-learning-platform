const fs = require("node:fs");
const path = require("node:path");
const {
  candidateQa,
  copyCandidate,
  writeRegistry,
} = require("../curriculum/regenerate.cjs");

const ROOT = process.cwd();
const REGISTRY_PATH = path.join(
  ROOT,
  "curriculum/.production/regeneration-4b.json",
);
const JSON_PATH = path.join(ROOT, "reports/m4.6.4b/candidate-quality.json");
const MD_PATH = path.join(ROOT, "reports/m4.6.4b/candidate-quality.md");

async function browserChecks(entry, baseUrl) {
  if (process.env.CANDIDATE_BROWSER_SKIP === "1")
    return [1280, 1366, 1920, 390].map((width) => ({
      status: "UNCHECKED",
      reason:
        "Browser review-route verification is deferred until the candidate-aware Next build is available.",
      viewport: `${width}px`,
      route: `/review/visual/${entry.lessonId}`,
    }));
  let playwright;
  try {
    playwright = require("playwright");
  } catch {
    return [{ status: "UNCHECKED", reason: "Playwright is unavailable." }];
  }
  let browser;
  try {
    browser = await playwright.chromium.launch({ headless: true });
  } catch (error) {
    return [
      { status: "UNCHECKED", reason: `Chromium unavailable: ${error.message}` },
    ];
  }
  const checks = [];
  try {
    for (const viewport of [
      { width: 1280, height: 720 },
      { width: 1366, height: 768 },
      { width: 1920, height: 1080 },
      { width: 390, height: 844 },
    ]) {
      const page = await browser.newPage({ viewport });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
      const url = `${baseUrl}/review/visual/${entry.lessonId}`;
      try {
        const response = await page.goto(url, {
          waitUntil: "networkidle",
          timeout: 25_000,
        });
        if (!response || response.status() >= 400)
          throw Error(`HTTP ${response?.status() ?? "no response"}`);
        const video = await page
          .locator("video")
          .first()
          .evaluate(
            (element) =>
              new Promise((resolve) => {
                const media = element;
                const finish = () =>
                  resolve({
                    src: media.currentSrc || media.src,
                    controls: media.controls,
                    paused: media.paused,
                    readyState: media.readyState,
                    width: media.videoWidth,
                    height: media.videoHeight,
                  });
                if (media.readyState >= 2) return finish();
                media.addEventListener("loadeddata", finish, { once: true });
                media.addEventListener("error", finish, { once: true });
                window.setTimeout(finish, 15_000);
                media.load();
              }),
          );
        const expected = entry.publicPaths?.video;
        const sourceMatches = Boolean(
          expected && new URL(video.src).pathname === expected,
        );
        checks.push({
          status:
            sourceMatches &&
            video.controls &&
            video.paused &&
            video.readyState >= 2 &&
            video.width > 0 &&
            video.height > 0 &&
            errors.length === 0
              ? "PASSED"
              : "ERROR",
          viewport: `${viewport.width}x${viewport.height}`,
          route: `/review/visual/${entry.lessonId}`,
          reason: !sourceMatches
            ? `Review player source did not resolve to candidate media (${video.src}).`
            : !video.controls
              ? "Native video controls are missing."
              : !video.paused
                ? "Candidate unexpectedly autoplayed."
                : video.readyState < 2 ||
                    video.width === 0 ||
                    video.height === 0
                  ? "Browser did not decode candidate media metadata and a frame."
                  : errors.length
                    ? "Browser runtime errors occurred."
                    : "Candidate review route decoded a video frame, remained paused, and exposed native controls.",
          videoSource: video.src,
          runtimeErrors: errors,
        });
      } catch (error) {
        checks.push({
          status: "UNCHECKED",
          viewport: `${viewport.width}x${viewport.height}`,
          route: `/review/visual/${entry.lessonId}`,
          reason: error.message,
        });
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
  return checks;
}

async function dashboardAuthenticationCheck(baseUrl) {
  if (process.env.CANDIDATE_BROWSER_SKIP === "1")
    return {
      status: "UNCHECKED",
      reason:
        "Authentication browser check was deferred with candidate route checks.",
    };
  let playwright;
  try {
    playwright = require("playwright");
  } catch {
    return { status: "UNCHECKED", reason: "Playwright is unavailable." };
  }
  let browser;
  try {
    browser = await playwright.chromium.launch({ headless: true });
  } catch (error) {
    return {
      status: "UNCHECKED",
      reason: `Chromium unavailable: ${error.message}`,
    };
  }
  try {
    const page = await browser.newPage();
    const response = await page.goto(`${baseUrl}/review`, {
      waitUntil: "networkidle",
      timeout: 25_000,
    });
    const tokenInput = await page.locator("#review-token").count();
    const candidateQueueVisible = await page
      .getByRole("heading", { name: "Regenerated lesson candidates" })
      .count();
    return {
      status:
        response &&
        response.status() < 400 &&
        tokenInput === 1 &&
        candidateQueueVisible === 0
          ? "PASSED"
          : "ERROR",
      reason:
        response &&
        response.status() < 400 &&
        tokenInput === 1 &&
        candidateQueueVisible === 0
          ? "Unauthenticated /review shows the existing token login and does not expose the candidate queue."
          : "The local review token gate did not behave as expected.",
      httpStatus: response?.status() ?? null,
      tokenInputCount: tokenInput,
      unauthenticatedQueueCount: candidateQueueVisible,
    };
  } catch (error) {
    return { status: "UNCHECKED", reason: error.message };
  } finally {
    await browser.close();
  }
}

async function run() {
  if (!fs.existsSync(REGISTRY_PATH))
    throw Error(
      "Candidate registry does not exist. Run curriculum:regenerate first.",
    );
  const registry = JSON.parse(fs.readFileSync(REGISTRY_PATH, "utf8"));
  const lessons = [];
  for (const [id, entry] of Object.entries(registry.lessons)) {
    if (
      !["RENDERED", "NEEDS_REVIEW", "QA_FAILED"].includes(entry.status) ||
      !entry.candidateFolder
    ) {
      lessons.push({
        lessonId: id,
        status: entry.status ?? "BLOCKED",
        checks: [
          {
            status: "UNCHECKED",
            ruleId: "candidate-media",
            reason: "No candidate media is available for QA.",
          },
        ],
      });
      continue;
    }
    const folder = entry.candidateFolder;
    const report = await candidateQa(id, folder);
    report.browser = await browserChecks(
      entry,
      process.env.VISUAL_QA_BASE_URL ?? "http://127.0.0.1:3000",
    );
    const browserPlaceholders = report.visual.checks.filter(
      (item) => item.ruleId === "browser-layout",
    ).length;
    report.visual.checks = report.visual.checks.filter(
      (item) => item.ruleId !== "browser-layout",
    );
    report.findings = (report.findings ?? []).filter(
      (item) => item.ruleId !== "browser-layout",
    );
    report.findings.push(
      ...report.browser
        .filter((item) => item.status !== "PASSED")
        .map((item) => ({ ...item, ruleId: "browser-review-route" })),
    );
    const browserErrors = report.browser.filter(
      (item) => item.status === "ERROR",
    ).length;
    const browserUnchecked = report.browser.filter(
      (item) => item.status === "UNCHECKED",
    ).length;
    report.summary.ERROR += browserErrors;
    report.summary.UNCHECKED =
      Math.max(0, report.summary.UNCHECKED - browserPlaceholders) +
      browserUnchecked;
    report.summary.PASSED += report.browser.filter(
      (item) => item.status === "PASSED",
    ).length;
    fs.writeFileSync(
      path.join(folder, "candidate-qa.json"),
      `${JSON.stringify(report, null, 2)}\n`,
    );
    entry.qa = report;
    entry.status = report.summary.ERROR ? "QA_FAILED" : "NEEDS_REVIEW";
    entry.publicPaths = copyCandidate(id, folder, report);
    entry.fileSizeBytes = report.media.fileSizeBytes;
    lessons.push({
      lessonId: id,
      title: entry.title,
      status: entry.status,
      checks: report,
    });
  }
  const reviewAuthentication = await dashboardAuthenticationCheck(
    process.env.VISUAL_QA_BASE_URL ?? "http://127.0.0.1:3000",
  );
  registry.lessons = Object.fromEntries(
    lessons.map((item) => [item.lessonId, registry.lessons[item.lessonId]]),
  );
  writeRegistry({
    lessons: Object.fromEntries(
      lessons.map((item) => [item.lessonId, registry.lessons[item.lessonId]]),
    ),
  });
  const totals = lessons.reduce(
    (result, lesson) => {
      const summary = lesson.checks.summary ?? {};
      for (const key of Object.keys(result)) result[key] += summary[key] ?? 0;
      return result;
    },
    {
      PASSED: 0,
      ERROR: 0,
      REVIEW: 0,
      INFO: 0,
      UNCHECKED: 0,
      NOT_APPLICABLE: 0,
    },
  );
  const report = {
    generatedAt: new Date().toISOString(),
    reviewAuthentication,
    lessons: lessons.map(({ lessonId, title, status, checks }) => ({
      lessonId,
      title,
      status,
      checks: checks.summary ?? summarize(checks.checks ?? []),
    })),
    totals,
  };
  fs.mkdirSync(path.dirname(JSON_PATH), { recursive: true });
  fs.writeFileSync(JSON_PATH, `${JSON.stringify(report, null, 2)}\n`);
  const lines = [
    "# M4.6.4b Candidate QA",
    "",
    `Inspected ${lessons.length} candidate records.`,
    "",
    "| Lesson | Status | Passed | Errors | Review | Unchecked |",
    "|---|---|---:|---:|---:|---:|",
  ];
  for (const lesson of lessons) {
    const s = lesson.checks.summary ?? summarize(lesson.checks.checks ?? []);
    lines.push(
      `| ${lesson.lessonId} | ${lesson.status} | ${s.PASSED} | ${s.ERROR} | ${s.REVIEW} | ${s.UNCHECKED} |`,
    );
  }
  lines.push(
    "",
    "Browser and rendered-frame checks without sufficient evidence remain UNCHECKED. Candidate QA does not approve lessons.",
    "",
  );
  fs.writeFileSync(MD_PATH, lines.join("\n"));
  console.log(
    `Candidate QA: ${lessons.length} lessons · ${report.totals.PASSED} passed · ${report.totals.ERROR} errors · ${report.totals.REVIEW} review · ${report.totals.UNCHECKED} unchecked`,
  );
  console.log(`Review authentication: ${reviewAuthentication.status}`);
  return report;
}

function summarize(checks) {
  const result = {
    PASSED: 0,
    ERROR: 0,
    REVIEW: 0,
    INFO: 0,
    UNCHECKED: 0,
    NOT_APPLICABLE: 0,
  };
  for (const check of checks) {
    const status = check.status;
    if (result[status] !== undefined) result[status]++;
  }
  return result;
}

if (require.main === module)
  run().catch((error) => {
    console.error(error.stack ?? error.message);
    process.exitCode = 1;
  });
module.exports = {
  run,
  summarize,
  browserChecks,
  dashboardAuthenticationCheck,
};
