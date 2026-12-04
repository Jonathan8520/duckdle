// Deux appareils, un compte, une base simulée : la synchronisation ne perd ni ne double rien.
import { beforeAll, describe, expect, it } from "vitest";
import * as store from "../../src/lib/store";
import { syncProgress, type Rpc } from "../../src/lib/sync";
import type { GameRecord, RoundResult } from "../../src/lib/store";

let remote: { state: any; updated_at: string } | null = null;
let clock = 0;
const hooks: { afterLoad?: (() => Promise<void>) | null } = {};
const rpc: Rpc = async (name, args = {}) => {
  if (name === "load_progress") {
    const r = remote && structuredClone(remote);
    await hooks.afterLoad?.();
    return r;
  }
  if (name === "save_progress") {
    if ((remote?.updated_at ?? null) !== (args.base ?? null)) return null;
    remote = { state: structuredClone(args.new_state), updated_at: `t${++clock}` };
    return remote.updated_at;
  }
};

// Changer d'appareil = changer de stockage local.
const devices: Record<string, Map<string, string>> = { A: new Map(), B: new Map() };
let current: string | null = null;
function snapshot(): Map<string, string> {
  const m = new Map<string, string>();
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    m.set(k, localStorage.getItem(k)!);
  }
  return m;
}
function restore(m: Map<string, string>): void {
  localStorage.clear();
  for (const [k, v] of m) localStorage.setItem(k, v);
}
function use(name: string): void {
  if (current) devices[current] = snapshot();
  restore(devices[name]);
  current = name;
  store.replaceState(JSON.parse(localStorage.getItem(store.KEY) || "null"));
}
const round = (score: number): RoundResult => ({ itemId: `i${score}`, answer: "Cas", guess: "Cas", correct: score > 0, timeout: false, base: 100, bonus: 60 });
const game = (score: number, day: string | null = null, kind: GameRecord["kind"] = "mode"): GameRecord => ({ kind, mode: "it", day, score, results: [round(score)] });
const played = () => store.getState().modes.it?.played || 0;
const me = () => "user-1";

describe("synchronisation de la progression", () => {
  beforeAll(() => localStorage.clear());

  it("fusionne deux appareils sans perte ni doublon", async () => {
    use("A");
    store.recordGame(game(100));
    store.recordGame(game(150, "2026-10-11", "daily"));
    await syncProgress(me, rpc);
    expect(remote!.state.modes.it.played).toBe(2);
    expect(played()).toBe(2);
    expect(store.getAccount().owner).toBe("user-1");

    use("B");
    store.recordGame(game(50));
    await syncProgress(me, rpc);
    expect(remote!.state.modes.it.played).toBe(3);
    expect(store.getState().daily["2026-10-11"]).toBeTruthy();

    use("A");
    store.recordGame(game(200));
    expect(store.getAccount().pending).toHaveLength(1);
    await syncProgress(me, rpc);
    expect(remote!.state.modes.it.played).toBe(4);
    expect(played()).toBe(4);
    await syncProgress(me, rpc);
    expect(remote!.state.modes.it.played).toBe(4);

    use("B");
    await syncProgress(me, rpc);
    expect(played()).toBe(4);
  });

  it("survit aux écritures concurrentes", async () => {
    store.recordGame(game(10));
    hooks.afterLoad = async () => {
      hooks.afterLoad = null;
      const saved = snapshot();
      const st = store.getState();
      use("A");
      store.recordGame(game(20));
      await syncProgress(me, rpc);
      devices.A = snapshot();
      restore(saved);
      current = "B";
      store.replaceState(st);
    };
    await syncProgress(me, rpc);
    expect(remote!.state.modes.it.played).toBe(6);
    expect(played()).toBe(6);

    store.recordGame(game(30));
    hooks.afterLoad = async () => {
      hooks.afterLoad = null;
      store.recordGame(game(40));
    };
    await syncProgress(me, rpc);
    expect(remote!.state.modes.it.played).toBe(8);
    expect(played()).toBe(8);
    expect(store.getAccount().pending).toHaveLength(0);
    expect(await syncProgress(me, rpc)).toBe(false);
  });

  it("envoie un défi commencé puis abandonné", async () => {
    const started = "2026-10-13";
    const first: RoundResult[] = [{ itemId: "x", answer: "Cas", guess: "Cas", correct: true, timeout: false, base: 100, bonus: 40 }];
    use("A");
    store.saveDailyProgress(started, { mode: "it", results: [], started: 0 });
    store.saveDailyProgress(started, { mode: "it", results: first, started: 1 });
    expect(store.getAccount().dirty).toBeTruthy();
    await syncProgress(me, rpc);
    expect(remote!.state.daily[started]?.partial).toBe(true);
    expect(store.getAccount().dirty).toBe(0);
    use("B");
    await syncProgress(me, rpc);
    expect(store.dailyResult(started)?.marks).toHaveLength(1);

    use("A");
    hooks.afterLoad = async () => {
      hooks.afterLoad = null;
      store.saveDailyProgress(started, { mode: "it", results: [...first, { ...first[0], itemId: "y" }], started: 2 });
    };
    store.saveDailyProgress(started, { mode: "it", results: first, started: 1 });
    await syncProgress(me, rpc);
    expect(store.getState().daily[started].marks).toHaveLength(2);
    expect(remote!.state.daily[started].marks).toHaveLength(2);
    expect(store.getAccount().dirty).toBe(0);
    use("B");
    store.recordGame(game(5));
    await syncProgress(me, rpc);
  });

  it("ne laisse pas rejouer le défi du jour", async () => {
    const today = "2026-10-12";
    use("A");
    store.recordGame(game(300, today, "daily"));
    expect(await syncProgress(me, rpc)).toBe(true);
    use("B");
    expect(store.dailyResult(today)).toBeNull();
    expect(await syncProgress(me, rpc)).toBe(true);
    expect(store.dailyResult(today)?.score).toBe(300);
    // Déconnexion : progression vidée, défi du jour toujours noté.
    store.rememberPlayed();
    store.setAccount(null);
    store.replaceState(store.blank());
    expect(played()).toBe(0);
    expect(store.dailyResult(today)?.score).toBe(300);
    // Un autre compte sur le même appareil garde son propre défi.
    store.setAccount({ owner: "user-2", base: null, pending: [] });
    expect(store.dailyResult(today)).toBeNull();
    store.setAccount(null);
    use("A");
    store.setAccount(null);
    expect(store.dailyResult(today)?.score).toBe(300);
  });
});
