#!/usr/bin/env python3
"""Add a dated player photo (the player in an earlier club's jersey).
   usage: python3 scripts/add_player_photo.py "James Duffelmeyer" 2025 "Brookside Panthers" photo.jpg [also-year ...]
   The photo is saved under img/data/ and listed in players.json as P[name].photos = [{src, year, team}].
   Champions rosters use the photo for that season/club; the profile picture shows these on hover."""
import sys, json, hashlib, io
from PIL import Image, ImageOps
name, year, team, path = sys.argv[1], int(sys.argv[2]), sys.argv[3], sys.argv[4]
also = [int(a) for a in sys.argv[5:]]   # optional extra seasons this photo also stands in for (champions rosters)
im = ImageOps.exif_transpose(Image.open(path)).convert('RGB')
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
