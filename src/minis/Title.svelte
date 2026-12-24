<script lang="ts">
  // Le bon titre : la planche sans son bandeau, et quatre titres. À la réponse, la planche se montre
  // en entier : le vrai titre est écrit dessus.
  import Choices from "./Choices.svelte";
  import Plate from "../ui/Plate.svelte";
  import { UNTITLED } from "../lib/view";
  import type { TitleRound } from "../lib/minis";
  import type { Caption } from "../lib/slides";
  import { t } from "../lib/i18n.svelte";

  interface Props {
    round: TitleRound;
    caption: Caption;
    chosen: number | null;
    ready: boolean;
    onready: () => void;
    onanswer: (choice: number, correct: boolean) => void;
    onfail: () => void;
    onzoom: () => void;
  }
  let { round, caption, chosen, ready, onready, onanswer, onfail, onzoom }: Props = $props();
  const page = $derived(caption(round.item, round.options[round.answer][1]));
  const answered = $derived(chosen !== null);
</script>

<Choices label={t("mini.title.rule")} options={round.options.map((option) => option[1])} answer={round.answer} {chosen} {ready} {onanswer} {onzoom}>
  {#snippet plate()}
    <Plate image={page.image} revealed={answered} fit="contain" zone={UNTITLED} {onready} onfail={() => {
      onready();
      onfail();
    }} />
  {/snippet}
  {#snippet after()}<p class="explain"><b>{page.name}</b>, {page.year}</p>{/snippet}
</Choices>

<style>
  .explain {
    font-size: 15px;
  }
</style>
