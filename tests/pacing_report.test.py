import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "animations"))
import pacing_report
from narrate import trim_clip_silence

import numpy as np


class PacingReportTests(unittest.TestCase):
    def test_default_pause_policy_preserves_natural_speech_and_short_pauses(self):
        policy = json.loads((Path(__file__).resolve().parents[1] / "animations/pacing.json").read_text())
        self.assertEqual(policy["pausesSeconds"]["sentence"], 0.4)
        self.assertEqual(policy["pausesSeconds"]["question"], 1)
        self.assertEqual(policy["pausesSeconds"]["sceneTransition"], 0.5)
        self.assertEqual(policy["errorUnexplainedSilenceSeconds"], 4)
        self.assertEqual(policy["reviewUnexplainedSilenceSeconds"], 2)
        self.assertEqual(policy["narrationWordsPerMinute"]["minimum"], 120)

    def test_classifies_unexplained_silence_and_intentional_question_pause(self):
        policy = {"reviewUnexplainedSilenceSeconds": 2, "errorUnexplainedSilenceSeconds": 4}
        self.assertEqual(pacing_report.classify_silence(1.5, None, policy), "PASSED")
        self.assertEqual(pacing_report.classify_silence(3, None, policy), "REVIEW")
        self.assertEqual(pacing_report.classify_silence(10, None, policy), "ERROR")
        self.assertEqual(pacing_report.classify_silence(1.5, "intentional question pause", policy), "INFO")
        self.assertEqual(pacing_report.classify_silence(10, "meaningful visual demonstration", policy), "INFO")

    def test_detects_forced_four_minute_padding_and_ten_second_gap(self):
        lesson = {"durationSeconds": 240, "scenes": [{"durationSeconds": 120}, {"durationSeconds": 120}]}
        self.assertTrue(pacing_report.fixed_duration_allocation(lesson, []))
        self.assertFalse(pacing_report.fixed_duration_allocation(lesson, [{"pausesAfter": [{"type": "concept"}]}]))
        self.assertEqual(pacing_report.classify_silence(10, None, {"reviewUnexplainedSilenceSeconds": 2, "errorUnexplainedSilenceSeconds": 4}), "ERROR")

    def test_measures_forced_four_minute_padding_without_changing_media(self):
        timeline = [
            {"start": 0, "end": 240, "timing": [[0, 40]], "pausesAfter": []}
        ]
        lesson = {
            "durationSeconds": 240,
            "scenes": [{"durationSeconds": 240, "lines": ["word "] * 80}],
        }
        with tempfile.TemporaryDirectory() as directory:
            timeline_path = Path(directory) / "timeline.json"
            timeline_path.write_text(json.dumps(timeline))
            with patch.object(pacing_report, "media_duration", return_value=240), patch.object(
                pacing_report,
                "probe_media",
                return_value={"streams": [{"codec_type": "audio", "duration": "240"}]},
            ), patch.object(
                pacing_report,
                "run_filter",
                side_effect=[
                    "silence_start: 40\nsilence_end: 240 | silence_duration: 200",
                    "",
                ],
            ), patch.object(
                pacing_report,
                "volume_log",
                return_value="mean_volume: -20 dB\nmax_volume: -2 dB",
            ), patch.object(
                pacing_report,
                "wav_metrics",
                return_value={"available": True, "durationSeconds": 240},
            ):
                report = pacing_report.measure(
                    "fixture.mp4", str(timeline_path), word_count=80, lesson=lesson
                )
        self.assertEqual(report["videoDurationSeconds"], 240)
        self.assertEqual(report["speechDurationSeconds"], 40)
        self.assertEqual(report["estimatedRemovableDeadTimeSeconds"], 198)
        self.assertEqual(report["recommendedCorrectedDurationSeconds"], 42)
        self.assertEqual(report["unexplainedPauseErrorCount"], 1)

    def test_separates_effective_rate_from_acoustic_active_articulation_rate(self):
        timeline = [{"start": 0, "end": 100, "timing": [[10, 30], [30, 50]], "pausesAfter": []}]
        with tempfile.TemporaryDirectory() as directory:
            timeline_path = Path(directory) / "timeline.json"
            timeline_path.write_text(json.dumps(timeline))
            with patch.object(pacing_report, "media_duration", return_value=100), patch.object(
                pacing_report, "probe_media", return_value={"streams": [{"codec_type": "audio", "duration": "100"}]}
            ), patch.object(
                pacing_report, "run_filter", side_effect=[
                    "silence_start: 0\nsilence_end: 10\nsilence_start: 20\nsilence_end: 30\nsilence_start: 50\nsilence_end: 100",
                    "",
                ]
            ), patch.object(
                pacing_report, "volume_log", return_value="mean_volume: -20 dB\nmax_volume: -2 dB"
            ), patch.object(
                pacing_report, "wav_metrics", return_value={"available": True, "durationSeconds": 100}
            ):
                report = pacing_report.measure("fixture.mp4", str(timeline_path), word_count=80)
        self.assertEqual(report["utteranceDurationSeconds"], 40)
        self.assertEqual(report["effectiveNarrationWpm"], 120)
        self.assertEqual(report["articulationRateWpm"], 160)
        self.assertEqual(report["fullTrackWpm"], 48)

    def test_detects_opening_and_closing_silence_statuses(self):
        policy = json.loads((Path(__file__).resolve().parents[1] / "animations/pacing.json").read_text())
        with tempfile.TemporaryDirectory() as directory:
            wav = Path(directory) / "silence.wav"
            wav.write_bytes(b"not-an-audio-file")
            timeline = Path(directory) / "timeline.json"
            timeline.write_text("[]")
            with patch.object(pacing_report, "media_duration", return_value=5), patch.object(
                pacing_report, "run_filter", side_effect=[
                    "silence_start: 0\nsilence_end: 1.5 | silence_duration: 1.5\n"
                    "silence_start: 3.0\nsilence_end: 5.0 | silence_duration: 2.0",
                    "",
                ]
            ), patch.object(pacing_report, "probe_media", return_value={"streams": [{"codec_type": "audio", "duration": "5"}]}), patch.object(
                pacing_report, "volume_log", return_value="max_volume: -2 dB\nmean_volume: -18 dB"
            ), patch.object(pacing_report, "wav_metrics", return_value={"available": False}), patch.object(
                pacing_report, "pause_intervals", return_value=[]
            ):
                report = pacing_report.measure("fixture.mp4", str(timeline), policy=policy)
        self.assertEqual(report["openingSilenceStatus"], "REVIEW")
        self.assertEqual(report["closingSilenceStatus"], "REVIEW")

    def test_trims_only_leading_and_trailing_tts_quiet_padding(self):
        clip = np.concatenate([np.zeros(2000), np.ones(4000) * 0.2, np.zeros(1500)])
        trimmed = trim_clip_silence(clip)
        self.assertGreaterEqual(len(trimmed), 4000)
        self.assertLess(len(trimmed), len(clip))
        margin = round(0.03 * 24000)
        self.assertEqual(trimmed[0], 0)
        self.assertGreater(trimmed[margin], 0)
        self.assertGreater(trimmed[-margin - 1], 0)
        self.assertEqual(trimmed[-1], 0)


if __name__ == "__main__":
    unittest.main()
