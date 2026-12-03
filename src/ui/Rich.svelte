<script lang="ts">
  // Texte traduit mêlé d'éléments : <Rich key="about.source_text">{#snippet inducks()}<a …>Inducks</a>{/snippet}</Rich>
  import type { Snippet } from "svelte";
  import { parts, type Vars } from "../lib/i18n.svelte";

  let { key, vars = {}, ...slots }: { key: string; vars?: Vars } & Record<string, Snippet | unknown> = $props();
</script>

{#each parts(key, vars) as part, i (i)}{#if "text" in part}{part.text}{:else if typeof slots[part.slot] === "function"}{@render (slots[part.slot] as Snippet)()}{/if}{/each}
