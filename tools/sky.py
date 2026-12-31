"""Turns a Poly Haven .hdr panorama into a small sky picture: python sky.py in.hdr out.webp [exposure] [saturation] [warmth] [green]
Kept: the half above the horizon, turned so that the sun stands in the middle, 4096 x 1024, even steps of angle.
Each channel holds s = 1.25 g / (1 + g), with g the display colour, which may exceed 1 around the sun. Undo: g = s / (1.25 - s)."""
import sys, cv2, numpy as np
from PIL import Image
src, out, ex, sat, warm, green = sys.argv[1], sys.argv[2], *(float(sys.argv[i]) if len(sys.argv) > i else d for i, d in ((3, .35), (4, 1.1), (5, 0), (6, 1)))
a = cv2.imread(src, cv2.IMREAD_UNCHANGED)[:, :, ::-1].astype('f4'); h, w, _ = a.shape; Y = np.array([.2126, .7152, .0722], 'f4')
l = cv2.GaussianBlur(a @ Y, (0, 0), 3); y, x = np.unravel_index(l.argmax(), l.shape); print('sun stands', round(90 - y / h * 180, 1), 'degrees high')
up = np.roll(a[:h // 2], w // 2 - x, 1); up *= ex / np.median((up @ Y)); up *= np.array([1 + warm, green, 1 - warm], 'f4')
g = np.clip(up, 0, None) ** (1 / 2.2); m = (g @ Y)[..., None]; g = np.clip(m + (g - m) * sat, 0, 5)
s = np.clip(1.25 * g / (1 + g), 0, 1); Image.fromarray((s * 255 + .5).astype('u1')).save(out, quality=97, method=6)
print('mean by height', [np.round(g[int((1 - (e + 5) / 90) * h / 2):int((1 - e / 90) * h / 2)].mean((0, 1)), 2).tolist() for e in (0, 5, 15, 30, 60)], 'towards / away from the sun low down', np.round(g[-60:, w // 2 - 200:w // 2 + 200].mean((0, 1)), 2), np.round(g[-60:, :200].mean((0, 1)), 2))
