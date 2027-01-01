"""Measure silence and frozen-frame overlap in rendered lesson media."""
import json
import math
import os
import re
import shutil
import struct
import subprocess
import wave
from pathlib import Path

from spoken_forms import normalize_for_speech

HERE = Path(__file__).resolve().parent
TOOLS = HERE / ".cache" / "render" / "bin"
PAUSE_REASONS = {
    "sentence": "brief sentence processing pause",
    "concept": "brief concept processing pause",
    "definition": "brief definition processing pause",
    "question": "brief question processing pause",
    "sceneTransition": "scene transition",
    "finalSummary": "final summary processing pause",
}


def executable(name):
    override = os.environ.get("VISUAL_FFMPEG" if name == "ffmpeg" else "VISUAL_FFPROBE")
    candidates = [Path(override)] if override else []
    candidates.append(TOOLS / name)
    for candidate in candidates:
        if candidate.is_file() and os.access(candidate, os.X_OK):
            return str(candidate)
    found = shutil.which(name)
    if found:
        return found
    raise FileNotFoundError(f"Could not find local {name}; install FFmpeg or set VISUAL_{name.upper()}")


def run_filter(video, filter_name, filter_value, kind):
    if kind == "audio":
        args = [
            executable("ffmpeg"), "-hide_banner", "-i", str(video), "-vn", "-af",
            f"{filter_name}={filter_value}", "-f", "null", "-",
        ]
    else:
        args = [
            executable("ffmpeg"), "-hide_banner", "-i", str(video), "-vf",
            f"{filter_name}={filter_value}", "-an", "-f", "null", "-",
        ]
    result = subprocess.run(args, capture_output=True, text=True, check=False)
    if result.returncode:
        raise RuntimeError(result.stderr.strip() or "FFmpeg analysis failed")
    return result.stderr


def media_duration(video):
    result = subprocess.run(
        [
            executable("ffprobe"), "-v", "error", "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1", str(video),
        ],
        capture_output=True, text=True, check=True,
    )
    return float(result.stdout.strip())


def probe_media(video):
    result = subprocess.run(
        [executable("ffprobe"), "-v", "error", "-show_streams", "-show_format", "-of", "json", str(video)],
        capture_output=True, text=True, check=True,
    )
    return json.loads(result.stdout)


def audio_levels(log):
    mean = re.findall(r"mean_volume:\s*(-?[\d.]+)\s*dB", log)
    peak = re.findall(r"max_volume:\s*(-?[\d.]+)\s*dB", log)
    clipped = re.findall(r"n_samples:\s*(\d+)", log)
    return {
        "meanVolumeDb": float(mean[-1]) if mean else None,
        "peakVolumeDb": float(peak[-1]) if peak else None,
        "sampleCount": int(clipped[-1]) if clipped else None,
    }


def volume_log(video):
    result = subprocess.run(
        [executable("ffmpeg"), "-hide_banner", "-i", str(video), "-vn", "-af", "volumedetect", "-f", "null", "-"],
        capture_output=True, text=True, check=False,
    )
    if result.returncode:
        raise RuntimeError(result.stderr.strip() or "FFmpeg loudness analysis failed")
    return result.stderr


def wav_metrics(wav_path, timeline):
    if not wav_path:
        return {"available": False, "durationSeconds": None, "sceneRmsDb": []}
    wav_path = Path(wav_path)
    if not wav_path.is_file() or wav_path.stat().st_size == 0:
        return {"available": False, "durationSeconds": None, "sceneRmsDb": [], "error": "Narration WAV is missing or empty."}
    with wave.open(str(wav_path), "rb") as audio:
        rate = audio.getframerate()
        width = audio.getsampwidth()
        total_frames = audio.getnframes()
        duration = total_frames / rate
        scene_levels = []
        if width == 2:
            for scene_index, scene in enumerate(timeline):
                square_sum = 0
                sample_count = 0
                for start, end in scene.get("timing", []):
                    first = max(0, round(float(start) * rate))
                    last = min(total_frames, round(float(end) * rate))
                    audio.setpos(first)
                    raw = audio.readframes(max(0, last - first))
                    for (value,) in struct.iter_unpack("<h", raw):
                        square_sum += value * value
                        sample_count += 1
                if sample_count:
                    rms = math.sqrt(square_sum / sample_count) / 32768
                    scene_levels.append({
                        "scene": scene_index + 1,
                        "rmsDb": round(20 * math.log10(rms), 2) if rms else None,
                    })
    if width != 2:
        return {"available": True, "durationSeconds": round(duration, 3), "sceneRmsDb": [], "error": f"Unsupported narration PCM sample width: {width}."}
    numeric = [row["rmsDb"] for row in scene_levels if row["rmsDb"] is not None]
    return {
        "available": True,
        "durationSeconds": round(duration, 3),
        "sceneRmsDb": scene_levels,
        "sceneRmsRangeDb": round(max(numeric) - min(numeric), 2) if numeric else None,
    }


def parse_intervals(log, start_name, end_name, duration):
    starts = [
        float(value)
        for value in re.findall(rf"{start_name}:\s*([\d.]+)", log)
    ]
    ends = [
        float(value)
        for value in re.findall(rf"{end_name}:\s*([\d.]+)", log)
    ]
    intervals = []
    end_index = 0
    for start in starts:
        while end_index < len(ends) and ends[end_index] < start:
            end_index += 1
        if end_index < len(ends):
            end = ends[end_index]
            end_index += 1
        else:
            end = duration
        if end > start:
            intervals.append({"start": start, "end": min(end, duration)})
    return intervals


def pause_intervals(timeline, duration):
    cues = []
    for scene_index, scene in enumerate(timeline):
        for cue_index, (start, end) in enumerate(scene.get("timing", [])):
            pauses_after = scene.get("pausesAfter", [])
            if cue_index < len(pauses_after):
                pause = pauses_after[cue_index]
                pause_type = pause.get("type", "unclassified")
                pause_reason = pause.get("reason") or PAUSE_REASONS.get(pause_type)
                pause_end = float(end) + float(pause["durationSeconds"])
            else:
                next_cue = None
                for later_scene in timeline[scene_index:]:
                    for later_index, later in enumerate(later_scene.get("timing", [])):
                        if later_scene is scene and later_index <= cue_index:
                            continue
                        next_cue = float(later[0])
                        break
                    if next_cue is not None:
                        break
                pause_type = "legacy-unclassified"
                pause_reason = None
                pause_end = next_cue if next_cue is not None else duration
            cues.append({
                "start": float(end),
                "end": min(pause_end, duration),
                "type": pause_type,
                "reason": pause_reason,
                "scene": scene_index + 1,
                "line": cue_index + 1,
            })
    if cues:
        cues[-1]["end"] = min(cues[-1]["end"], duration)
    return cues


def overlap(a, b):
    return max(0.0, min(a["end"], b["end"]) - max(a["start"], b["start"]))


def classify_silence(duration, reason, policy):
    if reason:
        return "INFO"
    if duration > float(policy.get("errorUnexplainedSilenceSeconds", 4)):
        return "ERROR"
    if duration > float(policy.get("reviewUnexplainedSilenceSeconds", 2)):
        return "REVIEW"
    return "PASSED"


def fixed_duration_allocation(lesson, timeline, frame_rate=16):
    declared_durations = [float(scene.get("durationSeconds", 0)) for scene in (lesson or {}).get("scenes", [])]
    declared_total = sum(declared_durations)
    return bool(
        lesson and declared_durations and all(value > 0 for value in declared_durations)
        and abs(declared_total - float(lesson.get("durationSeconds", declared_total))) <= 1 / float(frame_rate)
        and not any(scene.get("pausesAfter") for scene in timeline)
    )


def measure_narration(wav_path, timeline_path, lesson, policy=None):
    """Pre-render QA for measured Kokoro audio and the generated scene timeline."""
    policy = policy or json.loads((HERE / "pacing.json").read_text())
    wav_path = Path(wav_path)
    if not wav_path.is_file() or wav_path.stat().st_size < 44:
        return {"passed": False, "errors": ["Narration WAV is missing or empty."], "checks": []}
    duration = media_duration(wav_path)
    timeline = json.loads(Path(timeline_path).read_text())
    audio_log = run_filter(wav_path, "silencedetect", f"noise={policy['silenceThresholdDb']}dB:d={policy['silenceMinimumSeconds']}", "audio")
    intervals = parse_intervals(audio_log, "silence_start", "silence_end", duration)
    audio_log += "\n" + volume_log(wav_path)
    levels = audio_levels(audio_log)
    pauses = pause_intervals(timeline, duration)
    rows = []
    for interval in intervals:
        match = max(pauses, key=lambda item: overlap(interval, item), default=None)
        tolerance = float(policy.get("intentionalTimingToleranceSeconds", 0.25))
        reason = match["reason"] if match and match["reason"] and interval["start"] >= match["start"] - tolerance and interval["end"] <= match["end"] + tolerance else None
        rows.append({"startSeconds": round(interval["start"], 3), "endSeconds": round(interval["end"], 3), "durationSeconds": round(interval["end"] - interval["start"], 3), "reason": reason, "status": classify_silence(interval["end"] - interval["start"], reason, policy)})
    total_silence = sum(row["durationSeconds"] for row in rows)
    active = max(0, duration - total_silence)
    line_text = [
        normalize_for_speech(line)
        for scene in lesson.get("scenes", [])
        for line in scene.get("lines", [])
    ]
    words = sum(len(re.findall(r"[\w]+(?:['’-][\w]+)*", line, flags=re.UNICODE)) for line in line_text)
    utterance_duration = sum(
        max(0.0, float(end) - float(start))
        for scene in timeline for start, end in scene.get("timing", [])
    )
    effective_wpm = words * 60 / utterance_duration if utterance_duration else None
    articulation_wpm = words * 60 / active if active else None
    last_scene_end = float(timeline[-1]["end"]) if timeline else 0
    errors = [row for row in rows if row["status"] == "ERROR"]
    errors.extend([{"reason": f"Generated narration timeline ends at {last_scene_end:.3f}s but WAV lasts {duration:.3f}s."}] if abs(last_scene_end - duration) > 1 / float(policy.get("frameRate", 16)) else [])
    rate_policy = policy["narrationWordsPerMinute"]
    if effective_wpm is not None and (effective_wpm < rate_policy["severeMinimum"] or effective_wpm > rate_policy["severeMaximum"]):
        errors.append({"reason": f"Effective narration rate {effective_wpm:.1f} WPM is outside severe bounds."})
    wav = wav_metrics(wav_path, timeline)
    return {
        "passed": not errors,
        "errors": errors,
        "reviewRequired": any(row["status"] == "REVIEW" for row in rows) or (effective_wpm is not None and not rate_policy["minimum"] <= effective_wpm <= rate_policy["maximum"]),
        "videoDurationSeconds": round(duration, 3),
        "activeNarrationDurationSeconds": round(active, 3),
        "utteranceDurationSeconds": round(utterance_duration, 3),
        "silenceDurationSeconds": round(total_silence, 3),
        "silencePercent": round(total_silence * 100 / duration, 2) if duration else 0,
        "effectiveNarrationWpm": round(effective_wpm, 2) if effective_wpm is not None else None,
        "articulationRateWpm": round(articulation_wpm, 2) if articulation_wpm is not None else None,
        "fullTrackWpm": round(words * 60 / duration, 2) if duration else None,
        "narrationWordsPerMinute": round(effective_wpm, 2) if effective_wpm is not None else None,
        "wordCount": words,
        "silentIntervals": rows,
        "audioLevels": levels,
        "narrationWav": wav,
        "timelineDurationSeconds": round(last_scene_end, 3),
    }


def measure(
    video,
    timeline_path=None,
    threshold_db=-40,
    min_silence=0.1,
    max_silence=4,
    wav_path=None,
    word_count=None,
    lesson=None,
    policy=None,
):
    video = Path(video)
    policy = policy or json.loads((HERE / "pacing.json").read_text())
    duration = media_duration(video)
    probe = probe_media(video)
    audio_stream = next((stream for stream in probe.get("streams", []) if stream.get("codec_type") == "audio"), None)
    audio_log = run_filter(
        video,
        "silencedetect",
        f"noise={threshold_db}dB:d={min_silence}",
        "audio",
    )
    silence = parse_intervals(audio_log, "silence_start", "silence_end", duration)
    audio_log += "\n" + volume_log(video)
    freeze_log = run_filter(video, "freezedetect", "n=-60dB:d=0.5", "video")
    frozen = parse_intervals(
        freeze_log,
        r"lavfi\.freezedetect\.freeze_start",
        r"lavfi\.freezedetect\.freeze_end",
        duration,
    )
    timeline = json.loads(Path(timeline_path).read_text()) if timeline_path else []
    pauses = pause_intervals(timeline, duration)
    silence_rows = []
    for interval in silence:
        length = interval["end"] - interval["start"]
        matches = sorted(pauses, key=lambda item: overlap(interval, item), reverse=True)
        intentional = (
            matches[0]
            if matches
            and matches[0]["reason"]
            and interval["start"] >= matches[0]["start"] - 0.1
            and interval["end"] <= matches[0]["end"] + float(policy.get("intentionalTimingToleranceSeconds", 0.25))
            and length <= max(float(matches[0]["end"]) - float(matches[0]["start"]) + float(policy.get("intentionalTimingToleranceSeconds", 0.25)), 0.0)
            else None
        )
        still = [
            {
                "start": max(interval["start"], frame["start"]),
                "end": min(interval["end"], frame["end"]),
                "durationSeconds": overlap(interval, frame),
            }
            for frame in frozen
            if overlap(interval, frame) >= float(policy.get("minimumStaticOverlapSeconds", 0.5))
        ]
        reason = intentional["reason"] if intentional else None
        status = classify_silence(length, reason, policy)
        silence_rows.append({
            "startSeconds": round(interval["start"], 3),
            "endSeconds": round(interval["end"], 3),
            "durationSeconds": round(length, 3),
            "reason": reason,
            "status": status,
            "pauseType": intentional["type"] if intentional else None,
            "staticOverlap": still,
        })
    total_silence = sum(row["durationSeconds"] for row in silence_rows)
    excessive = [
        row for row in silence_rows
        if row["durationSeconds"] > float(policy.get("reviewUnexplainedSilenceSeconds", 2)) and not row["reason"]
    ]
    errors = [row for row in silence_rows if row["status"] == "ERROR"]
    reviews = [row for row in silence_rows if row["status"] == "REVIEW"]
    static_silence = [
        {"silence": row, "staticIntervals": row["staticOverlap"]}
        for row in silence_rows if row["staticOverlap"]
    ]
    unexplained_static_silence = [
        entry for entry in static_silence
        if any(
            interval["durationSeconds"] > max_silence
            for interval in entry["staticIntervals"]
        )
        and not entry["silence"]["reason"]
    ]
    opening = silence_rows[0] if silence_rows and silence_rows[0]["startSeconds"] <= 0.05 else None
    trailing = silence_rows[-1] if silence_rows and silence_rows[-1]["endSeconds"] >= duration - 0.05 else None
    levels = audio_levels(audio_log)
    wav = wav_metrics(wav_path, timeline)
    timeline_speech = sum(float(end) - float(start) for scene in timeline for start, end in scene.get("timing", []))
    active_audio = max(0.0, duration - total_silence)
    effective_rate = float(word_count) * 60 / timeline_speech if word_count is not None and timeline_speech > 0 else None
    articulation_rate = float(word_count) * 60 / active_audio if word_count is not None and active_audio > 0 else None
    candidate_excess = sum(max(0.0, row["durationSeconds"] - float(policy.get("reviewUnexplainedSilenceSeconds", 2))) for row in excessive)
    declared_durations = [float(scene.get("durationSeconds", 0)) for scene in (lesson or {}).get("scenes", [])]
    declared_total = sum(declared_durations)
    legacy_fixed = fixed_duration_allocation(lesson, timeline, float(policy.get("frameRate", 16)))
    opening_seconds = opening["durationSeconds"] if opening else 0
    closing_seconds = trailing["durationSeconds"] if trailing else 0
    start_limit = float(policy.get("maxOpeningSilenceSeconds", 1))
    end_limit = float(policy.get("maxClosingSilenceSeconds", 1.5))
    opening_status = "ERROR" if opening_seconds > float(policy.get("errorUnexplainedSilenceSeconds", 4)) else "REVIEW" if opening_seconds > start_limit else "PASSED"
    closing_status = "ERROR" if closing_seconds > float(policy.get("errorUnexplainedSilenceSeconds", 4)) else "REVIEW" if closing_seconds > end_limit else "PASSED"
    return {
        "videoDurationSeconds": round(duration, 3),
        "audioStreamDurationSeconds": round(float(audio_stream["duration"]), 3) if audio_stream and audio_stream.get("duration") else None,
        "speechDurationSeconds": round(active_audio, 3),
        "activeNarrationDurationSeconds": round(active_audio, 3),
        "utteranceDurationSeconds": round(timeline_speech, 3),
        "timelineSpeechDurationSeconds": round(timeline_speech, 3),
        "effectiveNarrationWpm": round(effective_rate, 2) if effective_rate is not None else None,
        "articulationRateWpm": round(articulation_rate, 2) if articulation_rate is not None else None,
        "fullTrackWpm": round(float(word_count) * 60 / duration, 2) if word_count is not None and duration > 0 else None,
        "narrationWordsPerMinute": round(effective_rate, 2) if effective_rate is not None else None,
        "wordCount": word_count,
        "speechRateIsEstimated": True,
        "silenceDurationSeconds": round(total_silence, 3),
        "silencePercent": round(total_silence * 100 / duration, 2) if duration else 0,
        "longestSilentIntervalSeconds": round(
            max((row["durationSeconds"] for row in silence_rows), default=0), 3
        ),
        "silentIntervals": silence_rows,
        "excessiveUnexplainedPauses": excessive,
        "unexplainedPauseReviewCount": len(reviews),
        "unexplainedPauseErrorCount": len(errors),
        "averagePauseSeconds": round(sum(row["durationSeconds"] for row in silence_rows) / len(silence_rows), 3) if silence_rows else 0,
        "maximumPauseSeconds": round(max((row["durationSeconds"] for row in silence_rows), default=0), 3),
        "openingSilenceSeconds": round(opening_seconds, 3),
        "openingSilenceStatus": opening_status,
        "closingSilenceSeconds": round(closing_seconds, 3),
        "closingSilenceStatus": closing_status,
        "audioLevels": levels,
        "narrationWav": wav,
        "legacyFixedSceneDurationsDetected": legacy_fixed,
        "declaredSceneDurationSeconds": round(declared_total, 3) if declared_durations else None,
        "estimatedRemovableDeadTimeSeconds": round(candidate_excess, 3),
        "recommendedCorrectedDurationSeconds": round(max(0, duration - candidate_excess), 3),
        "staticFramesDuringSilence": static_silence,
        "unexplainedStaticSilence": unexplained_static_silence,
        "trailingSilence": trailing,
        "intentionalVisualOnlyIntervals": [
            row for row in silence_rows if row["reason"] and row["durationSeconds"] > 0.5
        ],
        "passed": not errors and not unexplained_static_silence and opening_status != "ERROR" and closing_status != "ERROR",
        "reviewRequired": bool(reviews) or opening_status == "REVIEW" or closing_status == "REVIEW",
    }


def main():
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("video")
    parser.add_argument("--timeline")
    parser.add_argument("--output")
    parser.add_argument("--wav")
    parser.add_argument("--words", type=int)
    parser.add_argument("--lesson-json")
    args = parser.parse_args()
    pacing = json.loads((HERE / "pacing.json").read_text())
    lesson = json.loads(Path(args.lesson_json).read_text()) if args.lesson_json else None
    report = measure(
        args.video,
        args.timeline,
        pacing["silenceThresholdDb"],
        pacing["silenceMinimumSeconds"],
        pacing.get("errorUnexplainedSilenceSeconds", pacing["maxUnexplainedSilenceSeconds"]),
        args.wav,
        args.words,
        lesson,
        pacing,
    )
    output = json.dumps(report, indent=2) + "\n"
    if args.output:
        Path(args.output).write_text(output)
    print(
        "Pacing audit: "
        f"{report['videoDurationSeconds']:.2f}s video, "
        f"{report['speechDurationSeconds']:.2f}s speech, "
        f"{report['silenceDurationSeconds']:.2f}s silence "
        f"({report['silencePercent']:.1f}%), "
        f"longest {report['longestSilentIntervalSeconds']:.2f}s, "
        f"{report['unexplainedPauseReviewCount']} unexplained pauses >2s, "
        f"{report['unexplainedPauseErrorCount']} unexplained pauses >4s, "
        f"{len(report['staticFramesDuringSilence'])} static/silence overlaps, "
        f"{len(report['unexplainedStaticSilence'])} unexplained static/silence intervals >2s"
    )
    if not report["passed"]:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
