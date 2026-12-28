# Equivalent fractions

The app serves the checked-in files under `public/videos`. Rendering is offline
after environment setup. Run from the repository root on WSL2 Ubuntu with
micromamba and Windows PowerShell's Microsoft Zira Desktop voice installed.
The isolated conda-forge environment includes Cairo, Pango and FFmpeg.
The scene uses DejaVu Sans and needs no LaTeX installation.

```bash
export MAMBA_ROOT_PREFIX=/tmp/pizzaenv/root
micromamba create -y -p /tmp/pizzaenv/env -c conda-forge python=3.12 manim=0.22.1 ffmpeg
export PATH=/tmp/pizzaenv/env/bin:$PATH
python animations/narrate.py
manim -r 1280,720 --fps 16 --media_dir /tmp/pizzaenv/media animations/equivalent_fractions.py Pizza
video=public/videos/equivalent-fractions
ffmpeg -y -i /tmp/pizzaenv/media/videos/equivalent_fractions/720p16/Pizza.mp4 -i /tmp/pizza-voice.wav -c:v copy -c:a aac -movflags +faststart "$video.mp4"
ffmpeg -y -i "$video.mp4" -frames:v 1 -q:v 2 "$video.jpg"
```

Each entry in `lessons/equivalent-fractions-video.json` pairs the on-screen
caption with its spoken explanation. Keep the 20 entries aligned with the
scene. Speech starts one second into each nine-second segment.
