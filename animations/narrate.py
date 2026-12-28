"""Generate cached scene WAVs and a sample-accurate timeline with local Kokoro."""
import hashlib
import json
import os
import wave
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
CACHE = HERE / ".cache"
RATE = 24000
MODEL = "kokoro-v1.0.onnx"
VOICES = "voices-v1.0.bin"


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
    folder.mkdir(exist_ok=True, parents=True)
    engine = None
    lengths = []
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
        lengths.extend(map(len, scene["clips"]))

    # Allocate the remaining time to processing gaps between spoken sentences.
    total = lesson["durationSeconds"] * RATE
    gap = (total - sum(lengths)) // len(lengths)
    if gap < RATE:
        raise ValueError("Increase durationSeconds to allow at least one second between lines")
    track = np.zeros(total, dtype=np.int16)
    peak = max(abs(c).max() for s in scenes for c in s["clips"])
    cues = ["WEBVTT\n"]
    cursor = 0
    for i, scene in enumerate(scenes, 1):
        start = cursor
        # Reserve a one-second lead and distribute remaining time within each scene.
        budget = scene.get("durationSeconds")
        if budget:
            gap = (budget * RATE - sum(map(len, scene["clips"]))) // len(scene["clips"])
            if gap < RATE:
                raise ValueError(f"Not enough processing time in scene {i}")
        cursor += RATE
        scene["timing"] = []
        for line, clip in zip(scene["lines"], scene.pop("clips"), strict=True):
            end = cursor + len(clip)
            track[cursor:end] = np.rint(clip * (24576 / peak))
            scene["timing"].append([cursor / RATE, end / RATE])
            cues.append(f"{stamp(cursor)} --> {stamp(end)}\n{line}\n")
            cursor = end + gap
        cursor -= RATE
        if budget:
            cursor = start + budget * RATE
        if i == len(scenes):
            cursor = total
        scene["start"] = start / RATE
        scene["end"] = cursor / RATE
        wav = folder / f"scene-{i:02}.wav"
        save(wav, track[start:cursor])
        with wave.open(str(wav)) as f:
            print(wav.name, f"{f.getnframes()/RATE:.3f}s", scene["timing"])
    save(folder / "voice.wav", track)
    (folder / "timeline.json").write_text(json.dumps(scenes, indent=2))
    (folder / "captions.vtt").write_text("\n".join(cues))
