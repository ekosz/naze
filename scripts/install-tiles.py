"""Copy the downloaded Wikimedia tile images into src/assets/tiles and derive the red five of manzu.

Usage: python3 scripts/install-tiles.py <directory with 1m.svg ... T.svg, r5p.svg, r5s.svg>
"""
import os, re, shutil, sys

src = sys.argv[1]
dst = os.path.join(os.path.dirname(__file__), '..', 'src', 'assets', 'tiles')
os.makedirs(dst, exist_ok=True)
names = [f'{n}{s}' for s in 'mps' for n in range(1, 10)] + list('ESWNHRT') + ['r5p', 'r5s']
have = []
for name in names:
    path = os.path.join(src, f'{name}.svg')
    if os.path.exists(path) and os.path.getsize(path) > 500:
        shutil.copyfile(path, os.path.join(dst, f'{name}.svg'))
        have.append(name)

# The set has red fives for pinzu and souzu only. Make the manzu one by
# colouring the black strokes of the plain five (the paths with no fill) in
# the red the set's own red fives use.
RED = '#d71e1e'
five = os.path.join(dst, '5m.svg')
if os.path.exists(five):
    text = open(five, encoding='utf8').read()
    head, body = text.split('</defs>', 1) if '</defs>' in text else ('', text)
    body = re.sub(r'<path (?![^>]*\bfill=)', f'<path fill="{RED}" ', body)
    body = body.replace('#b93c3c', RED)
    open(os.path.join(dst, 'r5m.svg'), 'w', encoding='utf8').write(head + ('</defs>' if head else '') + body)
    have.append('r5m')
print(f'{len(have)} of {len(names) + 1} tiles installed; missing: {sorted(set(names + ["r5m"]) - set(have))}')
