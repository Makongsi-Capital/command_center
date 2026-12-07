<script lang="ts">
  import Icon from './Icon.svelte';
  import type { IconName } from '#lib/icons.ts';

  let {
    label,
    value,
    hint,
    icon,
    tone = 'default',
    trend,
  }: {
    label: string;
    value: string;
    hint?: string;
    icon: IconName;
    tone?: 'default' | 'positive' | 'warning' | 'critical';
    trend?: string;
  } = $props();

  const toneClass: Record<string, string> = {
    default: 'bg-primary/10 text-primary',
    positive: 'bg-success/10 text-success',
    warning: 'bg-warning/10 text-warning',
    critical: 'bg-error/10 text-error',
  };
</script>

<article
  class="rounded-box border border-base-300 bg-base-100 p-4 shadow-[0_1px_2px_rgba(23,50,60,0.04)]"
>
  <div class="flex items-start justify-between gap-3">
    <p class="text-xs font-semibold uppercase tracking-[0.08em] text-base-content/55">{label}</p>
    <span class="grid size-9 place-items-center rounded-field {toneClass[tone]}">
      <Icon {icon} size={17} />
    </span>
  </div>
  <p class="mt-2 font-display text-2xl font-extrabold tracking-tight">{value}</p>
  <div class="mt-1 flex items-center gap-2 text-xs text-base-content/55">
    {#if trend}
      <span class="font-semibold text-success">{trend}</span>
    {/if}
    {#if hint}<span>{hint}</span>{/if}
  </div>
</article>
