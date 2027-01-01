const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const quality = require("./instructional-quality.cjs");
const geometryAudit = require("./visual-geometry.cjs");
const { visualLessonSchema } = require("../../lib/visualLessonSchema.ts");

const ROOT = process.cwd();
const CONFIG_PATH = path.join(ROOT, "config/visual-quality.json");
const REPORT_DIR = path.join(ROOT, "reports/visual-qa");
const FRAME_DIR = path.join(REPORT_DIR, "frames");
const REPORT_JSON = path.join(REPORT_DIR, "visual-quality.json");
const REPORT_MD = path.join(REPORT_DIR, "visual-quality.md");
const CACHE_FILE = path.join(ROOT, "animations/.cache/visual-qa-cache.json");
const OBSERVATIONS_FILE = path.join(REPORT_DIR, "observations.json");
const FFMPEG = path.join(ROOT, "animations/.cache/render/bin/ffmpeg");
const FFPROBE = path.join(ROOT, "animations/.cache/render/bin/ffprobe");
const QA_VERSION = "m4.6.3.1";

function finding(lessonId, status, ruleId, reason, details = {}) {
  return { lessonId, status, ruleId, reason, ...details };
}

function hashFiles(files, extras = []) {
  const hash = crypto.createHash("sha256");
  for (const file of files) {
    hash.update(file);
    hash.update("\0");
    hash.update(fs.existsSync(file) ? fs.readFileSync(file) : "<missing>");
    hash.update("\0");
  }
  for (const item of extras) hash.update(String(item));
  return hash.digest("hex");
}

function runTool(executable, args, options = {}) {
  const result = spawnSync(executable, args, {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 1024 * 1024 * 8,
    ...options,
  });
  if (result.status !== 0)
    throw Error(result.stderr?.trim() || `${path.basename(executable)} failed`);
  return result;
}

function loadLesson(id) {
  const lessonPath = path.join(ROOT, "lessons", `${id}-video.json`);
  if (!fs.existsSync(lessonPath))
    throw Error(`Lesson file is missing: ${lessonPath}`);
  const lesson = JSON.parse(fs.readFileSync(lessonPath, "utf8"));
  visualLessonSchema.parse(lesson);
  const sourcePath = lesson.animation?.source
    ? path.join(ROOT, "animations", lesson.animation.source)
    : null;
  const source =
    sourcePath && fs.existsSync(sourcePath)
      ? fs.readFileSync(sourcePath, "utf8")
      : "";
  return { lesson, lessonPath, sourcePath, source };
}

function mediaInspection(lesson, options = {}) {
  const candidateFolder = options.candidateFolder
    ? path.resolve(options.candidateFolder)
    : null;
  const publicVideo = candidateFolder
    ? path.join(candidateFolder, "final.mp4")
    : path.join(ROOT, "public", lesson.video.replace(/^\//, ""));
  const checks = [];
  for (const [name, url] of [
    ["video", lesson.video],
    ["poster", lesson.poster],
    ["captions", lesson.captions],
  ]) {
    const file = candidateFolder
      ? path.join(
          candidateFolder,
          name === "video"
            ? "final.mp4"
            : name === "poster"
              ? "poster.jpg"
              : "captions.vtt",
        )
      : url
        ? path.join(ROOT, "public", url.replace(/^\//, ""))
        : "";
    checks.push(
      fs.existsSync(file) && fs.statSync(file).size > 0
        ? finding(
            lesson.id,
            "PASSED",
            `asset-${name}`,
            `The local ${name} file exists.`,
            { path: url, bytes: fs.statSync(file).size },
          )
        : finding(
            lesson.id,
            "ERROR",
            `asset-${name}-missing`,
            `The local ${name} file is missing or empty.`,
            { path: url ?? null },
          ),
    );
  }
  if (!fs.existsSync(publicVideo))
    return { checks, duration: null, videoPath: publicVideo };
  try {
    const probe = JSON.parse(
      runTool(FFPROBE, [
        "-v",
        "error",
        "-show_streams",
        "-show_format",
        "-of",
        "json",
        publicVideo,
      ]).stdout,
    );
    const streams = probe.streams ?? [];
    const hasVideo = streams.some((stream) => stream.codec_type === "video");
    const hasAudio = streams.some((stream) => stream.codec_type === "audio");
    const duration = Number(probe.format?.duration);
    const frameRateValue =
      streams.find((stream) => stream.codec_type === "video")?.avg_frame_rate ??
      "30/1";
    const [frameRateNumerator, frameRateDenominator] = frameRateValue
      .split("/")
      .map(Number);
    const frameRate = frameRateNumerator / (frameRateDenominator || 1);
    checks.push(
      finding(
        lesson.id,
        hasVideo && hasAudio ? "PASSED" : "ERROR",
        "media-streams",
        hasVideo && hasAudio
          ? "ffprobe found both audio and video streams."
          : "The MP4 is missing an audio or video stream.",
        {
          videoCodec:
            streams.find((stream) => stream.codec_type === "video")
              ?.codec_name ?? null,
          audioCodec:
            streams.find((stream) => stream.codec_type === "audio")
              ?.codec_name ?? null,
          durationSeconds: duration,
        },
      ),
    );
    return { checks, duration, frameRate, videoPath: publicVideo, probe };
  } catch (error) {
    checks.push(
      finding(
        lesson.id,
        "ERROR",
        "ffprobe-video",
        `ffprobe rejected the lesson video: ${error.message}`,
      ),
    );
    return { checks, duration: null, videoPath: publicVideo };
  }
}

function sceneTimes(id, lesson, duration, config, candidateFolder = null) {
  const timelinePath = candidateFolder
    ? path.join(path.resolve(candidateFolder), "timeline.json")
    : path.join(ROOT, "animations/.cache", `${id}-video`, "timeline.json");
  if (!fs.existsSync(timelinePath))
    return {
      timelinePath,
      scenes: [],
      reason: "Narration timeline is unavailable.",
    };
  const timeline = JSON.parse(fs.readFileSync(timelinePath, "utf8"));
  const inset = config.frameInsetSeconds;
  const scenes = [];
  for (const [index, scene] of timeline.entries()) {
    const start = Number(scene.start);
    const end = Number(scene.end);
    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start >= end ||
      end > duration + 0.25
    )
      return {
        timelinePath,
        scenes: [],
        reason: `Scene ${index + 1} has an invalid timeline interval.`,
      };
    const span = end - start;
    const innerInset = Math.min(inset, span / 8);
    scenes.push({
      index: index + 1,
      title: scene.title ?? lesson.scenes[index]?.title ?? `Scene ${index + 1}`,
      start,
      end,
      samples: [
        { position: "beginning", seconds: Math.min(end, start + innerInset) },
        { position: "middle", seconds: start + span / 2 },
        { position: "end", seconds: Math.max(start, end - innerInset) },
      ],
    });
  }
  return { timelinePath, scenes };
}

function isMostlyBlackPpm(file) {
  const bytes = fs.readFileSync(file);
  const header = /^P6\s+(\d+)\s+(\d+)\s+255\s/.exec(
    bytes.toString("ascii", 0, Math.min(bytes.length, 80)),
  );
  if (!header) throw Error(`Could not parse sampled frame ${file}`);
  const width = Number(header[1]);
  const height = Number(header[2]);
  const pixels = width * height;
  const offset = Buffer.byteLength(header[0], "ascii");
  const rgb = bytes.subarray(offset, offset + pixels * 3);
  let dark = 0;
  for (let index = 0; index + 2 < rgb.length; index += 3)
    if (rgb[index] < 8 && rgb[index + 1] < 8 && rgb[index + 2] < 8) dark++;
  return dark / pixels > 0.98;
}

function frameEvidence(id, lesson, media, config, candidateFolder = null) {
  if (!media.duration || !fs.existsSync(media.videoPath))
    return {
      checks: [
        finding(
          id,
          "UNCHECKED",
          "frame-extraction",
          "No playable video is available for representative frame sampling.",
        ),
      ],
      contactSheet: null,
      samples: [],
    };
  const timeline = sceneTimes(
    id,
    lesson,
    media.duration,
    config,
    candidateFolder,
  );
  if (!timeline.scenes.length)
    return {
      checks: [
        finding(
          id,
          "UNCHECKED",
          "scene-frame-sampling",
          timeline.reason ??
            "No scene intervals were found in the narration timeline.",
        ),
      ],
      contactSheet: null,
      samples: [],
    };

  const work = fs.mkdtempSync(path.join(os.tmpdir(), `visual-qa-${id}-`));
  try {
    const samples = timeline.scenes.flatMap((scene) =>
      scene.samples.map((sample) => ({
        scene: scene.index,
        sceneTitle: scene.title,
        ...sample,
      })),
    );
    const select = samples
      .map((sample, index) => {
        const frame = `eq(n\\,${Math.max(0, Math.round(sample.seconds * (media.frameRate || 30)))})`;
        sample.frameIndex = index;
        return frame;
      })
      .join("+");
    runTool(FFMPEG, [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-i",
      media.videoPath,
      "-vf",
      `select='${select}',scale=${config.contactSheetFrameWidth}:-2,format=rgb24`,
      "-fps_mode",
      "passthrough",
      "-c:v",
      "ppm",
      path.join(work, "frame-%03d.ppm"),
    ]);
    const frameFiles = fs
      .readdirSync(work)
      .filter((file) => /^frame-\d+\.ppm$/.test(file))
      .sort();
    if (frameFiles.length !== samples.length)
      throw Error(
        `Extracted ${frameFiles.length} of ${samples.length} requested scene frames.`,
      );
    const darkFrames = frameFiles.flatMap((file, index) =>
      isMostlyBlackPpm(path.join(work, file))
        ? [{ ...samples[index], tile: index + 1 }]
        : [],
    );
    fs.mkdirSync(FRAME_DIR, { recursive: true });
    const contactPath = path.join(
      FRAME_DIR,
      `${id}${candidateFolder ? "-m4.6.4b-candidate" : ""}.jpg`,
    );
    const rows = Math.ceil(frameFiles.length / 4);
    runTool(FFMPEG, [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-pattern_type",
      "glob",
      "-i",
      path.join(work, "frame-*.ppm"),
      "-vf",
      `tile=4x${rows}:padding=4:margin=4`,
      "-frames:v",
      "1",
      "-q:v",
      "5",
      contactPath,
    ]);
    const annotatedSamples = samples.map((sample, index) => ({
      ...sample,
      tile: index + 1,
    }));
    const checks = [
      finding(
        id,
        "PASSED",
        "scene-frame-extraction",
        `Extracted beginning, middle, and end frames for ${timeline.scenes.length} scenes.`,
        {
          scenes: timeline.scenes.length,
          sampledFrames: samples.length,
          contactSheet: path.relative(ROOT, contactPath),
          timeline: path.relative(ROOT, timeline.timelinePath),
        },
      ),
      darkFrames.length
        ? finding(
            id,
            "REVIEW",
            "possible-blank-frame",
            "Representative sampled frames are more than 98% near-black; confirm whether these are intended transitions.",
            {
              frames: darkFrames.map(({ scene, position, seconds, tile }) => ({
                scene,
                position,
                seconds,
                tile,
              })),
            },
          )
        : finding(
            id,
            "PASSED",
            "sampled-blank-frame",
            "No representative sampled frame is more than 98% near-black.",
          ),
      finding(
        id,
        "UNCHECKED",
        "rendered-frame-layout",
        "Frame extraction succeeded, but this local pipeline has no reliable automated detector for text collisions, out-of-bounds objects, equation legibility, residual text, or actual unit geometry. Review the contact sheet manually.",
        { contactSheet: path.relative(ROOT, contactPath) },
      ),
    ];
    return {
      checks,
      contactSheet: path.relative(ROOT, contactPath),
      samples: annotatedSamples,
    };
  } catch (error) {
    return {
      checks: [
        finding(
          id,
          "REVIEW",
          "frame-extraction-failed",
          `Could not create representative scene frames: ${error.message}`,
        ),
      ],
      contactSheet: null,
      samples: [],
    };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

function routeForLesson(lesson) {
  const subject = lesson.subject === "Math" ? "math" : "science";
  const direct = path.join(
    ROOT,
    "app",
    subject,
    "visual",
    lesson.id,
    "page.tsx",
  );
  if (fs.existsSync(direct)) return `/${subject}/visual/${lesson.id}`;
  const added = path.join(ROOT, "app", subject, lesson.id, "page.tsx");
  if (fs.existsSync(added)) return `/${subject}/${lesson.id}`;
  return null;
}

function visibleLayoutScript(
  minimumFontPx = 13,
  minimumContrast = 4.5,
  overlapThreshold = 16,
) {
  return `() => {
    const textNodes=[...document.querySelectorAll('h1,h2,h3,p,dt,dd,li,label,button')].filter((node)=>{
      const style=getComputedStyle(node);const rect=node.getBoundingClientRect();
      return rect.width>0&&rect.height>0&&style.visibility!=='hidden'&&style.display!=='none'&&!node.closest('[hidden],[aria-hidden="true"],details:not([open])');
    });
    const normalized=(value)=>value.replace(/\\s+/g,' ').trim().toLowerCase();
    const overlaps=[];for(let i=0;i<textNodes.length;i++)for(let j=i+1;j<textNodes.length;j++){
      const a=textNodes[i],b=textNodes[j];if(a.parentElement===b.parentElement)continue;
      const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();const w=Math.max(0,Math.min(x.right,y.right)-Math.max(x.left,y.left));const h=Math.max(0,Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top));
      if(w*h>${overlapThreshold})overlaps.push({a:normalized(a.innerText||a.textContent||''),b:normalized(b.innerText||b.textContent||''),area:Math.round(w*h)});
    }
    const clipped=textNodes.filter((node)=>{const s=getComputedStyle(node);return /(hidden|clip)/.test(s.overflow+s.overflowX+s.overflowY)&&(node.scrollHeight>node.clientHeight+1||node.scrollWidth>node.clientWidth+1)}).map(node=>normalized(node.innerText||node.textContent||''));
    const tiny=textNodes.filter((node)=>parseFloat(getComputedStyle(node).fontSize)<${minimumFontPx}).map(node=>({text:normalized(node.innerText||node.textContent||''),fontSize:getComputedStyle(node).fontSize}));
    const rgb=(value)=>{const m=value.match(/rgba?\\(([^)]+)\\)/);if(!m)return null;const p=m[1].split(',').map(Number);return p.length<3?null:{r:p[0],g:p[1],b:p[2],a:p[3]??1}};
    const linear=(v)=>{v/=255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4};
    const luminance=(c)=>0.2126*linear(c.r)+0.7152*linear(c.g)+0.0722*linear(c.b);
    const background=(node)=>{for(let el=node;el&&el!==document.documentElement;el=el.parentElement){const c=rgb(getComputedStyle(el).backgroundColor);if(c&&c.a>0.95)return c}return {r:255,g:255,b:255,a:1}};
    const lowContrast=textNodes.flatMap((node)=>{const style=getComputedStyle(node),fg=rgb(style.color);if(!fg)return[];const bg=background(node),a=luminance(fg),b=luminance(bg),ratio=(Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);return ratio<${minimumContrast}?[{text:normalized(node.innerText||node.textContent||''),ratio:Number(ratio.toFixed(2)),color:style.color,background:'rgb('+bg.r+', '+bg.g+', '+bg.b+')'}]:[]});
    const duplicates=[...new Map(textNodes.map((node)=>[normalized(node.innerText||node.textContent||''),textNodes.filter((other)=>normalized(other.innerText||other.textContent||'')===normalized(node.innerText||node.textContent||''))])).entries()].filter(([text,nodes])=>text.length>12&&nodes.length>1).map(([text,nodes])=>({text,count:nodes.length}));
    const videos=[...document.querySelectorAll('video')].map(video=>video.getBoundingClientRect());
    const videoObstructions=textNodes.flatMap(node=>{if(node.closest('video'))return[];const r=node.getBoundingClientRect();return videos.some(v=>Math.max(0,Math.min(r.right,v.right)-Math.max(r.left,v.left))*Math.max(0,Math.min(r.bottom,v.bottom)-Math.max(r.top,v.top))>16)?[{text:normalized(node.innerText||node.textContent||'')}]:[]});
    return {viewport:{width:innerWidth,height:innerHeight},document:{width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight},horizontalOverflow:document.documentElement.scrollWidth>innerWidth,overlaps,clipped,tiny,lowContrast,duplicates,videoObstructions,videoCount:videos.length,learnCount:document.querySelectorAll('[aria-label="Learn"]').length};
  }`;
}

function evaluateLayout(lessonId, layout, viewport, route, config) {
  const checks = [];
  const details = { viewport: viewport.name, route };
  if (layout.horizontalOverflow)
    checks.push(
      finding(
        lessonId,
        "ERROR",
        "horizontal-overflow",
        "Rendered document is wider than the viewport.",
        { ...details, ...layout.document },
      ),
    );
  if (layout.overlaps.length)
    checks.push(
      finding(
        lessonId,
        "ERROR",
        "overlapping-elements",
        "Visible instructional element rectangles overlap.",
        { ...details, overlaps: layout.overlaps },
      ),
    );
  if (layout.clipped.length)
    checks.push(
      finding(
        lessonId,
        "ERROR",
        "clipped-text",
        "Visible instructional text is clipped by an overflow rule.",
        { ...details, elements: layout.clipped },
      ),
    );
  if (layout.tiny.length)
    checks.push(
      finding(
        lessonId,
        "REVIEW",
        "small-font",
        `Some visible learner text is below ${config.minimumReadableFontPx}px.`,
        { ...details, elements: layout.tiny },
      ),
    );
  if ((layout.lowContrast ?? []).length)
    checks.push(
      finding(
        lessonId,
        "REVIEW",
        "low-contrast-text",
        `Some learner text has an estimated contrast ratio below ${config.minimumContrastRatio}:1 against its nearest solid background.`,
        { ...details, elements: layout.lowContrast },
      ),
    );
  if ((layout.videoObstructions ?? []).length)
    checks.push(
      finding(
        lessonId,
        "REVIEW",
        "video-controls-obstruction",
        "Instructional text overlaps the video rectangle and may be obstructed by native controls.",
        { ...details, elements: layout.videoObstructions },
      ),
    );
  if (layout.duplicates.length)
    checks.push(
      finding(
        lessonId,
        "REVIEW",
        "duplicate-visible-text",
        "Normalized paragraphs appear more than once in rendered learner content.",
        { ...details, duplicates: layout.duplicates },
      ),
    );
  if (
    layout.document.height - viewport.height >
      config.maximumDesktopVerticalOverflowPx &&
    viewport.width >= 1280
  )
    checks.push(
      finding(
        lessonId,
        "REVIEW",
        "desktop-vertical-scroll",
        "Desktop content extends below the viewport by more than the configured allowance.",
        { ...details, overflowPx: layout.document.height - viewport.height },
      ),
    );
  if (!checks.length)
    checks.push(
      finding(
        lessonId,
        "PASSED",
        "browser-layout",
        "Viewport layout checks passed for visible learner content.",
        details,
      ),
    );
  return checks;
}

async function browserInspection(id, route, config) {
  let playwright;
  try {
    playwright = require("playwright");
  } catch {
    return config.viewports.map((viewport) =>
      finding(
        id,
        "UNCHECKED",
        "browser-layout",
        "Playwright is not installed in this workspace; no Chromium layout or runtime check was performed.",
        {
          viewport: viewport.name,
          dimensions: `${viewport.width}x${viewport.height}`,
          route,
        },
      ),
    );
  }
  if (!route)
    return config.viewports.map((viewport) =>
      finding(
        id,
        "UNCHECKED",
        "browser-layout",
        "No direct learner route exists for this draft. Parent review routes remain protected and were not accessed.",
        {
          viewport: viewport.name,
          dimensions: `${viewport.width}x${viewport.height}`,
          route: null,
        },
      ),
    );
  let browser;
  try {
    browser = await playwright.chromium.launch({ headless: true });
  } catch (error) {
    return config.viewports.map((viewport) =>
      finding(
        id,
        "UNCHECKED",
        "browser-layout",
        `Playwright is installed but its local Chromium binary could not launch: ${error.message}`,
        {
          viewport: viewport.name,
          dimensions: `${viewport.width}x${viewport.height}`,
          route,
        },
      ),
    );
  }
  const checks = [];
  try {
    for (const viewport of config.viewports) {
      const page = await browser.newPage({
        viewport: { width: viewport.width, height: viewport.height },
      });
      const runtimeErrors = [];
      page.on("pageerror", (error) => runtimeErrors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") runtimeErrors.push(message.text());
      });
      let response;
      try {
        response = await page.goto(
          `${process.env.VISUAL_QA_BASE_URL ?? "http://127.0.0.1:3000"}${route}`,
          { waitUntil: "networkidle", timeout: 20000 },
        );
      } catch (error) {
        checks.push(
          finding(
            id,
            "UNCHECKED",
            "browser-navigation",
            `Could not load the local page: ${error.message}`,
            { viewport: viewport.name, route },
          ),
        );
        await page.close();
        continue;
      }
      const layout = await page.evaluate(
        `(${visibleLayoutScript(
          config.minimumReadableFontPx,
          config.minimumContrastRatio,
          config.overlapAreaThresholdPx,
        )})()`,
      );
      const status = response?.status() ?? 0;
      if (status >= 400)
        checks.push(
          finding(
            id,
            "ERROR",
            "route-response",
            `Lesson route returned HTTP ${status}.`,
            { viewport: viewport.name, route },
          ),
        );
      checks.push(...evaluateLayout(id, layout, viewport, route, config));
      if (runtimeErrors.length)
        checks.push(
          finding(
            id,
            "ERROR",
            "browser-runtime",
            "Browser runtime or console errors were reported.",
            { viewport: viewport.name, route, errors: runtimeErrors },
          ),
        );
      else
        checks.push(
          finding(
            id,
            "PASSED",
            "browser-runtime",
            "No React runtime errors or console errors were observed.",
            { viewport: viewport.name, route },
          ),
        );
      await page.close();
    }
  } finally {
    await browser.close();
  }
  return checks;
}

function cacheKey(
  lesson,
  lessonPath,
  sourcePath,
  videoPath,
  timelinePath,
  browserState,
  route,
) {
  const files = [
    lessonPath,
    sourcePath,
    videoPath,
    timelinePath,
    CONFIG_PATH,
    path.join(ROOT, "scripts/qa/visual-quality.cjs"),
    path.join(ROOT, "scripts/qa/visual-geometry.cjs"),
    path.join(ROOT, "lib/visualLessonSchema.ts"),
    path.join(ROOT, "package.json"),
    ...["app/math/visual", "app/science/visual", "app/math", "app/science"].map(
      (folder) => {
        const candidate = route
          ? path.join(ROOT, folder, route.split("/").at(-1), "page.tsx")
          : "";
        return candidate && fs.existsSync(candidate) ? candidate : null;
      },
    ),
  ].filter(Boolean);
  files.push(OBSERVATIONS_FILE);
  return hashFiles(files, [
    QA_VERSION,
    browserState,
    route,
    lesson.visualGeometry,
  ]);
}

async function inspectLesson(id, options = {}) {
  const { lesson, lessonPath, sourcePath, source } = loadLesson(id);
  const config =
    options.config ?? JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
  const candidateFolder = options.candidateFolder
    ? path.resolve(options.candidateFolder)
    : null;
  const media = mediaInspection(lesson, { candidateFolder });
  const timelinePath = candidateFolder
    ? path.join(candidateFolder, "timeline.json")
    : path.join(ROOT, "animations/.cache", `${id}-video`, "timeline.json");
  let playwrightAvailable = false;
  try {
    require.resolve("playwright");
    playwrightAvailable = true;
  } catch {}
  const browserState = playwrightAvailable
    ? "playwright-installed"
    : "playwright-missing";
  const route = routeForLesson(lesson);
  const key = cacheKey(
    lesson,
    lessonPath,
    sourcePath,
    media.videoPath,
    timelinePath,
    browserState,
    route,
  );
  const cache = fs.existsSync(CACHE_FILE)
    ? JSON.parse(fs.readFileSync(CACHE_FILE, "utf8"))
    : {};
  const cacheId = candidateFolder
    ? `${id}::candidate::${crypto.createHash("sha256").update(candidateFolder).digest("hex").slice(0, 12)}`
    : id;
  const cached = cache[cacheId];
  if (
    !options.noCache &&
    cached?.key === key &&
    (!cached.contactSheet ||
      fs.existsSync(path.join(ROOT, cached.contactSheet)))
  )
    return { ...cached.result, cache: "hit" };

  const geometryChecks = geometryAudit.validateGeometry(lesson, source);
  const frames = frameEvidence(id, lesson, media, config, candidateFolder);
  const browserChecks = options.skipBrowser
    ? config.viewports.map((viewport) =>
        finding(
          id,
          "UNCHECKED",
          "browser-layout",
          "Candidate browser route verification has not run yet.",
          { viewport: viewport.name, route },
        ),
      )
    : await browserInspection(id, route, config);
  let staticDuplicates = [];
  try {
    staticDuplicates = quality
      .inspectLesson(id)
      .findings.filter((item) =>
        /duplicate|repeated|redundant/.test(item.ruleId),
      )
      .map((item) =>
        finding(
          id,
          item.severity === "ERROR"
            ? "ERROR"
            : item.severity === "INFO"
              ? "INFO"
              : "REVIEW",
          `source-${item.ruleId}`,
          item.reason,
          {
            text: item.affectedText,
            sourceLevel: "server-rendered DOM estimate",
          },
        ),
      );
  } catch (error) {
    staticDuplicates.push(
      finding(
        id,
        "UNCHECKED",
        "dom-duplicate-inspection",
        `Could not inspect server-rendered learner text: ${error.message}`,
      ),
    );
  }
  const checks = [
    ...media.checks,
    ...geometryChecks,
    ...frames.checks,
    ...browserChecks,
    ...staticDuplicates,
  ];
  const observations = fs.existsSync(OBSERVATIONS_FILE)
    ? (JSON.parse(fs.readFileSync(OBSERVATIONS_FILE, "utf8")).observations ??
      [])
    : [];
  if (!candidateFolder)
    checks.push(
      ...observations.filter((observation) => observation.lessonId === id),
    );
  const result = {
    lessonId: id,
    title: lesson.title,
    subject: lesson.subject,
    route,
    videoDurationSeconds: media.duration,
    checks,
    contactSheet: frames.contactSheet,
    sampledFrames: frames.samples,
    cacheKey: key,
    cache: "miss",
  };
  cache[cacheId] = { key, result, contactSheet: frames.contactSheet };
  fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
  fs.writeFileSync(CACHE_FILE, `${JSON.stringify(cache, null, 2)}\n`);
  return result;
}

function lessonIdsForUnit(id) {
  const parsed = spawnSync(
    "python3",
    ["scripts/curriculum/parse_yaml.py", id],
    { cwd: ROOT, encoding: "utf8" },
  );
  if (parsed.status !== 0)
    throw Error(parsed.stderr.trim() || `Could not load curriculum ${id}`);
  const unit = JSON.parse(parsed.stdout);
  return unit.lessons.map((entry) => {
    if (entry.id === "three-states-of-matter") return "states-of-matter";
    if (fs.existsSync(path.join(ROOT, "lessons", `${entry.id}-video.json`)))
      return entry.id;
    const match = quality.allLessonIds().find((lessonId) => {
      const candidate = JSON.parse(
        fs.readFileSync(
          path.join(ROOT, "lessons", `${lessonId}-video.json`),
          "utf8",
        ),
      );
      return candidate.title === entry.title;
    });
    return match ?? entry.id;
  });
}

function summarize(results, scope) {
  const checks = results.flatMap((lesson) => lesson.checks);
  const statuses = [
    "PASSED",
    "ERROR",
    "REVIEW",
    "INFO",
    "UNCHECKED",
    "NOT_APPLICABLE",
  ];
  const counts = Object.fromEntries(
    statuses.map((status) => [
      status,
      checks.filter((item) => item.status === status).length,
    ]),
  );
  const groups = new Map();
  for (const item of checks) {
    if (["INFO", "PASSED", "NOT_APPLICABLE"].includes(item.status)) continue;
    const list = groups.get(item.ruleId) ?? [];
    list.push({
      lessonId: item.lessonId,
      status: item.status,
      reason: item.reason,
    });
    groups.set(item.ruleId, list);
  }
  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    scope,
    summary: {
      lessonsInspected: results.length,
      ...counts,
      applicableChecks: checks.filter(
        (item) => item.status !== "NOT_APPLICABLE",
      ).length,
      verificationCoverage:
        counts.PASSED + counts.ERROR + counts.REVIEW
          ? Math.round(
              ((counts.PASSED + counts.ERROR + counts.REVIEW) /
                (counts.PASSED +
                  counts.ERROR +
                  counts.REVIEW +
                  counts.UNCHECKED)) *
                1000,
            ) / 10
          : 0,
      groupedFindings: [...groups.entries()].map(([rootCause, findings]) => ({
        rootCause,
        count: findings.length,
        findings,
      })),
      recommendedCorrections: {
        "equal-unit-size":
          "Draw quantities with one shared unit dimension per represented object class.",
        "missing-visual-geometry":
          "Add structured scene geometry with a source excerpt and expected quantities.",
        "browser-layout":
          "Install local Playwright Chromium and rerun the viewport audit.",
        "rendered-frame-layout":
          "Review contact sheets for collisions, clipping, residual text, equation legibility, and model geometry.",
        "asset-video-missing":
          "Restore the existing local MP4 and verify it with ffprobe.",
        "confirmed-frame-text-overlap":
          "Reposition the result equation and ratio-line labels in their shared Manim layout.",
        "source-repeated-problem-statement":
          "Keep the problem statement in one canonical field; the current player suppresses its duplicate presentation.",
        "source-redundant-problem-summary":
          "List only the known quantities in the summary instead of repeating the full problem.",
      },
    },
    lessons: results,
  };
}

function markdown(report) {
  const s = report.summary;
  const lines = [
    "# Automated Visual and Layout QA",
    "",
    `Scope: ${report.scope} · Generated ${report.generatedAt}`,
    "",
    `Current command scope: ${report.scopeSummary?.lessonsInspected ?? s.lessonsInspected} lesson(s) · ${report.scopeSummary?.ERROR ?? s.ERROR} ERROR · ${report.scopeSummary?.REVIEW ?? s.REVIEW} REVIEW · ${report.scopeSummary?.UNCHECKED ?? s.UNCHECKED} UNCHECKED. The counts below cover the consolidated current report.`,
    "",
    `Lessons ${s.lessonsInspected} · Passed ${s.PASSED} · Errors ${s.ERROR} · Review ${s.REVIEW} · Info ${s.INFO} · Unchecked ${s.UNCHECKED} · Not applicable ${s.NOT_APPLICABLE}`,
    `Applicable-check coverage: ${s.verificationCoverage}% (NOT_APPLICABLE excluded). PASSED, ERROR, and REVIEW are verified outcomes; UNCHECKED requires more evidence.`,
    "",
    "## Findings by shared root cause",
    "",
  ];
  for (const group of s.groupedFindings) {
    lines.push(`### ${group.rootCause} (${group.count})`, "");
    for (const item of group.findings)
      lines.push(`- **${item.status} · ${item.lessonId}** — ${item.reason}`);
    lines.push("");
  }
  lines.push("## Lesson checks", "");
  for (const lesson of report.lessons) {
    lines.push(
      `### ${lesson.title} (${lesson.lessonId})`,
      "",
      `Route: ${lesson.route ?? "no public learner route"} · Video: ${lesson.videoDurationSeconds ?? "unavailable"} seconds · Contact sheet: ${lesson.contactSheet ?? "not generated"} · Cache: ${lesson.cache}`,
      "",
    );
    for (const item of lesson.checks)
      lines.push(
        `- **${item.status} · ${item.ruleId}** — ${item.reason}${item.viewport ? ` (${item.viewport})` : ""}${item.contactSheet ? ` · [frames](${item.contactSheet})` : ""}`,
      );
    lines.push("");
  }
  return lines.join("\n");
}

async function run(scope, ids, options = {}) {
  const unique = [...new Set(ids)];
  const results = [];
  for (const id of unique) {
    try {
      results.push(await inspectLesson(id, options));
    } catch (error) {
      results.push({
        lessonId: id,
        title: id,
        subject: "unknown",
        route: null,
        checks: [finding(id, "ERROR", "visual-qa-runner", error.message)],
        contactSheet: null,
        sampledFrames: [],
        cache: "error",
      });
    }
  }
  let reportResults = results;
  if (!scope.startsWith("all") && fs.existsSync(REPORT_JSON)) {
    try {
      const prior = JSON.parse(fs.readFileSync(REPORT_JSON, "utf8"));
      const cache = fs.existsSync(CACHE_FILE)
        ? JSON.parse(fs.readFileSync(CACHE_FILE, "utf8"))
        : {};
      const replaced = new Set(results.map((lesson) => lesson.lessonId));
      const stillCurrent = (prior.lessons ?? []).filter(
        (lesson) =>
          !replaced.has(lesson.lessonId) &&
          lesson.cacheKey &&
          cache[lesson.lessonId]?.key === lesson.cacheKey,
      );
      reportResults = [...stillCurrent, ...results];
    } catch {
      reportResults = results;
    }
  }
  const report = summarize(reportResults, scope);
  report.scopeSummary = summarize(results, scope).summary;
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.writeFileSync(REPORT_JSON, `${JSON.stringify(report, null, 2)}\n`);
  fs.writeFileSync(REPORT_MD, `${markdown(report)}\n`);
  console.log(
    `Visual QA ${scope}: ${report.scopeSummary.lessonsInspected} scoped lesson(s) · ${report.scopeSummary.PASSED} passed · ${report.scopeSummary.ERROR} errors · ${report.scopeSummary.REVIEW} review · ${report.scopeSummary.UNCHECKED} unchecked; consolidated report has ${report.summary.lessonsInspected} current lesson(s)`,
  );
  console.log(`JSON ${path.relative(ROOT, REPORT_JSON)}`);
  console.log(`Markdown ${path.relative(ROOT, REPORT_MD)}`);
  for (const lesson of results) {
    const perLesson = Object.fromEntries(
      ["ERROR", "REVIEW", "UNCHECKED"].map((status) => [
        status,
        lesson.checks.filter((item) => item.status === status).length,
      ]),
    );
    console.log(
      `${lesson.lessonId}\tERROR ${perLesson.ERROR}\tREVIEW ${perLesson.REVIEW}\tUNCHECKED ${perLesson.UNCHECKED}\tframes ${lesson.sampledFrames?.length ?? 0}`,
    );
  }
  return report;
}

function cli(args = process.argv.slice(2)) {
  const [scope, id] = args;
  if (scope === "lesson" && id) return run(`lesson:${id}`, [id]);
  if (scope === "unit" && id) return run(`unit:${id}`, lessonIdsForUnit(id));
  if (scope === "all" && !id) return run("all", quality.allLessonIds());
  throw Error(
    "Usage: visual-quality.cjs lesson <lesson-id> | unit <unit-id> | all",
  );
}

module.exports = {
  validateGeometry: geometryAudit.validateGeometry,
  inspectLesson,
  lessonIdsForUnit,
  summarize,
  run,
  routeForLesson,
  sceneTimes,
  frameEvidence,
  mediaInspection,
  visibleLayoutScript,
  evaluateLayout,
  isMostlyBlackPpm,
};

if (require.main === module)
  cli()
    .then((report) => {
      if ((report.scopeSummary?.ERROR ?? report.summary.ERROR) > 0)
        process.exitCode = 1;
    })
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
