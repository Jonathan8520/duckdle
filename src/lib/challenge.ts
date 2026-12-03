// Défi entre amis : un lien qui rejoue exactement les mêmes cases, avec le score à battre.

export interface ChallengePayload { v?: number; m: string; a: string[]; r: string[]; s?: number; d?: string }

export function encodeChallenge(payload: ChallengePayload): string {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let binary = "";
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeChallenge(text: string): ChallengePayload | null {
  try {
    const b64 = text.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(b64 + "===".slice((b64.length + 3) % 4));
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const data = JSON.parse(new TextDecoder().decode(bytes));
    // Lien abîmé ou fabriqué : neuf noms au plus, tous différents, huit cases au plus.
    const codes = (list: unknown, max: number): list is string[] =>
      Array.isArray(list) && list.length >= 1 && list.length <= max && list.every((x) => typeof x === "string" && x.length <= 80);
    if (!data || typeof data.m !== "string" || !/^[a-z0-9-]{1,40}$/.test(data.m) || !codes(data.a, 9) || !codes(data.r, 8) || new Set(data.a).size !== data.a.length) return null;
    if (data.s !== undefined && !(Number.isFinite(Number(data.s)) && Number(data.s) >= 0 && Number(data.s) <= 1600)) return null;
    return data as ChallengePayload;
  } catch {
    return null;
  }
}

export function siteBase(): string {
  return location.origin + location.pathname;
}

export function challengeLink(setup: { modeId: string; artists: string[]; rounds: { id: string }[]; day: string | null }, score: number): string {
  const payload: ChallengePayload = { v: 1, m: setup.modeId, a: setup.artists, r: setup.rounds.map((item) => item.id), s: score };
  if (setup.day) payload.d = setup.day;
  return `${siteBase()}#/defi/${encodeChallenge(payload)}`;
}
