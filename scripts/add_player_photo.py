#!/usr/bin/env python3
"""Add a dated player photo (the player in an earlier club's jersey).
   usage: python3 scripts/add_player_photo.py "James Duffelmeyer" 2025 "Brookside Panthers" photo.jpg [also-year ...]
   The photo is saved under img/data/ and listed in players.json as P[name].photos = [{src, year, team}].
   Champions rosters use the photo for that season/club; the profile picture shows these on hover."""
import sys, json, hashlib, io
from PIL import Image, ImageOps
args = [a for a in sys.argv[1:] if a != '--raw']
name, year, team, path = args[0], int(args[1]), args[2], args[3]
also = [int(a) for a in args[4:]]   # optional extra seasons this photo also stands in for (champions rosters)
im = ImageOps.exif_transpose(Image.open(path)).convert('RGB')
# Profile-picture standard (see photo_frame.py): auto-frame a single-person photo like Parker Gibbons' 2026 photo.
# Needs opencv-python-headless<5; skipped for group shots (crop the person out first) or with --raw.
if '--raw' not in sys.argv:
    try:
        import cv2, numpy as np
        sys.path.insert(0, __file__.rsplit('/', 1)[0]); import photo_frame
        bgr = cv2.cvtColor(np.array(im), cv2.COLOR_RGB2BGR); fs = photo_frame.faces(bgr)
        if len(fs) == 1:
            c, pad = photo_frame.frame(bgr)
            if c is not None and pad <= 0.10: im = Image.fromarray(cv2.cvtColor(c, cv2.COLOR_BGR2RGB)); print('auto-framed (padding %.2f)' % pad)
            else: print('face found but the source has no room to frame it (padding %s); kept as cropped' % pad)
        else: print('%d faces found; kept as cropped (crop one person out first)' % len(fs))
    except ImportError: print('opencv not installed; kept as cropped')
im.thumbnail((700, 700), Image.LANCZOS)
buf = io.BytesIO(); im.save(buf, 'WEBP', quality=86, method=6); data = buf.getvalue()
src = 'img/data/%s.webp' % hashlib.sha1(data).hexdigest()[:20]
open(src, 'wb').write(data)
raw = open('players.json').read(); tail = raw[len(raw.rstrip('\n')):]
d = json.loads(raw); p = d['players'][name]
photos = [x for x in p.get('photos', []) if not (x['year'] == year and x.get('team') == team)]
photos.append(dict({'src': src, 'year': year, 'team': team}, **({'also': also} if also else {}))); photos.sort(key=lambda x: -x['year']); p['photos'] = photos
open('players.json', 'w').write(json.dumps(d, separators=(',', ':'), ensure_ascii=False) + tail)
print('added', src, 'for', name, year, team)
