# Offline narrated visual lessons

Next.js serves the MP4, poster and WebVTT in `public/videos`. Playback needs
no Python installation, inference service or Internet connection. The existing
native controls start paused. Turn on English captions from the player menu.

## First render on Ubuntu under WSL2

Run from the repository root with Node 22.18+ (tested with Node 26), npm dependencies, micromamba, curl and DejaVu Sans installed.
The tested renderer uses Python 3.12, Manim Community 0.22.1 and FFmpeg 9.1.
Conda-forge supplies Cairo and Pango. No TeX or GPU is required.
Keep the separate inference environment and weights in the ignored cache.

```bash
cache="$PWD/animations/.cache"
mkdir -p "$cache"
micromamba create -y -p "$cache/render" -c conda-forge python=3.12 manim=0.22.1 ffmpeg=9.1
export PATH="$cache/render/bin:$PATH"
python -m venv "$cache/tts"
"$cache/tts/bin/pip" install -r animations/requirements.txt
base=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
for file in kokoro-v1.0.onnx voices-v1.0.bin; do
  curl -fLS "$base/$file" -o "$cache/$file"
done
(cd "$cache" && sha256sum -c ../weights.sha256)
npm run visual:build -- equivalent-fractions
```

## Produce a lesson

After setup the final command above is the complete offline build. Substitute
the lesson ID for another lesson. The build reads `lessons/<id>-video.json`
and validates it with `lib/visualLessonSchema.ts` before any inference.
Use the existing file as a format example.

1. Set subject to Math or Science. Set the grade, curriculum standard and one
   objective. Give the concept a term, a definition and a short explanation.
   Important information and optional word problem context are arrays of
   text fragments. Use `{"strong":"equal parts"}` for emphasis. Include key
   vocabulary. Optional review questions appear in Learn when paused.
2. Treat 3–5 minutes as a guideline, not a target. Never stretch a lesson to
   reach a fixed duration. Keep Kokoro's authored voice. Verify speech-rate
   measurements before changing speed: effective narration WPM uses narration
   cue windows, while articulation WPM uses FFmpeg-detected active audio and
   can be inflated by excluding quiet speech and phrase gaps. The
   narration pipeline trims only clip-edge quiet padding, preserves a 30 ms
   speech margin, and retains pauses inside speech. `animations/pacing.json`
   sets sentence 0.4 s, concept 0.6 s, definition 1 s, question 1 s,
   transition 0.5 s, and final-summary 1 s pauses. Set one `pauseTypes` value
   per narration line where needed. The final line uses the final-summary
   pause. Do not add separate Manim waits; `VisualScene.until` follows the
   measured narration timeline. Learners control pause, replay and speed with
   the existing player controls.
   Equivalent Fractions retains its learner-requested 90-second cut. Write one
   short spoken sentence per entry in each scene's lines. Set narration.voice
   and narration.speed in JSON. The default example
   uses af_heart at 1.0. Optional pronunciation entries replace phoneme
   sequences for that scene only. Verify speech and caption text separately.
3. Put a deterministic `class Name(VisualScene):` in the Python file named
   by animation.source under animations. Set animation.scene to Name.
   Import VisualScene from visual_scene. In construct, read self.lesson and
   self.timeline. Use self.cue(2, 1, 0.5) for the midpoint of the first
   sentence of scene two. Schedule actions with self.at(seconds, *actions)
   and end with self.until(self.lesson["durationSeconds"]). Align word
   positions by listening after changes. Never introduce random math data.
4. Use /videos/<id>.mp4, .jpg and .vtt as the public references. The renderer
   uses 1280×720 at 16 fps and adds a lower caption margin. It checks the
   staged audio, captions, codecs and duration before publishing. FFmpeg
   `silencedetect`, FFmpeg `freezedetect`, and ffprobe write
   `animations/.cache/<id>-video/pacing-report.json`. Unexplained silence
   over 2 seconds or static frames spanning over 2 seconds of silence blocks
   the render. The report includes speech and silence duration, silence
   percentage, timestamps, static overlap, intentional pause reasons and
   trailing silence. Import
   the JSON in the lesson's App Router page, parse with visualLessonSchema
   and pass the result to VisualLessonPlayer. No runtime inference is needed.

## Caching and checks

The ignored animations/.cache/<id>-video directory holds scene audio, a
combined WAV, sentence times, Manim partial movies and staged media.
Speech is cached by model filenames, voice, speed, pronunciation and text.
Keep the pinned weights. If replacing them under the same filenames, invalidate
the NPZ files. Manim reuses partial animations. A fingerprint of content,
scene code, timing and audio skips rendering and encoding on unchanged builds.

```bash
node animations/validate.cjs equivalent-fractions --check
bash animations/test-build.sh equivalent-fractions
```

The first checks published file headers and caption timing and text. The
second repeats generation, compares output hashes with the published files
and verifies narration and animation cache hits. Run it after building the
intended version. Reproducibility checks assume the same fonts and toolchain.

Run npm run dev and open /math/visual/equivalent-fractions. Check native
playback, volume, mute, speed, seeking, replay and captions. Pause and open
Talk it through. Check cuts at 0:13 and 0:28, the split at 0:44, equivalence
at 1:00 and the definitions at 1:09 and 1:14. Check narrow screens too.

## Curriculum to draft (M4.4)

The complete production command for the new lesson is

```bash
npm run visual:build -- adding-fractions
```

This runs the M4.3 renderer above and registers the result in the generated
`lessons/visual-catalog.json`. The initial status is draft. The earlier pizza
lesson keeps its direct URL and independent build. The original interactive
water problem remains at /math/adding-fractions.

### Author with Codex

1. Create `curriculum/<id>.json`. Use the water input as the example and
   curriculumSchema in lib/visualLessonSchema.ts as the contract. A person
   supplies the approved excerpts, their source labels and IDs, vocabulary,
   units (an empty array for unitless work), grade, subject, standard,
   topic and objective. Include a word problem when applicable. For this
   production test the existing adding-fractions.json is the source of
   the measurements, solution and definitions. The standard is a proposed
   prerequisite mapping to check during review.
2. In an interactive Codex session ask
   `$lesson-player Run npm run visual:brief -- adding-fractions and author the draft from that brief. Leave it unapproved.`
   Substitute the new ID. The brief generator reads local curriculum data
   and calculates starting values. Codex writes the JSON and Python in the
   session. No model endpoint, autonomous author, database or paid service
   runs during production.
3. Each scene contains a title, lines and a storyboard. Each storyboard
   entry pairs one line with an action, visual description and reference ID.
   Implement beat_<action>(self) in the named VisualScene class and call
   self.play_storyboard with a heading factory. The actual speech durations
   determine scene and action times. Reuse measures.py for vessels and
   measurements or create custom Manim components. Include new shared code
   dependencies in the render fingerprint in build.py. Provide three
   reviewQuestions and three aligned expectedAnswers.
4. Run the production command. The validator blocks structural mismatches,
   wrong curriculum metadata, definitions or unit lists, missing citations
   and actions, and incorrect structured fraction addition. It compares
   each line with the supplied excerpt and flags paraphrases, long lines
   and other unsupported prose. Exact text does not prove truth. Review
   scientific conditions, units in prose, calculated explanations, standards,
   visual meaning and all flagged items manually. Add new deterministic
   calculation rules in curriculum.cjs with regression tests when needed.
5. Start Next.js and visit /review/visual/adding-fractions. Check all eight
   scenes, timed narration, sources, reading load and the answer key. Play
   with and without captions. Verify that the waterline stays fixed at
   1:40, the equivalence stands alone at 2:04 and the total is 3/4 L at
   2:34. Run `bash animations/test-build.sh adding-fractions` to compare
   hashes and cache reuse. Run npm run lint, npx tsc --noEmit,
   npm run build -- --webpack and npm test.

### Human approval

After resolving or accepting every review note, the human reviewer records
an entry in curriculum/approvals.json. Replace the example placeholders
with their name and the exact revision shown at the bottom of the preview.

```json
{
  "adding-fractions": {
    "reviewer": "<human reviewer>",
    "revision": "<64-character review revision>",
    "confirmed": true
  }
}
```

Repeat the production command to register approval. Only approved revisions
appear at /visual and /visual/<id>. A changed lesson, reference report, source,
timing or media digest returns the build to draft. To withdraw approval,
remove the record and rebuild. Never manually edit the generated catalog.
Review pages and files under public/videos are accessible by URL on the
local server. The catalog filter is a publication workflow, not access
control. Keep unpublished content on the review machine.
