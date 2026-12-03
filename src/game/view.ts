// Cadrage de la planche dans le cadre de jeu.

export interface Rect { x: number; y: number; w: number; h: number }

// Zone montrée pendant la manche : la page sans sa bande du haut (titre, souvent le nom des
// auteurs), ni sa marge du bas et ses bords, où les crédits sont souvent imprimés.
export const SAFE: Rect = { x: 0.06, y: 0.3, w: 0.88, h: 0.64 };
export const FULL: Rect = { x: 0, y: 0, w: 1, h: 1 };

// Transformation qui place le rectangle `rect` de l'image (iw × ih) dans le cadre (fw × fh).
// cover : le rectangle remplit le cadre ; contain : il y tient en entier.
export function viewTransform(fw: number, fh: number, iw: number, ih: number, rect: Rect, fit: "cover" | "contain" = "cover"): string {
  const rw = rect.w * iw;
  const rh = rect.h * ih;
  const s = fit === "cover" ? Math.max(fw / rw, fh / rh) : Math.min(fw / rw, fh / rh);
  const W = iw * s;
  const H = ih * s;
  let tx = fw / 2 - s * (rect.x * iw + rw / 2);
  let ty = fh / 2 - s * (rect.y * ih + rh / 2);
  tx = W >= fw ? Math.min(0, Math.max(fw - W, tx)) : (fw - W) / 2;
  ty = H >= fh ? Math.min(0, Math.max(fh - H, ty)) : (fh - H) / 2;
  return `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${s.toFixed(5)})`;
}

// Détail de départ : une zone d'un peu plus de la moitié de la largeur, prise au hasard
// dans la zone autorisée (pas moins : les planches d'Inducks sont petites, un zoom plus
// serré les rendrait floues).
export function detailRect(fw: number, fh: number, iw: number, ih: number, rnd: () => number = Math.random): Rect {
  const w = 0.54 + rnd() * 0.08;
  const h = Math.min(SAFE.h, (w * iw * fh) / (fw * ih));
  const x = SAFE.x + 0.02 + rnd() * Math.max(0, SAFE.w - w - 0.04);
  const y = SAFE.y + 0.03 + rnd() * Math.max(0, SAFE.h - h - 0.05);
  return { x, y, w, h };
}
