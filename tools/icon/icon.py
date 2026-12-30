"""Draws the icon from the measured escape wheel and pallet stones: icon.svg, the root icon.png, and the web icons."""
import json, math, pathlib, subprocess, sys
root = pathlib.Path(__file__).resolve().parents[2]
d = json.loads((root / 'resources/eta-2824-2/measurements/outlines.json').read_text())['outline']
def rings(g):
    return [r for p in g for r in p]
def path(rs, f):
    return ''.join('M' + 'L'.join('%.1f %.1f' % f(x, y) for x, y in r) + 'Z' for r in rs)
w = rings(d['9']); xs = [x for r in w for x, _ in r]; ys = [y for r in w for _, y in r]
cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2; R = max(math.hypot(x - cx, y - cy) for r in w for x, y in r)
K = 425 / R; OX, OY = 62, 456; A = math.radians(float(sys.argv[1]) if len(sys.argv) > 1 else -4)
def turn(x, y):
    x, y = x - cx, y - cy; return OX + K * (x * math.cos(A) - y * math.sin(A)), OY - K * (x * math.sin(A) + y * math.cos(A))
wheel = path(w, turn)
def svg(pad):  # pad: extra margin for maskable icons
    s = 1 - 2 * pad / 512
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs><clipPath id="r"><rect width="512" height="512" rx="{0 if pad else 112}"/></clipPath>
<linearGradient id="m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbfaf7"/><stop offset="1" stop-color="#b9b6ae"/></linearGradient>
<linearGradient id="j" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff5d7d"/><stop offset=".55" stop-color="#d3143f"/><stop offset="1" stop-color="#8d0a29"/></linearGradient></defs>
<g clip-path="url(#r)"><rect width="512" height="512" fill="#1b1a18"/><g transform="translate({pad} {pad}) scale({s:.4f})">
<path d="{wheel}" fill="url(#m)" fill-rule="evenodd"/>
JEWEL
</g></g></svg>'''
# the ruby pallet stone, dropped in front of the nearest tooth
tip = min((turn(x, y) for r in w for x, y in r if math.hypot(x - cx, y - cy) > R * .985), key=lambda p: math.hypot(p[0] - 330, p[1] - 180))
jx, jy = tip
jewel = f'<g transform="translate({jx:.1f} {jy:.1f}) rotate(41)"><path d="M-10 34 L-10 -400 L104 -400 L104 -6 Z" fill="url(#j)" stroke="#1b1a18" stroke-width="16" stroke-linejoin="round" paint-order="stroke"/><path d="M12 0 L12 -400 L32 -400 L32 -8 Z" fill="#fff" opacity=".28"/></g>'
(root / 'icon.svg').write_text(svg(0).replace('JEWEL', jewel)); mask = svg(58).replace('JEWEL', jewel); pathlib.Path('/tmp/mask.svg').write_text(mask)
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': '/usr/bin/google-chrome'} if pathlib.Path('/usr/bin/google-chrome').exists() else {}), args=['--no-sandbox'])
    for src, size, out in [(root / 'icon.svg', 512, 'icon.png'), (root / 'icon.svg', 192, 'web/public/icon-192.png'), (root / 'icon.svg', 512, 'web/public/icon-512.png'), (pathlib.Path('/tmp/mask.svg'), 512, 'web/public/icon-maskable-512.png')]:
        g = b.new_page(viewport={'width': size, 'height': size}); g.set_content(f'<style>body{{margin:0}}svg{{display:block;width:{size}px;height:{size}px}}</style>' + src.read_text()); g.screenshot(path=str(root / out), omit_background=True); g.close()
    b.close()
