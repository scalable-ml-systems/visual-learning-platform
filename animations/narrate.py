"""Run from the project root on WSL with Windows System.Speech."""
import base64
import io
import json
import subprocess
import wave
from pathlib import Path

beats = json.loads(Path("lessons/equivalent-fractions-video.json").read_text())["beats"]
script = """
Add-Type -AssemblyName System.Speech
$voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
$voice.SelectVoice("Microsoft Zira Desktop")
$lines = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String("DATA")) | ConvertFrom-Json
foreach ($line in $lines) {
    $stream = New-Object IO.MemoryStream
    $voice.SetOutputToWaveStream($stream)
    $voice.Speak($line)
    $voice.SetOutputToNull()
    [Convert]::ToBase64String($stream.ToArray())
}
"""
data = base64.b64encode(json.dumps([line for _, line in beats]).encode()).decode()
result = subprocess.check_output(["powershell.exe", "-NoProfile", "-Command", script.replace("DATA", data)])
tracks = result.splitlines()
assert len(tracks) == len(beats)
with wave.open("/tmp/pizza-voice.wav", "wb") as out:
    for i, track in enumerate(tracks):
        with wave.open(io.BytesIO(base64.b64decode(track))) as clip:
            if not i:
                out.setparams(clip.getparams())
            rate = clip.getframerate()
            assert clip.getnframes() <= 8 * rate, i
            silence = bytes(clip.getsampwidth() * clip.getnchannels())
            out.writeframes(silence * rate + clip.readframes(clip.getnframes())
                            + silence * (8 * rate - clip.getnframes()))

def stamp(seconds):
    return f"00:{seconds//60:02}:{seconds%60:02}.000"

cues = ["WEBVTT\n"]
for i, (_, line) in enumerate(beats):
    cues.append(f"{stamp(i*9+1)} --> {stamp(i*9+9)}\n{line}\n")
Path("public/videos/equivalent-fractions.vtt").write_text("\n".join(cues))
