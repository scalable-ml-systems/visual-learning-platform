"""Generate cached scene speech and a narration-driven, frame-aligned timeline."""
import hashlib
import json
import math
import os
import wave
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
CACHE = HERE / ".cache"
RATE = 24000
MODEL = "kokoro-v1.0.onnx"
VOICES = "voices-v1.0.bin"
FRAME_RATE = 16
DEFAULT_PACING = {
    "sentence": 0.65,
    "concept": 1.25,
    "definition": 2.0,
    "question": 3.0,
    "sceneTransition": 1.5,
}


def save(path, samples):
    with wave.open(str(path), "wb") as out:
        out.setparams((1, 2, RATE, 0, "NONE", ""))
        out.writeframes(samples.astype("<i2").tobytes())


def stamp(sample):
    ms = round(sample * 1000 / RATE)
    return f"{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02}.{ms%1000:03}"


def narrate(lesson, folder):
    scenes = [dict(scene) for scene in lesson["scenes"]]
    voice = lesson["narration"]["voice"]
    speed = float(lesson["narration"]["speed"])
    pacing = json.loads((HERE / "pacing.json").read_text())
    pauses = {**DEFAULT_PACING, **pacing["pausesSeconds"]}
    frame_rate = int(pacing.get("frameRate", FRAME_RATE))
    if speed != float(lesson["narration"]["speed"]):
        raise ValueError("Narration speed must remain the authored Kokoro speed")
    folder.mkdir(exist_ok=True, parents=True)
    engine = None
    peak = 0
    for scene in scenes:
        key = json.dumps([MODEL, VOICES, voice, speed, scene["lines"]])
        pronunciation = scene.get("pronunciation", {})
        if pronunciation:
            key += json.dumps(pronunciation)
        path = folder / (hashlib.sha256(key.encode()).hexdigest() + ".npz")
        if not path.exists():
            os.environ["ONNX_PROVIDER"] = "CPUExecutionProvider"
            from kokoro_onnx import Kokoro
            if engine is None:
                engine = Kokoro(str(CACHE / MODEL), str(CACHE / VOICES))
            clips = []
            for line in scene["lines"]:
                phones = engine.tokenizer.phonemize(line, lang="en-us")
                for original, replacement in pronunciation.items():
                    phones = phones.replace(original, replacement)
                print(line, phones)
                audio, rate = engine.create(phones, is_phonemes=True, voice=voice, speed=speed,
                                            lang="en-us", trim=False)
                if rate != RATE or not np.isfinite(audio).all() or not audio.any():
                    raise ValueError(line)
                clips.append(audio)
            np.savez(path, *clips)
        else:
            print("Narration cache hit:", scene["title"])
        with np.load(path) as data:
            scene["clips"] = list(data.values())
        peak = max(peak, *(float(np.max(np.abs(clip))) for clip in scene["clips"]))

    track_parts = []
    cursor = 0
    cues = ["WEBVTT\n"]
    timeline = []
    speech_samples = 0
    for scene_index, scene in enumerate(scenes):
        scene_start = cursor
        pause_types = scene.get("pauseTypes", ["sentence"] * len(scene["lines"]))
        if len(pause_types) != len(scene["lines"]):
            raise ValueError(f"Scene {scene_index + 1} pauseTypes must match narration lines")
        timings = []
        pauses_after = []
        clips = scene.pop("clips")
        for line_index, (line, clip, pause_type) in enumerate(
            zip(scene["lines"], clips, pause_types, strict=True)
        ):
            if pause_type not in pauses:
                raise ValueError(f"Unknown pause type: {pause_type}")
            clip = np.rint(clip * (24576 / peak)).astype(np.int16)
            start = cursor
            track_parts.append(clip)
            cursor += len(clip)
            speech_samples += len(clip)
            timings.append([start / RATE, cursor / RATE])
            cues.append(f"{stamp(start)} --> {stamp(cursor)}\n{line}\n")
            is_last_line = line_index == len(scene["lines"]) - 1
            is_last_scene = scene_index == len(scenes) - 1
            kind = "sceneTransition" if is_last_line and not is_last_scene else pause_type
            pause_count = round(pauses[kind] * RATE)
            pauses_after.append({"type": kind, "durationSeconds": pause_count / RATE})
            track_parts.append(np.zeros(pause_count, dtype=np.int16))
            cursor += pause_count
        scene_end = cursor
        timeline.append({
            **{key: value for key, value in scene.items() if key != "durationSeconds"},
            "timing": timings,
            "pausesAfter": pauses_after,
            "start": scene_start / RATE,
            "end": scene_end / RATE,
        })

    samples = np.concatenate(track_parts) if track_parts else np.zeros(0, dtype=np.int16)
    frame_samples = RATE // frame_rate
    padded_samples = math.ceil(len(samples) / frame_samples) * frame_samples
    if padded_samples > len(samples):
        samples = np.pad(samples, (0, padded_samples - len(samples)))
    duration = padded_samples / RATE
    lesson["durationSeconds"] = duration
    (folder / "lesson.json").write_text(json.dumps(lesson, indent=2) + "\n")
    save(folder / "voice.wav", samples)
    (folder / "timeline.json").write_text(json.dumps(timeline, indent=2) + "\n")
    (folder / "captions.vtt").write_text("\n".join(cues))
    for index, scene in enumerate(timeline, 1):
        start = round(scene["start"] * RATE)
        end = round(scene["end"] * RATE)
        save(folder / f"scene-{index:02}.wav", samples[start:end])
    pause_samples = len(samples) - speech_samples
    print(f"Pacing: {speech_samples / RATE:.2f}s speech + {pause_samples / RATE:.2f}s pauses = {duration:.2f}s")
