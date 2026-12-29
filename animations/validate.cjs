const fs = require("node:fs");
const { visualLessonSchema } = require("../lib/visualLessonSchema.ts");

function validate(id, published = false) {
  if (typeof id !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))
    throw Error("Expected a visual lesson ID");
  const lesson = visualLessonSchema.parse(
    JSON.parse(fs.readFileSync(`lessons/${id}-video.json`, "utf8")),
  );
  if (lesson.id !== id) throw Error("Filename and lesson ID must match");
  const source = fs.readFileSync(
    `animations/${lesson.animation.source}`,
    "utf8",
  );
  if (!source.includes(`class ${lesson.animation.scene}(VisualScene):`))
    throw Error("Missing Manim scene");
  if (id !== "equivalent-fractions") {
    const { summary } = auditLesson(lesson, source);
    console.error(
      `Content audit: ${summary.ERROR} error(s), ${summary.REVIEW} review item(s), ${summary.INFO} info item(s).`,
    );
  }
  if (published) {
    const video = fs.readFileSync(`public${lesson.video}`);
    if (
      video.toString("ascii", 4, 8) !== "ftyp" ||
      !video.includes("moov") ||
      !video.includes("mdat")
    )
      throw Error("Invalid video");
    const poster = fs.readFileSync(`public${lesson.poster}`);
    if (poster.readUInt16BE() !== 0xffd8) throw Error("Invalid poster");
    const vtt = fs.readFileSync(`public${lesson.captions}`, "utf8");
    const [header, ...cues] = vtt.trim().split(/\n\n+/);
    const lines = lesson.scenes.flatMap((scene) => scene.lines);
    if (header !== "WEBVTT" || cues.length !== lines.length)
      throw Error("Invalid captions");
    let previous = 0;
    for (const [index, cue] of cues.entries()) {
      const [timing, line, ...extra] = cue.split("\n");
      const times = timing.split(" --> ").map((value) => {
        if (!/^00:[0-5]\d:[0-5]\d\.\d{3}$/.test(value))
          throw Error("Invalid caption timestamp");
        return Number(value.slice(3, 5)) * 60 + Number(value.slice(6));
      });
      const [start, end] = times;
      if (
        times.length !== 2 ||
        start < previous ||
        start >= end ||
        end > lesson.durationSeconds ||
        extra.length ||
        line !== lines[index]
      )
        throw Error("Invalid caption content or timing");
      previous = end;
    }
  }
  return lesson;
}
function auditLesson(lesson, source) {
  const input = JSON.parse(
    fs.readFileSync(`curriculum/${lesson.id}.json`, "utf8"),
  );
  return require("./curriculum.cjs")(lesson, input, source);
}
module.exports = validate;
module.exports.auditLesson = auditLesson;
if (require.main === module)
  process.stdout.write(
    JSON.stringify(validate(process.argv[2], process.argv.includes("--check"))),
  );
