<script lang="ts">
  // Moi : la série, les jeux, les dessinateurs reconnus ; puis la sauvegarde (un compte par pseudo),
  // la langue, l'apparence et l'aide.
  import Globe from "@lucide/svelte/icons/globe";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import CircleHelp from "@lucide/svelte/icons/circle-question-mark";
  import SunMoon from "@lucide/svelte/icons/sun-moon";
  import LogOut from "@lucide/svelte/icons/log-out";
  import Cloud from "@lucide/svelte/icons/cloud";
  import CloudOff from "@lucide/svelte/icons/cloud-off";
  import RefreshCw from "@lucide/svelte/icons/refresh-cw";
  import Avatar from "../ui/Avatar.svelte";
  import Button from "../ui/Button.svelte";
  import LanguageSheet from "../shell/LanguageSheet.svelte";
  import { session, pseudoOf, accountsOpen, signIn, signUp, signOut, deleteAccount, sync, PASSWORD_MIN, pseudoKey } from "../lib/online.svelte";
  import { GAMES, inkCount, inksOf, tally } from "../lib/edition";
  import { loadArtists, type People } from "../lib/data.svelte";
  import { bestStreak, getState, getAccount } from "../lib/store";
  import { progress, streak } from "../lib/progress.svelte";
  import { previousDay } from "../lib/dates";
  import { appearance, setTheme, askConfirm, toast, type Theme } from "../lib/ui.svelte";
  import { t, langName, formatNumber } from "../lib/i18n.svelte";

  let languages = $state(false);
  let open = $state<boolean | null>(null);
  let busy = $state(false);
  let note = $state("");
  let pseudo = $state("");
  let password = $state("");
  // Tout le monde est nouveau, ou presque : Entrée crée le compte.
  let creating = $state(true);

  const user = $derived(session.user);
  // Compte lié à cet appareil mais session pas encore relue : pas de formulaire trompeur.
  const pending = $derived(!user && Boolean(getAccount().owner) && !session.ready);

  // Ce qu'on a joué.
  const saved = $derived.by(() => {
    progress.version;
    return getState();
  });
  const days = $derived(streak());
  const best = $derived.by(() => {
    progress.version;
    return Math.max(days, bestStreak(previousDay));
  });
  const printed = $derived(Object.keys(saved.minis).filter((day) => inkCount(inksOf(day)) === 4).length);
  const games = $derived(
    GAMES.map(({ id, ink }) => ({ id, ink, ...tally(Object.values(saved.minis).flatMap((day) => day[id]?.marks ?? [])), record: saved.arcade[id] ?? 0 })),
  );
  const played = $derived(games.some((game) => game.total || game.record));

  let people = $state.raw<People>({});
  $effect(() => {
    loadArtists()
      .then((p) => (people = p))
      .catch(() => {});
  });
  // Ceux qu'on reconnaît, ceux qui piègent. Classement prudent : 4 sur 4 ne passe pas devant 29 sur
  // 30. Un dessinateur sorti du jeu depuis (plus de nom connu) n'apparaît plus.
  const eye = $derived.by(() => {
    const ranked = Object.entries(saved.artists)
      .filter(([code, a]) => a.seen >= 3 && people[code])
      .map(([code, a]) => ({ code, rate: a.right / a.seen, score: (a.right + 1) / (a.seen + 2) }))
      .sort((a, b) => b.score - a.score);
    const lists = [
      { title: "me.best", good: true, list: ranked.filter((e) => e.rate >= 0.6).slice(0, 5) },
      { title: "me.worst", good: false, list: ranked.filter((e) => e.rate < 0.5).reverse().slice(0, 5) },
    ];
    return lists.filter((l) => l.list.length);
  });

  $effect(() => {
    if (user) return;
    let alive = true;
    accountsOpen().then((value) => alive && (open = value));
    return () => {
      alive = false;
    };
  });

  async function submit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    creating = (event.submitter as HTMLButtonElement | null)?.value !== "in";
    note = "";
    if (!pseudoKey(pseudo)) {
      note = t(creating ? "account.bad_pseudo" : "account.wrong");
      return;
    }
    if (creating && password.length < PASSWORD_MIN) {
      note = t("account.short_password", { n: PASSWORD_MIN });
      return;
    }
    busy = true;
    try {
      await (creating ? signUp(pseudo, password) : signIn(pseudo, password));
      password = "";
    } catch (error) {
      const known = ["taken", "short_password", "wrong", "busy", "bad_pseudo"];
      const code = (error as Error)?.message;
      note = t(known.includes(code) ? `account.${code}` : "account.error", { n: PASSWORD_MIN });
    } finally {
      busy = false;
    }
  }

  async function leave(): Promise<void> {
    const ok = await askConfirm({ title: t("account.sign_out_title"), text: t("account.sign_out_text"), confirm: t("account.sign_out"), cancel: t("common.cancel") });
    if (!ok) return;
    const left = await signOut().catch(() => false);
    toast(t(left ? "account.signed_out" : "account.not_sent"), { tone: left ? "info" : "bad", ms: left ? 2800 : 6000 });
  }

  async function remove(): Promise<void> {
    const ok = await askConfirm({ title: t("account.delete_title"), text: t("account.delete_text"), confirm: t("account.delete_confirm"), cancel: t("common.cancel"), danger: true });
    if (!ok) return;
    try {
      await deleteAccount();
      toast(t("account.deleted"));
    } catch {
      toast(t("account.error"), { tone: "bad" });
    }
  }

  const themes: { id: Theme; label: string }[] = $derived([
    { id: "auto", label: t("theme.auto") },
    { id: "light", label: t("theme.light") },
    { id: "dark", label: t("theme.dark") },
  ]);
  function themeKey(event: KeyboardEvent): void {
    const keys = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const at = themes.findIndex((theme) => theme.id === appearance.theme);
    const last = themes.length - 1;
    const next = event.key === "Home" ? 0 : event.key === "End" ? last : event.key === "ArrowRight" || event.key === "ArrowDown" ? (at + 1) % themes.length : (at + last) % themes.length;
    setTheme(themes[next].id);
    const group = event.currentTarget as HTMLElement;
    requestAnimationFrame(() => group.querySelectorAll<HTMLButtonElement>("[role=radio]")[next]?.focus());
  }

  const syncText = $derived(session.sync === "syncing" ? t("account.syncing") : session.sync === "synced" ? t("account.synced") : session.sync === "error" ? t("account.sync_error") : "");
</script>

<div class="page">
  <header class="head">
    <h1 class="title">{t("tab.me")}</h1>
  </header>

  <div class="board">
    <div class="column">
      <section class="block" aria-label={t("streak.title")}>
        <dl class="figures">
          <div><dt>{t("me.streak", { n: days })}</dt><dd class="display num">{formatNumber(days)}</dd></div>
          <div><dt>{t("me.best_streak")}</dt><dd class="display num">{formatNumber(best)}</dd></div>
          <div><dt>{t("me.printed", { n: printed })}</dt><dd class="display num">{formatNumber(printed)}</dd></div>
        </dl>
        {#if !days}<p class="muted">{t("me.empty")}</p>{/if}
      </section>

      {#if played}
        <section class="block" aria-labelledby="games-title">
          <h2 id="games-title" class="section-title">{t("me.games")}</h2>
          <ul class="rows">
            {#each games as game (game.id)}
              <li class="row static">
                <i class="ink {game.ink}" aria-hidden="true"></i>
                <span class="label">{t(`mini.${game.id}.name`)}</span>
                <span class="value num">
                  {#if game.total}{t("mini.score", { n: game.n, total: game.total })}{/if}
                  {#if game.record}<br />{t("me.record", { n: game.record })}{/if}
                </span>
              </li>
            {/each}
          </ul>
        </section>
      {/if}

      {#each eye as { title, good, list } (title)}
        <section class="block" aria-label={t(title)}>
          <h2 class="section-title">{t(title)}</h2>
          <ul class="rows">
            {#each list as e (e.code)}
              <li class="row static"><Avatar artist={people[e.code]} size={34} /><span class="label">{people[e.code].name}</span><b class="num" class:good>{t("me.percent", { n: Math.round(100 * e.rate) })}</b></li>
            {/each}
          </ul>
        </section>
      {/each}
    </div>

    <div class="column">
    <section class="block account" aria-labelledby="account-title">
      <h2 id="account-title" class="section-title">{t(user ? "account.title" : "account.save")}</h2>
      {#if user}
        <div class="card">
          <span class="initial display" aria-hidden="true">{pseudoOf(user).charAt(0).toLocaleUpperCase()}</span>
          <div class="who">
            <p class="name">{pseudoOf(user)}</p>
            <p class="sync" role="status">
              {#if session.sync === "error"}<CloudOff size={15} strokeWidth={2.4} aria-hidden="true" />{:else}<Cloud size={15} strokeWidth={2.4} aria-hidden="true" />{/if}
              {syncText || t("account.synced")}
            </p>
          </div>
          {#if session.sync === "error"}
            <button class="icon" type="button" onclick={() => sync()} aria-label={t("account.retry_sync")} title={t("account.retry_sync")}>
              <RefreshCw size={18} strokeWidth={2.4} aria-hidden="true" />
            </button>
          {/if}
        </div>
        <div class="buttons">
          <Button variant="outline" icon={LogOut} onclick={leave}>{t("account.sign_out")}</Button>
        </div>
        <button class="delete" type="button" onclick={remove}>{t("account.delete")}</button>
      {:else if pending || open === null}
        <p class="muted">{t("account.local_only")}</p>
      {:else if open}
        <p class="pitch">{t("account.pitch")}</p>
        <form class="form" onsubmit={submit} novalidate>
          <div class="fields">
            <label class="field">
              <span>{t("account.pseudo")}</span>
              <input bind:value={pseudo} name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required minlength="3" maxlength="20" />
            </label>
            <label class="field">
              <span>{t("account.password")}</span>
              <input bind:value={password} name="password" type="password" autocomplete={creating ? "new-password" : "current-password"} required minlength={PASSWORD_MIN} />
            </label>
          </div>
          {#if note}<p class="note" role="alert">{note}</p>{/if}
          <div class="buttons">
            <Button type="submit" variant="primary" value="up" busy={busy && creating}>{t("account.sign_up")}</Button>
            <Button type="submit" variant="outline" value="in" busy={busy && !creating}>{t("account.sign_in")}</Button>
          </div>
          <p class="muted small">{t("account.rules", { n: PASSWORD_MIN })}</p>
        </form>
      {:else}
        <p class="muted">{t("account.local_only")} {t("account.unavailable")}</p>
      {/if}
    </section>

    <section class="block" aria-labelledby="settings-title">
      <h2 id="settings-title" class="section-title">{t("settings.title")}</h2>
      <ul class="rows">
        <li>
          <button class="row" type="button" onclick={() => (languages = true)}>
            <Globe size={20} strokeWidth={2.25} aria-hidden="true" />
            <span class="label">{t("lang.title")}</span>
            <span class="value">{langName()}</span>
            <ChevronRight size={20} strokeWidth={2.25} aria-hidden="true" />
          </button>
        </li>
        <li class="row static">
          <SunMoon size={20} strokeWidth={2.25} aria-hidden="true" />
          <span class="label">{t("settings.theme")}</span>
          <!-- Groupe de boutons radio : un seul arrêt au clavier, les flèches changent de choix. -->
          <div class="segmented" role="radiogroup" aria-label={t("settings.theme")} tabindex="-1" onkeydown={themeKey}>
            {#each themes as theme (theme.id)}
              {@const on = appearance.theme === theme.id}
              <button type="button" role="radio" aria-checked={on} tabindex={on ? 0 : -1} class:on onclick={() => setTheme(theme.id)}>{theme.label}</button>
            {/each}
          </div>
        </li>
        <li>
          <a class="row" href="#/aide">
            <CircleHelp size={20} strokeWidth={2.25} aria-hidden="true" />
            <span class="label">{t("nav.help")}</span>
            <ChevronRight size={20} strokeWidth={2.25} aria-hidden="true" />
          </a>
        </li>
      </ul>
    </section>
    </div>
  </div>
</div>

<LanguageSheet bind:open={languages} />

<style>
  .page {
    width: 100%;
    max-width: 680px;
    margin: 0 auto;
    padding: var(--page-top) var(--gutter) 0;
  }
  .head {
    padding-bottom: 14px;
    border-bottom: 3px solid var(--ink);
  }
  .title {
    font-family: var(--f-display);
    font-size: clamp(40px, 9vw, 64px);
    font-weight: 800;
    line-height: 0.95;
  }
  .block {
    margin-top: 28px;
  }
  /* Grand écran : toute la largeur de la page, le compte d'un côté, les réglages et les
     liens de l'autre. */
  @media (min-width: 760px) {
    .page {
      max-width: calc(var(--page-max) + 2 * var(--gutter));
    }
    .board {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      column-gap: 48px;
      align-items: start;
    }
    .block {
      min-width: 0;
    }
    .account {
      container-type: inline-size;
    }
    .pitch,
    .muted {
      max-width: 52ch;
    }
  }
  /* Pseudo et mot de passe côte à côte dès que le bloc du compte est assez large. */
  @container (min-width: 520px) {
    .fields {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      column-gap: 16px;
    }
  }
  .figures {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    border-bottom: var(--line) solid var(--ink);
  }
  .figures > div {
    display: flex;
    flex-direction: column-reverse;
    justify-content: flex-end;
    gap: 2px;
    padding: 0 12px 12px;
    border-left: var(--line) solid var(--rule);
  }
  .figures > div:first-child {
    padding-left: 0;
    border-left: 0;
  }
  dd {
    font-size: 48px;
    line-height: 0.95;
  }
  dt {
    color: var(--ink-2);
    font-size: 14px;
    font-weight: 700;
    line-height: 1.25;
  }
  .ink {
    flex: none;
    width: 18px;
    height: 18px;
    border: 2px solid var(--ink);
    border-radius: 50%;
  }
  .k {
    background: var(--print-k);
  }
  .c {
    background: var(--print-c);
  }
  .m {
    background: var(--print-m);
  }
  .y {
    background: var(--print-y);
  }
  .row b {
    font-family: var(--f-display);
    font-size: 22px;
    font-weight: 800;
  }
  .row .good {
    color: var(--blue);
  }
  .section-title {
    margin-bottom: 12px;
    font-family: var(--f-display);
    font-size: 28px;
    font-weight: 800;
    line-height: 1;
  }
  /* Le compte n'a pas de liste sous son titre : il prend lui-même le filet d'encre des autres rubriques. */
  .account .section-title {
    padding-bottom: 12px;
    border-bottom: var(--line) solid var(--ink);
    margin-bottom: 14px;
  }
  .card {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 14px;
    border: var(--frame) solid var(--ink);
    border-radius: var(--r-box);
    background: var(--surface);
  }
  .initial {
    display: grid;
    place-items: center;
    flex: none;
    width: 52px;
    height: 52px;
    border: var(--frame) solid var(--ink);
    border-radius: 50%;
    background: var(--yellow);
    color: var(--on-yellow);
    font-size: 30px;
  }
  .who {
    flex: 1;
    min-width: 0;
  }
  .name {
    font-weight: 800;
    font-size: 19px;
  }
  .sync {
    display: flex;
    align-items: flex-start;
    gap: 6px;
    color: var(--ink-2);
    font-size: 14px;
  }
  /* L'icône garde sa taille, alignée sur la première ligne, même quand le texte en prend plusieurs. */
  .sync > :global(svg) {
    flex: none;
    margin-top: 3px;
  }
  .icon {
    display: grid;
    place-items: center;
    flex: none;
    width: 44px;
    height: 44px;
    border: var(--line) solid var(--ink);
    border-radius: 50%;
  }
  .muted {
    margin-top: 10px;
    color: var(--ink-2);
    font-size: 15px;
    line-height: 1.4;
  }
  .small {
    font-size: 13px;
  }
  .pitch {
    color: var(--ink-2);
    font-size: 16px;
    line-height: 1.4;
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 14px;
  }
  /* Supprimer le compte : un simple lien sous la déconnexion, à l'écart sans attirer l'œil. */
  .delete {
    display: block;
    min-height: 44px;
    margin-top: 6px;
    padding: 0;
    color: var(--ink-2);
    font-weight: 700;
    font-size: 14px;
    text-decoration: underline;
    text-underline-offset: 3px;
    text-decoration-thickness: 1px;
  }
  @media (hover: hover) {
    .delete:hover {
      color: var(--red);
    }
  }
  .form {
    margin-top: 14px;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-bottom: 12px;
    font-weight: 800;
    font-size: 14px;
  }
  .field input {
    height: 48px;
    padding: 0 14px;
    border: var(--line) solid var(--ink);
    border-radius: var(--r-ctl);
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    font-weight: 500;
    font-size: 17px;
  }
  .field input:focus-visible {
    outline: 3px solid var(--blue);
    outline-offset: 1px;
  }
  .note {
    color: var(--red);
    font-weight: 700;
    font-size: 15px;
  }
  .rows {
    border-top: var(--line) solid var(--ink);
  }
  .row {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 56px;
    padding: 8px 2px;
    border-bottom: var(--line) solid var(--rule);
    color: var(--ink);
    text-align: left;
    text-decoration: none;
    font-size: 16px;
    transition: background-color var(--d-state) var(--ease-out);
  }
  @media (hover: hover) {
    a.row:hover,
    button.row:hover {
      background: var(--paper-2);
    }
  }
  .row.static {
    flex-wrap: wrap;
  }
  .label {
    flex: 1;
    font-weight: 700;
  }
  .value {
    color: var(--ink-2);
    font-size: 15px;
    line-height: 1.35;
    text-align: right;
  }
  .row > :global(svg:last-child) {
    color: var(--ink-3);
  }
  /* À droite comme la valeur de la langue, même passé à la ligne sur petit écran. */
  .segmented {
    display: inline-flex;
    margin-left: auto;
    padding: 3px;
    border: var(--line) solid var(--ink);
    border-radius: var(--r-pill);
    background: var(--surface);
  }
  .segmented button {
    height: 40px;
    padding: 0 12px;
    border-radius: var(--r-pill);
    font-weight: 800;
    font-size: 14px;
    transition:
      background-color var(--d-state) var(--ease-out),
      color var(--d-state) var(--ease-out);
  }
  .segmented button.on {
    background: var(--ink);
    color: var(--paper);
  }
</style>
