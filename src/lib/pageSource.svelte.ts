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
  // Faux une fois le composant parti : ses images détachées répondent encore.
  private alive = true;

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
      const timer = setTimeout(() => this.skip(current), PATIENCE_MS);
      return () => clearTimeout(timer);
    });
    $effect(() => () => {
      this.alive = false;
    });
  }

  // La balise dit elle-même quelle adresse elle a chargée : la réponse tardive d'une source
  // abandonnée ne compte pas pour la suivante.
  private current(img: HTMLImageElement): boolean {
    return this.alive && this.phase === "loading" && img.getAttribute("src") === this.src;
  }

  // À brancher sur onload et onerror de la balise.
  loaded = (event: Event): void => {
    const img = event.currentTarget as HTMLImageElement;
    if (!this.current(img)) return;
    if (img.naturalWidth < SMALLEST_PX) return this.skip(this.src);
    reportImage(this.src, true);
    this.phase = "ready";
    this.options.onready?.();
  };
  failed = (event: Event): void => {
    if (this.current(event.currentTarget as HTMLImageElement)) this.skip(this.src);
  };

  private skip(src: string): void {
    if (!this.alive || src !== this.src || this.phase !== "loading") return;
    reportImage(src, false);
    if (this.at + 1 < this.sources.length) this.at += 1;
    else {
      this.phase = "failed";
      this.options.onfail?.();
    }
  }
}
