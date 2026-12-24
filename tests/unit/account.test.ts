// Se déconnecter ne perd jamais une partie : tant que tout n'est pas dans le compte, rien ne s'efface.
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as store from "../../src/lib/store";

const server = vi.hoisted(() => ({ up: true, saved: null as any, stamp: 0, signedOut: 0, fails: false }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: { onAuthStateChange: () => {}, signOut: async () => ((server.signedOut += 1), { error: server.fails ? new Error("jeton") : null }) },
    rpc: async (name: string, args: any) => {
      if (!server.up) return { data: null, error: new Error("pas de réseau") };
      if (name === "load_progress") return { data: server.saved, error: null };
      server.saved = { state: structuredClone(args.new_state), updated_at: `t${++server.stamp}` };
      return { data: server.saved.updated_at, error: null };
    },
  }),
}));
const { session, signOut, sync } = await import("../../src/lib/online.svelte");

const DAY = "2026-12-24";
beforeEach(() => {
  localStorage.clear();
  store.replaceState(null);
  Object.assign(server, { up: true, saved: null, signedOut: 0, fails: false });
  session.user = { id: "u1", user_metadata: {} } as any;
});

describe("déconnexion", () => {
  it("sans réseau, garde les parties pas encore envoyées et le dit", async () => {
    store.setAccount({ owner: "u1", base: "t0", pending: [], dirty: 0, linking: false });
    store.saveMini(DAY, "odd", { marks: ["ok", "ok", "ok", "ok", "ok"] });
    server.up = false;
    expect(await signOut()).toBe(false);
    expect(store.getState().minis[DAY].odd?.marks).toHaveLength(5);
    expect(store.getAccount().dirty).toBe(1);
    expect(session.user).not.toBeNull();
    expect(server.signedOut).toBe(0);
  });
  it("garde aussi la progression d'avant le compte, si le premier envoi n'a jamais réussi", async () => {
    store.saveMini(DAY, "odd", { marks: ["ok"] });
    server.up = false;
    expect(await signOut()).toBe(false);
    expect(store.getState().minis[DAY].odd?.marks).toHaveLength(1);
  });
  it("avec du réseau, envoie tout, puis vide l'appareil", async () => {
    store.saveMini(DAY, "odd", { marks: ["ok"] });
    store.recordAnswer("CB", true);
    expect(await signOut()).toBe(true);
    expect(server.saved.state.minis[DAY].odd.marks).toHaveLength(1);
    expect(server.saved.state.artists.CB).toEqual({ seen: 1, right: 1 });
    expect(store.getState()).toEqual(store.blank());
    expect(store.getAccount().owner).toBeNull();
    expect(session.user).toBeNull();
  });
  it("oublie la session même si Supabase n'y arrive pas (jeton expiré, hors ligne)", async () => {
    localStorage.setItem("duckdle:auth", "session");
    server.fails = true;
    expect(await signOut()).toBe(true);
    expect(localStorage.getItem("duckdle:auth")).toBeNull();
  });
});

describe("sans stockage", () => {
  it("n'ajoute pas toute la progression au compte à chaque envoi", async () => {
    const refuse = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("plein");
    });
    try {
      for (let i = 0; i < 5; i += 1) store.recordAnswer("CB", true);
      await sync();
      for (let i = 0; i < 3; i += 1) {
        store.recordAnswer("CB", true);
        await sync();
      }
      expect(server.saved.state.artists.CB).toEqual({ seen: 8, right: 8 });
    } finally {
      refuse.mockRestore();
      store.setAccount(null);
    }
  });
});
