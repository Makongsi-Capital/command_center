<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    title,
    description = '',
    actions,
    children,
    padded = true,
    class: className = '',
  }: {
    title?: string;
    description?: string;
    actions?: Snippet;
    children: Snippet;
    padded?: boolean;
    class?: string;
  } = $props();
</script>

<section
  class="overflow-hidden rounded-box {className} border border-base-300 bg-base-100 shadow-[0_1px_2px_rgba(23,50,60,0.04)]"
>
  {#if title}
    <header
      class="flex flex-wrap items-center justify-between gap-3 border-b border-base-300/70 px-4 py-3 md:px-5"
    >
      <div>
        <h2 class="text-base font-bold">{title}</h2>
        {#if description}
          <p class="mt-0.5 text-xs text-base-content/60">{description}</p>
        {/if}
      </div>
      {#if actions}
        <div class="flex items-center gap-2">{@render actions()}</div>
      {/if}
    </header>
  {/if}
  <div class={padded ? 'p-4 md:p-5' : ''}>
    {@render children()}
  </div>
</section>
