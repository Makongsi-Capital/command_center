<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    title,
    description = '',
    eyebrow = '',
    actions,
  }: {
    title: string;
    description?: string;
    eyebrow?: string;
    actions?: Snippet;
  } = $props();
</script>

<header class="mb-6 flex flex-wrap items-end justify-between gap-4">
  <div class="max-w-3xl">
    {#if eyebrow}
      <p class="mb-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-base-content/55">
        {eyebrow}
      </p>
    {/if}
    <h1 class="text-2xl font-extrabold md:text-3xl">{title}</h1>
    {#if description}
      <p class="mt-1.5 text-sm text-base-content/65">{description}</p>
    {/if}
  </div>
  {#if actions}
    <div class="flex flex-wrap items-center gap-2">
      {@render actions()}
    </div>
  {/if}
</header>
