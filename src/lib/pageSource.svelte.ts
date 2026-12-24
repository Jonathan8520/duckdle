// Une planche à afficher dans une balise <img> : ses adresses, dans l'ordre, et le passage à la
// suivante quand l'une échoue, reste muette, ou rend autre chose qu'une planche.
import { imageSources, reportImage } from "./images";

const PATIENCE_MS = 9000;
// En dessous, c'est un pixel de remplacement, pas une planche.
const SMALLEST_PX = 60;

interface Options {
  // Faux : l'image n'est pas encore demandée (vignette loin de l'écran), le délai attend.
  armed?: () => boolean;
  onready?: () => void;
  // Aucune source n'a donné la planche.
  onfail?: () => void;
}

export class PageSource {
  phase = $state<"loading" | "ready" | "failed">("loading");
  private sources = $state.raw<string[]>([]);
  private at = $state(0);
  readonly src = $derived(this.sources[this.at]);
  private options: Options;

  constructor(image: () => string | undefined, options: Options = {}) {
    this.options = options;
    // Dérivée : une même planche redemandée ne recommence pas son chargement.
    const wanted = $derived(image());
    $effect.pre(() => {
      this.sources = wanted ? imageSources(wanted) : [];
      this.at = 0;
      this.phase = "loading";
    });
    $effect(() => {
      const current = this.src;
      if (!current || this.phase !== "loading" || options.armed?.() === false) return;
      const timer = setTimeout(() => this.failed(current), PATIENCE_MS);
      return () => clearTimeout(timer);
    });
  }

  loaded(src: string, img: HTMLImageElement): void {
    if (img.naturalWidth < SMALLEST_PX) return this.failed(src);
    if (src !== this.src || this.phase !== "loading") return;
    reportImage(src, true);
    this.phase = "ready";
    this.options.onready?.();
  }

  failed(src: string): void {
    // Une source déjà abandonnée peut encore répondre : elle ne compte plus.
    if (src !== this.src || this.phase !== "loading") return;
    reportImage(src, false);
    if (this.at + 1 < this.sources.length) this.at += 1;
    else {
      this.phase = "failed";
      this.options.onfail?.();
    }
  }
}
