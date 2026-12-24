// Deux appareils, un compte, une base simulée : la synchronisation ne perd ni ne double rien.
import { beforeAll, describe, expect, it } from "vitest";
import * as store from "../../src/lib/store";
import { syncProgress, type Rpc } from "../../src/lib/sync";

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
// Une réponse à « Qui a dessiné ? » : le seul compteur qu'il faut additionner sans se tromper.
const answer = () => store.recordAnswer("Cas", true);
const count = (state = store.getState()) => state.artists.Cas?.seen ?? 0;
const online = () => count(remote!.state);
const me = () => "user-1";

describe("synchronisation de la progression", () => {
  beforeAll(() => localStorage.clear());

  it("fusionne deux appareils sans perte ni doublon", async () => {
    use("A");
    answer();
    answer();
    store.saveMini("2026-12-24", "odd", { marks: ["ok", "ok", "ok", "ok", "ok"] });
    await syncProgress(me, rpc);
    expect(online()).toBe(2);
    expect(count()).toBe(2);
    expect(store.getAccount().owner).toBe("user-1");

    use("B");
    answer();
    await syncProgress(me, rpc);
    expect(online()).toBe(3);
    expect(store.getState().minis["2026-12-24"].odd).toBeTruthy();

    use("A");
    answer();
    expect(store.getAccount().pending).toHaveLength(1);
    await syncProgress(me, rpc);
    expect(online()).toBe(4);
    expect(count()).toBe(4);
    await syncProgress(me, rpc);
    expect(online()).toBe(4);

    use("B");
    await syncProgress(me, rpc);
    expect(count()).toBe(4);
  });

  it("survit aux écritures concurrentes", async () => {
    answer();
    hooks.afterLoad = async () => {
      hooks.afterLoad = null;
      const saved = snapshot();
      const st = store.getState();
      use("A");
      answer();
      await syncProgress(me, rpc);
      devices.A = snapshot();
      restore(saved);
      current = "B";
      store.replaceState(st);
    };
    await syncProgress(me, rpc);
    expect(online()).toBe(6);
    expect(count()).toBe(6);

    answer();
    hooks.afterLoad = async () => {
      hooks.afterLoad = null;
      answer();
    };
    await syncProgress(me, rpc);
    expect(online()).toBe(8);
    expect(count()).toBe(8);
    expect(store.getAccount().pending).toHaveLength(0);
    expect(await syncProgress(me, rpc)).toBe(false);
  });

  it("envoie un jeu commencé, et la suite jouée pendant l'envoi", async () => {
    const day = "2026-12-25";
    use("A");
    store.saveMini(day, "line", { marks: ["ok"] });
    expect(store.getAccount().dirty).toBe(1);
    await syncProgress(me, rpc);
    expect(remote!.state.minis[day].line.marks).toHaveLength(1);
    expect(store.getAccount().dirty).toBe(0);
    use("B");
    await syncProgress(me, rpc);
    expect(store.getState().minis[day].line?.marks).toHaveLength(1);

    use("A");
    store.saveMini(day, "line", { marks: ["ok", "ko"] });
    hooks.afterLoad = async () => {
      hooks.afterLoad = null;
      store.saveMini(day, "line", { marks: ["ok", "ko", "ok"] });
    };
    await syncProgress(me, rpc);
    expect(store.getState().minis[day].line?.marks).toHaveLength(3);
    expect(remote!.state.minis[day].line.marks).toHaveLength(3);
    expect(store.getAccount().dirty).toBe(0);
  });

  it("envoie encore une partie de l'ancien jeu restée en attente", async () => {
    use("A");
    const before = online();
    const old: store.OldGame = {
      kind: "daily", mode: "it", day: "2026-12-20", score: 260,
      results: [{ itemId: "i1", answer: "Cas", guess: "Cas", correct: true, base: 100, bonus: 60 }, { itemId: "i2", answer: "RSc", guess: "Cas", correct: false, base: 0, bonus: 0 }],
    };
    store.setAccount({ ...store.getAccount(), pending: [old] });
    await syncProgress(me, rpc);
    expect(online()).toBe(before + 1);
    expect(remote!.state.modes.it.played).toBe(1);
    expect(remote!.state.daily["2026-12-20"]).toMatchObject({ score: 260, marks: ["fast", "ko"] });
    expect(store.getAccount().pending).toHaveLength(0);
  });
});
