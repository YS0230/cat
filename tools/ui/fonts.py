"""Subsets the interface font to the characters the project uses.

Usage: python tools/ui/fonts.py <ChironGoRoundTC[wght].ttf>   (needs fonttools and brotli)
Source: https://github.com/google/fonts/tree/main/ofl/chirongoroundtc (SIL OFL 1.1).
Run again after adding Chinese text; a missing character falls back to the system font.
"""
import pathlib, sys
from fontTools.ttLib import TTFont
from fontTools.subset import Options, Subsetter
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / 'client/src/ui/assets/fonts/cat-goround.woff2'
chars = {chr(c) for c in range(0x20, 0x7F)} | set('·×–—…「」『』、，。！？：；（）・％＋→←')
for folder in ('client/src', 'shared', 'server/src'):
    for f in (ROOT / folder).rglob('*'):
        if f.suffix in ('.ts', '.tsx', '.css'):
            chars |= {c for c in f.read_text('utf8') if '\u3000' <= c <= '\u9fff' or '\uff00' <= c <= '\uffef'}

font = TTFont(sys.argv[1])
opts = Options()
opts.layout_features = ['kern', 'tnum', 'ccmp', 'locl', 'mark', 'liga']
opts.name_IDs = [0, 1, 2, 13, 14]
sub = Subsetter(opts)
sub.populate(unicodes=[ord(c) for c in chars])
sub.subset(font)
font = instantiateVariableFont(font, {'wght': (500, 900)})
font.flavor = 'woff2'
OUT.parent.mkdir(parents=True, exist_ok=True)
font.save(OUT)
missing = [c for c in chars if ord(c) not in font.getBestCmap()]
print(f'{len(chars)} characters, {OUT.stat().st_size // 1024} KB, missing: {"".join(missing) or "none"}')
