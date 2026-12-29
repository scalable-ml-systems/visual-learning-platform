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


def digest(path):
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def build(lesson):
    folder = CACHE / (lesson["id"] + "-video")
    folder.mkdir(parents=True, exist_ok=True)
    manifest = folder / "lesson.json"
    manifest.write_text(json.dumps(lesson, sort_keys=True))
    narrate(lesson, folder)
    animation = lesson["animation"]
    source = HERE / animation["source"]
    inputs = [source, HERE / "visual_scene.py", HERE / "pacing.json", Path(__file__), *sorted(HERE.glob("measures.py")), manifest,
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
                        "+faststart", video], check=True)
        subprocess.run([*ffmpeg, "-i", video, "-frames:v", "1", "-q:v", "2", poster], check=True)
    check(lesson, folder, video, captions)
    marker.write_text(json.dumps(fingerprint + [digest(video), digest(poster)]))
    for key, asset in [("video", video), ("poster", poster), ("captions", captions)]:
        target = HERE.parent / "public" / lesson[key].lstrip("/")
        target.parent.mkdir(exist_ok=True, parents=True)
        if not target.exists() or digest(target) != digest(asset):
            shutil.copyfile(asset, target)


if __name__ == "__main__":
    data = sys.stdin.read()
    if data:
        build(json.loads(data))
