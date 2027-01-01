"""Check published media, measured narration, scene audio and caption timing."""
import json
import subprocess
import wave

import numpy as np

from narrate import RATE, stamp
from spoken_forms import normalize_for_speech


def check(script, folder, video, captions):
    timeline = json.loads((folder / "timeline.json").read_text())
    assert len(timeline) == len(script["scenes"])
    video_end = float(script["durationSeconds"])
    assert timeline[-1]["end"] <= video_end
    assert video_end - timeline[-1]["end"] < 1 / 16
    streams = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-show_streams", "-of", "json", video
    ]))["streams"]
    assert [stream["codec_name"] for stream in streams] == ["h264", "aac"]
    # H.264 mux duration is quantized to a complete 16 fps frame and can end
    # two frames after the last caption due to the container presentation end.
    assert all(abs(float(stream["duration"]) - video_end) <= 2 / 16 for stream in streams)
    pcm = np.frombuffer(subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", video, "-vn", "-ar", str(RATE),
        "-ac", "1", "-f", "f32le", "-"
    ]), dtype="<f4")
    peak = abs(pcm).max()
    assert 0 < peak < 1

    expected_cues = ["WEBVTT\n"]
    for index, (scene, original) in enumerate(zip(timeline, script["scenes"], strict=True), 1):
        assert len(scene["timing"]) == len(original["lines"])
        assert len(scene["pausesAfter"]) == len(original["lines"])
        assert scene["spokenLines"] == [normalize_for_speech(line) for line in original["lines"]]
        with wave.open(str(folder / f"scene-{index:02}.wav")) as part:
            scene_samples = part.readframes(part.getnframes())
        with wave.open(str(folder / "voice.wav")) as combined:
            combined.setpos(round(scene["start"] * RATE))
            assert scene_samples == combined.readframes(len(scene_samples) // 2)
        for (start, end), line in zip(scene["timing"], original["lines"], strict=True):
            assert scene["start"] <= start < end <= scene["end"]
            a, b = round(start * RATE), round(end * RATE)
            assert abs(pcm[a:b]).max() > .01
            expected_cues.append(f"{stamp(a)} --> {stamp(b)}\n{line}\n")
    assert "\n".join(expected_cues) == captions.read_text()

    # Check the measured gaps against configured pauses, including the final pause.
    cue_starts = [round(cue[0] * RATE) for scene in timeline for cue in scene["timing"]]
    cue_ends = [round(cue[1] * RATE) for scene in timeline for cue in scene["timing"]]
    pause_durations = [pause["durationSeconds"] for scene in timeline for pause in scene["pausesAfter"]]
    assert len(cue_starts) == len(cue_ends) == len(pause_durations)
    for cue_index, cue_end in enumerate(cue_ends):
        next_start = cue_starts[cue_index + 1] if cue_index + 1 < len(cue_starts) else round(video_end * RATE)
        actual = next_start - cue_end
        expected = round(pause_durations[cue_index] * RATE)
        assert abs(actual - expected) <= round(RATE / 16)
    print(f"{len(timeline)} scenes, {len(cue_starts)} captions, measured {video_end:.2f}s, peak {20*np.log10(peak):.1f} dBFS")
