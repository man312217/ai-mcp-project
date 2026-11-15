# Awards stage reveal (3 s, 16:9)

`awards_stage_reveal_3s.mp4`: 3.0 s, 1920×1080, 30 fps. It's one continuous push-in onto a symmetrical navy, turquoise and gold awards stage. It ends on a centred wide shot, with the centre left clean for a title overlay.

Rendered procedurally with three.js (`index.html`) in headless Chromium (`render.js`), then encoded with ffmpeg.

To re-render:
```
npm i three@0.169.0
python3 -m http.server 8765 &
node render.js full 1920 90     # writes frames/
ffmpeg -framerate 30 -i frames/f%04d.png -c:v libx264 -crf 14 -pix_fmt yuv420p awards_stage_reveal_3s.mp4
```
