"""Render a validated lesson, check staged files, then publish locally."""
import hashlib
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

from check import check
from narrate import CACHE, HERE, narrate
from pacing_report import measure as measure_pacing, measure_narration


def digest(path):
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def build(lesson):
    candidate_root = os.environ.get("VISUAL_CANDIDATE_DIR")
    folder = (
        Path(candidate_root).expanduser().resolve() / (lesson["id"] + "-video")
        if candidate_root
        else CACHE / (lesson["id"] + "-video")
    )
    folder.mkdir(parents=True, exist_ok=True)
    manifest = folder / "lesson.json"
    manifest.write_text(json.dumps(lesson, sort_keys=True))
    pacing = json.loads((HERE / "pacing.json").read_text())
    speed_adjustments = []
    narration_pacing = None
    for attempt in range(4):
        narrate(lesson, folder)
        narration_pacing = measure_narration(
            folder / "voice.wav", folder / "timeline.json", lesson, pacing
        )
        measured = narration_pacing.get("effectiveNarrationWpm")
        rate = pacing["narrationWordsPerMinute"]
        if measured is None or rate["minimum"] <= measured <= rate["maximum"]:
            break
        if measured < rate["minimum"]:
            print(
                f"Measured narration is {measured:.1f} effective WPM, below the preferred range. "
                "Keeping authored Kokoro speed; do not accelerate to compensate for timeline timing."
            )
            break
        if attempt == 3:
            break
        old_speed = float(lesson["narration"]["speed"])
        new_speed = round(old_speed * (rate["minimum"] + rate["maximum"]) / 2 / measured, 3)
        if new_speed >= old_speed or new_speed < 0.45:
            break
        speed_adjustments.append({"from": old_speed, "to": new_speed, "measuredEffectiveWpm": measured})
        lesson["narration"]["speed"] = new_speed
        print(
            f"Measured {measured:.1f} effective WPM; slowing Kokoro speed {old_speed:.3f} → {new_speed:.3f}, then remeasuring."
        )
    if narration_pacing is None:
        raise ValueError("Narration pacing could not be measured")
    (folder / "pacing-preflight.json").write_text(
        json.dumps(narration_pacing, indent=2) + "\n"
    )
    if not narration_pacing["passed"]:
        raise ValueError(
            "Narration timeline preflight failed: "
            + "; ".join(str(item.get("reason", item)) for item in narration_pacing["errors"])
        )
    if narration_pacing["reviewRequired"]:
        print(
            "Narration pacing review: "
            f"{narration_pacing['narrationWordsPerMinute']:.1f} WPM, "
            f"{narration_pacing['silencePercent']:.1f}% silence"
        )
    if speed_adjustments:
        (folder / "speed-adjustments.json").write_text(
            json.dumps(speed_adjustments, indent=2) + "\n"
        )
    animation = lesson["animation"]
    source = HERE / animation["source"]
    inputs = [source, HERE / "visual_scene.py", HERE / "pacing.json", HERE / "fraction_visuals.py", HERE / "spoken_forms.py", HERE / "narrate.py", HERE / "pacing_report.py", Path(__file__), *sorted(HERE.glob("measures.py")), manifest,
              folder / "timeline.json", folder / "voice.wav"]
    fingerprint = [digest(path) for path in inputs]
    video = folder / "final.mp4"
    poster = folder / "poster.jpg"
    captions = folder / "captions.vtt"
    marker = folder / "render.json"
    if (marker.exists() and video.exists() and poster.exists()
            and json.loads(marker.read_text()) == fingerprint + [digest(video), digest(poster)]):
        print("Animation cache hit:", lesson["id"])
    else:
        media = folder / "media"
        subprocess.run(["manim", "-r", "1280,720", "--fps", "16", "--seed", "0",
                        "--media_dir", media, source, animation["scene"]], check=True,
                       env={**os.environ, "VISUAL_LESSON_DIR": str(folder), "PYTHONPATH": str(HERE)})
        silent = media / "videos" / source.stem / "720p16" / (animation["scene"] + ".mp4")
        ffmpeg = ["ffmpeg", "-v", "error", "-y"]
        subprocess.run([*ffmpeg, "-i", silent, "-i", folder / "voice.wav",
                        "-vf", "pad=1280:896:0:0:color=0x101B31", "-c:v", "libx264",
                        "-crf", "17", "-c:a", "aac", "-b:a", "96k", "-movflags",
                        "+faststart", "-shortest", video], check=True)
        subprocess.run([*ffmpeg, "-i", video, "-frames:v", "1", "-q:v", "2", poster], check=True)
    check(lesson, folder, video, captions)
    pacing_report = measure_pacing(
        video,
        folder / "timeline.json",
        json.loads((HERE / "pacing.json").read_text())["silenceThresholdDb"],
        json.loads((HERE / "pacing.json").read_text())["silenceMinimumSeconds"],
        pacing["errorUnexplainedSilenceSeconds"],
    )
    (folder / "pacing-report.json").write_text(
        json.dumps(pacing_report, indent=2) + "\n"
    )
    if not pacing_report["passed"]:
        raise ValueError(
            f"Pacing validation found {pacing_report['unexplainedPauseErrorCount']} unexplained pause(s) over four seconds"
        )
    print(
        "Pacing audit: "
        f"{pacing_report['videoDurationSeconds']:.2f}s video, "
        f"{pacing_report['speechDurationSeconds']:.2f}s speech, "
        f"{pacing_report['silenceDurationSeconds']:.2f}s silence "
        f"({pacing_report['silencePercent']:.1f}%), "
        f"longest {pacing_report['longestSilentIntervalSeconds']:.2f}s, "
        f"{len(pacing_report['excessiveUnexplainedPauses'])} unexplained pauses >2s, "
        f"{len(pacing_report['staticFramesDuringSilence'])} static/silence overlaps, "
        f"{len(pacing_report['unexplainedStaticSilence'])} unexplained static/silence intervals >2s"
    )
    marker.write_text(json.dumps(fingerprint + [digest(video), digest(poster)]))
    if candidate_root:
        print(f"Isolated candidate output: {folder}")
    else:
        for key, asset in [("video", video), ("poster", poster), ("captions", captions)]:
            target = HERE.parent / "public" / lesson[key].lstrip("/")
            target.parent.mkdir(exist_ok=True, parents=True)
            if not target.exists() or digest(target) != digest(asset):
                shutil.copyfile(asset, target)


if __name__ == "__main__":
    data = sys.stdin.read()
    if data:
        build(json.loads(data))
