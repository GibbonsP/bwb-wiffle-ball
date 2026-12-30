#!/usr/bin/env python3
"""Frame a single-person photo like Parker Gibbons' 2026 profile photo (the site's profile-picture standard):
   face centred left-to-right, head near the top with a small gap above it, shoulders/jersey visible.
   Needs opencv-python-headless<5 (its Haar face models) + pillow:  pip install "opencv-python-headless<5" pillow
   usage: photo_frame.py in.jpg out.jpg    (prints the padding share; large values mean the source had no room)"""
import sys, cv2, numpy as np
# calibrated on Parker Gibbons' 2026 photo (240px): face box 68px wide, centred, top at 15.8% of the frame
FACE_W, FACE_CX, FACE_TOP = 0.283, 0.5, 0.158
def faces(img):
    g = cv2.equalizeHist(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY))
    cas = lambda n: cv2.CascadeClassifier(cv2.data.haarcascades + n)
    for c, sf, mn in ((cas('haarcascade_frontalface_default.xml'), 1.05, 4), (cas('haarcascade_frontalface_alt2.xml'), 1.05, 3), (cas('haarcascade_frontalface_default.xml'), 1.03, 2)):
        f = c.detectMultiScale(g, sf, mn, minSize=(int(img.shape[1] * .12),) * 2)
        if len(f): return sorted(f, key=lambda r: -r[2] * r[3])
    return []
def frame(img, out=None):
    f = faces(img)
    if not len(f): return None, None
    x, y, w, h = [float(v) for v in f[0]]
    H, W = img.shape[:2]; size = w / FACE_W
    x0 = x + w / 2 - size * FACE_CX; y0 = y - size * FACE_TOP
    pl, pt = max(0, -x0), max(0, -y0); pr, pb = max(0, x0 + size - W), max(0, y0 + size - H)
    m = int(np.ceil(max(pl, pt, pr, pb))) + 2
    big = cv2.copyMakeBorder(img, m, m, m, m, cv2.BORDER_REFLECT_101)
    blur = cv2.GaussianBlur(big, (0, 0), size * .03)
    mask = np.zeros(big.shape[:2], np.uint8); mask[m:m + H, m:m + W] = 255
    big = np.where(mask[..., None] > 0, big, blur)          # padded area is soft, the photo itself stays sharp
    ix, iy, s = int(round(x0 + m)), int(round(y0 + m)), int(round(size))
    crop = big[iy:iy + s, ix:ix + s]
    out = out or max(H, W)
    crop = cv2.resize(crop, (out, out), interpolation=cv2.INTER_AREA if s > out else cv2.INTER_CUBIC)
    pad_share = 1 - (min(x0 + size, W) - max(x0, 0)) * (min(y0 + size, H) - max(y0, 0)) / size ** 2
    return crop, round(pad_share, 3)
if __name__ == '__main__':
    img = cv2.imread(sys.argv[1]); c, p = frame(img)
    if c is None: sys.exit('no face found')
    cv2.imwrite(sys.argv[2], c, [cv2.IMWRITE_JPEG_QUALITY, 90]); print('padding share', p)
