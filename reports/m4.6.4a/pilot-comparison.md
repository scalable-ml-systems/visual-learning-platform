# M4.6.4a Pilot Comparison

Effective WPM uses narration cue windows. Articulation WPM uses FFmpeg acoustic-active audio at -40 dB and is a separate estimate. Full-track WPM includes explicit pauses.

| Lesson | State | Video | Cue duration | Active audio | Effective WPM | Articulation WPM | Silence | Longest unexplained | >2s / >4s | WAV / raw Kokoro | Size |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| periodic-table | before | 75.31s | 53.30s | 38.09s | 140.7 | 196.9 | 49.4% | 3.79s | 11 / 0 | 75.25s / 53.3s | 1827076 B |
| periodic-table | candidate | 64.44s | 54.39s | 48.33s | 137.9 | 155.2 | 25.0% | 0.44s | 0 / 0 | 64.438s / 67.4s | 1928593 B |
| equivalent-ratios | before | 159.94s | 132.86s | 121.48s | 187.0 | 204.5 | 24.1% | 0.53s | 0 / 0 | 159.938s / 165.3s | 3814003 B |
| equivalent-ratios | candidate | 206.00s | 184.76s | 168.10s | 134.4 | 147.8 | 18.4% | 0.49s | 0 / 0 | 206.0s / 225.25s | 4543685 B |
| states-of-matter | before | 240.00s | 85.90s | 61.14s | 141.8 | 199.2 | 74.5% | 11.97s | 25 / 25 | 240.0s / 85.9s | 8491263 B |
| states-of-matter | candidate | 104.94s | 93.69s | 85.60s | 130.0 | 142.3 | 18.4% | 0.55s | 0 / 0 | 104.938s / 117.025s | 4548951 B |

## Candidate checks

- All three isolated builds completed. ffprobe found H.264 video and AAC audio; staged-media checks verified every caption cue against the narration timeline and found no missing/clipped narration cue.
- All candidates have no unexplained pause over 2 seconds, no pause over 4 seconds, no opening/closing silence defects, and no unexplained static frame overlapping silence longer than 2 seconds.
- Instructional QA: 0 ERRORs for each pilot. Review findings remain visible and are not approval decisions.
- Equivalent Ratios visual source checks pass equal cup geometry and exact ratio scaling. Candidate contact sheets and focused frames were reviewed for collisions and clipping.
- Existing public media and catalog records were retained; candidates are under `/tmp/m4.6.4a-candidates` and are not published or approved.
