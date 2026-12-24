// Cadrage d'une planche dans son cadre.

export interface Rect { x: number; y: number; w: number; h: number }

// Zone montrée tant qu'on n'a pas répondu : la page sans sa bande du haut (titre, souvent le nom
// des auteurs), ni sa marge du bas et ses bords, où les crédits sont souvent imprimés.
export const SAFE: Rect = { x: 0.06, y: 0.3, w: 0.88, h: 0.64 };
// Pour « Le bon titre », un peu plus bas encore : un titre haut sur plusieurs lignes descend souvent
// au tiers de la page.
export const UNTITLED: Rect = { x: 0.06, y: 0.37, w: 0.88, h: 0.57 };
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
