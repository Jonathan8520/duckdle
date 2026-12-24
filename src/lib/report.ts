// « Une erreur, une idée ? » : le message part vers InducksButBetter, qui tient le service des deux
// sites (functions/api/report.ts), et devient une issue publique sur le dépôt de Duckdle.
import { GITHUB, IBB } from "./links";
import { lang } from "./i18n.svelte";
import { router, siteUrl } from "./router.svelte";

export type ReportKind = "bug" | "idea";
const OFFLINE = new URLSearchParams(globalThis.location?.search ?? "").has("offline");

// « iPhone, Safari » : de quoi refaire l'essai, sans l'empreinte complète du navigateur.
export function device(ua = navigator.userAgent): string {
  const system = [["iPhone", /iPhone/], ["iPad", /iPad/], ["Android", /Android/], ["Windows", /Windows/], ["Mac", /Mac OS/], ["Linux", /Linux/]] as const;
  const browser = [["Edge", /Edg/], ["Opera", /OPR\//], ["Samsung Internet", /SamsungBrowser/], ["Firefox", /Firefox|FxiOS/], ["Chrome", /Chrome|CriOS/], ["Safari", /Safari/]] as const;
  return [system, browser].flatMap((list) => list.find(([, re]) => re.test(ua))?.[0] ?? []).join(", ");
}

const here = (): string => location.origin + location.pathname + location.hash;

// L'adresse de l'issue créée. Lève une erreur si le message n'est pas parti.
export async function sendReport(kind: ReportKind, text: string, website: string): Promise<string | null> {
  if (OFFLINE) throw new Error("hors ligne");
  // L'écran d'avant dit souvent de quel jeu on parle : le lien est sur l'accueil et dans l'aide.
  const from = router.previous ? siteUrl(router.previous.name, router.previous.arg) : "";
  const response = await fetch(`${IBB}/api/report`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind, text, website, page: here(), from, lang: lang(), device: device() }),
    signal: AbortSignal.timeout(15_000),
  });
  const answer = (await response.json()) as { ok?: boolean; url?: string };
  if (!response.ok || !answer.ok) throw new Error(`message : HTTP ${response.status}`);
  return answer.url ?? null;
}

// Le même message, à finir sur GitHub avec un compte : le secours quand l'envoi échoue.
export const onGithub = (text: string): string => `${GITHUB}/issues/new?${new URLSearchParams({ body: `${text}\n\n${here()}` })}`;
