"""Subset the two open fonts to the characters the game really uses.
Usage: python3 tools/build-fonts.py <folder with Huninn-Regular.ttf and Fredoka.ttf>"""
import sys, glob, subprocess, os
src = sys.argv[1] if len(sys.argv) > 1 else '/tmp/fonts'
text = ''.join(open(f, encoding='utf8').read() for f in glob.glob('src/**/*.ts', recursive=True) + ['index.html'])
cjk = ''.join(sorted({c for c in text if ord(c) > 0x7e})) + ''.join(map(chr, range(0x20, 0x7f)))
latin = ''.join(map(chr, range(0x20, 0x17f))) + '\u2013\u2014\u2018\u2019\u201c\u201d\u2026\u00d7'
run = lambda *a: subprocess.run([sys.executable, '-m', 'fontTools.subset', *a, '--flavor=woff2', '--layout-features=kern,liga'], check=True)
run(f'{src}/Huninn-Regular.ttf', f'--text={cjk}', '--output-file=src/assets/huninn.woff2')
subprocess.run([sys.executable, '-m', 'fontTools.varLib.instancer', f'{src}/Fredoka.ttf', 'wdth=100', 'wght=400:700', '-o', '/tmp/fredoka-w.ttf'], check=True)
run('/tmp/fredoka-w.ttf', f'--text={latin}', '--output-file=src/assets/fredoka.woff2')
for f in ('huninn', 'fredoka'): print(f, os.path.getsize(f'src/assets/{f}.woff2') // 1024, 'KB')
