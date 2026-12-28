"""Check the published MP4, scene audio and cues against the lesson script."""
import json
import subprocess
import wave

import numpy as np

from narrate import RATE, stamp

def check(script, folder, video, captions):
    timeline = json.loads((folder / "timeline.json").read_text())
    assert len(timeline) == len(script["scenes"])
    assert timeline[-1]["end"] == script["durationSeconds"]
    streams = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-show_streams", "-of", "json", video
    ]))["streams"]
    assert [s["codec_name"] for s in streams] == ["h264", "aac"]
    assert all(abs(float(s["duration"]) - timeline[-1]["end"]) <= 1/16 for s in streams)
    pcm = np.frombuffer(subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", video, "-vn", "-ar", str(RATE),
        "-ac", "1", "-f", "f32le", "-"
    ]), dtype="<f4")
    peak = abs(pcm).max()
    assert 0 < peak < 1
    cues = ["WEBVTT\n"]
    last = 0
    with wave.open(str(folder / "voice.wav")) as combined:
        for index, (scene, original) in enumerate(zip(timeline, script["scenes"]), 1):
            with wave.open(str(folder / f"scene-{index:02}.wav")) as part:
                count = part.getnframes()
                assert count == round((scene["end"] - scene["start"]) * RATE)
                assert part.readframes(count) == combined.readframes(count)
            for (start, end), line in zip(scene["timing"], original["lines"], strict=True):
                assert scene["start"] <= start < end <= scene["end"]
                a, b = round(start * RATE), round(end * RATE)
                assert a - last >= RATE
                assert abs(pcm[last + 2400:a - 2400]).max() < .001
                assert abs(pcm[a:b]).max() > .01
                cues.append(f"{stamp(a)} --> {stamp(b)}\n{line}\n")
                last = b
    assert "\n".join(cues) == captions.read_text()
    print(f"{len(timeline)} scenes, {len(cues)-1} captions, peak {20*np.log10(peak):.1f} dBFS")
