<script lang="ts">
  import Icon from './Icon.svelte';
  import type { IconName } from '#lib/icons.ts';

  let {
    icon = 'lucide:inbox',
    title,
    description = '',
    actionLabel,
    actionHref,
  }: {
    icon?: IconName;
    title: string;
    description?: string;
    actionLabel?: string;
    actionHref?: string;
  } = $props();
</script>

<div class="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
  <span class="grid size-12 place-items-center rounded-full bg-base-200 text-base-content/50">
    <Icon {icon} size={22} />
  </span>
  <div>
    <p class="font-semibold">{title}</p>
    {#if description}
      <p class="mx-auto mt-1 max-w-sm text-sm text-base-content/60">{description}</p>
    {/if}
  </div>
  {#if actionLabel && actionHref}
    <a class="btn btn-primary btn-sm" href={actionHref}>{actionLabel}</a>
  {/if}
</div>
