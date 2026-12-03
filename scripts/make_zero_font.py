# Usage : python3 scripts/make_zero_font.py node_modules/@fontsource-variable/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-wght-normal.woff2 src/styles/fonts/duckdle-zero.woff2
# (pip install fonttools brotli)
# Atkinson Hyperlegible Next barre ses zéros : on fabrique une police d'un seul glyphe,
# « Duckdle Zero », dont le zéro est une ellipse pleine, avec les mêmes chasses.
import sys
from fontTools.ttLib import TTFont
from fontTools.subset import Subsetter, Options
src = sys.argv[1]; out = sys.argv[2]
t = TTFont(src)
glyf = t["glyf"]; gvar = t["gvar"]
zero = glyf["zero"]; O = glyf["O"]
zc, zends, zflags = zero.getCoordinates(glyf)
oc, oends, oflags = O.getCoordinates(glyf)
# Contour intérieur du O (points 16..31) recalé sur le contre-poinçon du zéro.
inner = list(range(oends[0] + 1, oends[1] + 1))
ox = [oc[i][0] for i in inner]; oy = [oc[i][1] for i in inner]
zin = list(range(zends[0] + 1, zends[2] + 1))
zx = [zc[i][0] for i in zin]; zy = [zc[i][1] for i in zin]
# Le contre-poinçon du zéro : on prend l'enveloppe des deux demi-contours (sans la barre).
x0 = min(zx); x1 = max(zx); y0 = min(zy); y1 = max(zy)
sx = (x1 - x0) / (max(ox) - min(ox)); sy = (y1 - y0) / (max(oy) - min(oy))
def tf(p): return (round(x0 + (p[0] - min(ox)) * sx), round(y0 + (p[1] - min(oy)) * sy))
from fontTools.ttLib.tables._g_l_y_f import GlyphCoordinates
newc = [zc[i] for i in range(zends[0] + 1)] + [tf(oc[i]) for i in inner]
newflags = [zflags[i] for i in range(zends[0] + 1)] + [oflags[i] for i in inner]
newends = [zends[0], zends[0] + len(inner)]
# Variations : on complète les deltas implicites puis on remplace ceux du contre-poinçon.
ovars = {tuple(sorted(v.axes.items())): v for v in gvar.variations["O"]}
newvars = []
for v in gvar.variations["zero"]:
    v.calcInferredDeltas(list(zc) + [(0, 0)] * 4, list(zends))
    key = tuple(sorted(v.axes.items()))
    ov = ovars.get(key)
    if ov is None:
        raise SystemExit(f"pas de variation O pour {key}")
    ov.calcInferredDeltas(list(oc) + [(0, 0)] * 4, list(oends))
    d = list(v.coordinates)
    od = list(ov.coordinates)
    body = d[: zends[0] + 1] + [(round(od[i][0] * sx), round(od[i][1] * sy)) for i in inner]
    v.coordinates = body + d[-4:]
    newvars.append(v)
gvar.variations["zero"] = newvars
zero.coordinates = GlyphCoordinates(newc)
zero.flags = bytearray(newflags)
zero.endPtsOfContours = newends
zero.numberOfContours = 2
zero.recalcBounds(glyf)
# Nom de la police modifiée (licence OFL : une version modifiée change de nom).
for rec in t["name"].names:
    if rec.nameID in (1, 3, 4, 6, 16):
        s = rec.toUnicode()
        rec.string = "DuckdleZero" if rec.nameID == 6 else ("Duckdle Zero" if rec.nameID in (1, 4, 16) else "Duckdle Zero;" + s)
opts = Options(); opts.layout_features = ["tnum", "pnum"]; opts.flavor = "woff2"; opts.hinting = False; opts.name_IDs = ["*"]; opts.notdef_outline = True
sub = Subsetter(opts); sub.populate(unicodes=[0x30]); sub.subset(t)
t.flavor = "woff2"; t.save(out)
print("ok", out, [g for g in t.getGlyphOrder()])
