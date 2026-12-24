<script lang="ts">
  // « Une erreur, une idée ? » : un message sans compte, publié sur GitHub.
  import Sheet from "../ui/Sheet.svelte";
  import Button from "../ui/Button.svelte";
  import Rich from "../ui/Rich.svelte";
  import { onGithub, sendReport, type ReportKind } from "../lib/report";
  import { GITHUB } from "../lib/links";
  import { t } from "../lib/i18n.svelte";

  let { open = $bindable(false) }: { open: boolean } = $props();
  const KINDS: ReportKind[] = ["bug", "idea"];
  // Le texte survit à la fermeture : on peut aller vérifier avant d'envoyer.
  let kind = $state<ReportKind>("bug");
  let text = $state("");
  let website = $state("");
  let status = $state<"writing" | "sending" | "failed" | "sent">("writing");
  let url = $state<string | null>(null);
  const ready = $derived(text.trim().length >= 3 && status !== "sending");

  async function submit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (!ready) return;
    status = "sending";
    try {
      url = await sendReport(kind, text.trim(), website);
      text = "";
      status = "sent";
    } catch {
      status = "failed";
    }
  }
</script>

<Sheet bind:open title={t("report.title")} onclose={() => status !== "sending" && (status = "writing")}>
  {#if status === "sent"}
    <div class="done" role="status">
      <p>{t("report.thanks")}</p>
      {#if url}<p><a href={url} target="_blank" rel="noopener">{t("report.see")}</a></p>{/if}
      <Button variant="primary" block onclick={() => (open = false)}>{t("common.close")}</Button>
    </div>
  {:else}
    <form onsubmit={submit}>
      <div class="kinds" role="radiogroup" aria-label={t("report.title")}>
        {#each KINDS as k (k)}
          <label class:on={kind === k}><input type="radio" name="kind" value={k} bind:group={kind} />{t(k === "bug" ? "report.bug" : "report.idea")}</label>
        {/each}
      </div>
      <textarea rows="5" maxlength="2000" required bind:value={text} aria-label={t("report.message")} placeholder={t(kind === "bug" ? "report.ask_bug" : "report.ask_idea")}></textarea>
      <!-- Champ piège : invisible, un robot le remplit. -->
      <input class="trap" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" bind:value={website} />
      <p class="note"><Rich key="report.public">{#snippet link()}<a href="{GITHUB}/issues" target="_blank" rel="noopener">GitHub</a>{/snippet}</Rich></p>
      {#if status === "failed"}
        <p class="failed" role="alert"><Rich key="report.failed">{#snippet link()}<a href={onGithub(text)} target="_blank" rel="noopener">GitHub</a>{/snippet}</Rich></p>
      {/if}
      <Button type="submit" variant="primary" size="lg" block busy={status === "sending"} disabled={!ready}>{t("report.send")}</Button>
    </form>
  {/if}
</Sheet>

<style>
  form,
  .done {
    position: relative;
    display: grid;
    gap: 14px;
  }
  .kinds {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  label {
    position: relative;
    display: grid;
    place-items: center;
    min-height: 48px;
    padding: 6px 10px;
    border: var(--line) solid var(--ink);
    border-radius: var(--r-ctl);
    background: var(--surface);
    font-weight: 700;
    text-align: center;
    cursor: pointer;
  }
  .on {
    background: var(--yellow);
    color: var(--on-yellow);
  }
  label input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
  }
  label:focus-within {
    outline: 3px solid var(--blue);
    outline-offset: 2px;
  }
  textarea {
    width: 100%;
    min-height: 130px;
    padding: 12px;
    border: var(--line) solid var(--ink);
    border-radius: var(--r-ctl);
    background: var(--surface);
    color: var(--ink);
    /* 16 px au moins : en dessous, l'iPhone zoome sur le champ. */
    font: inherit;
    font-size: 17px;
    line-height: 1.4;
    resize: vertical;
  }
  textarea::placeholder {
    color: var(--ink-3);
  }
  .trap {
    position: absolute;
    left: -9999px;
  }
  .note {
    color: var(--ink-2);
    font-size: 14px;
    line-height: 1.45;
  }
  .failed {
    font-weight: 700;
  }
  a {
    color: var(--ink);
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
</style>
