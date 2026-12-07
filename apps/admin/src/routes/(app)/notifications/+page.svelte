<script lang="ts">
  import DemoNotice from '#lib/components/DemoNotice.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import type { IconName } from '#lib/icons.ts';
  import PageHeader from '#lib/components/PageHeader.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import { relativeTime } from '#lib/utils/format.ts';

  let { data } = $props();

  const notifications = $derived(
    [...data.notifications.data].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    ),
  );
  const unread = $derived(notifications.filter((notification) => !notification.read_at));

  const iconMap: Record<string, IconName> = {
    'integration.error': 'lucide:plug-zap',
    'request.updated': 'lucide:inbox',
    'kpi.verify': 'lucide:target',
    'finance.intercompany': 'lucide:arrow-left-right',
    'unit.stale': 'lucide:clock-alert',
  };
</script>

<svelte:head>
  <title>Notifikasi · MAW Command Center</title>
</svelte:head>

<PageHeader
  eyebrow="Kotak masuk"
  title="Notifikasi"
  description={`${unread.length} belum dibaca dari ${notifications.length} notifikasi.`}
>
  {#snippet actions()}
    <button
      type="button"
      class="btn btn-outline btn-sm"
      disabled
      title="Tersedia setelah cc-api aktif"
    >
      <Icon icon="lucide:check-check" size={15} />
      Tandai semua dibaca
    </button>
  {/snippet}
</PageHeader>

<DemoNotice demo={data.notifications.demo} error={data.notifications.error} />

<Panel padded={false}>
  <ul class="divide-y divide-base-300">
    {#each notifications as notification}
      <li class="flex gap-3 px-4 py-3.5 md:px-5 {notification.read_at ? '' : 'bg-primary/[0.035]'}">
        <span
          class="mt-0.5 grid size-9 shrink-0 place-items-center rounded-field {notification.read_at
            ? 'bg-base-200 text-base-content/50'
            : 'bg-primary/10 text-primary'}"
        >
          <Icon icon={iconMap[notification.type] ?? 'lucide:bell'} size={17} />
        </span>
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            <p class="text-[13px] font-semibold">{notification.title}</p>
            {#if !notification.read_at}
              <span class="size-1.5 rounded-full bg-primary" aria-label="Belum dibaca"></span>
            {/if}
            <StatusBadge status={notification.priority} />
          </div>
          <p class="mt-0.5 text-[12px] text-base-content/60">{notification.body}</p>
          <div
            class="mt-1 flex items-center gap-3 text-[10.5px] uppercase tracking-[0.08em] text-base-content/40"
          >
            <span>{notification.type}</span>
            <span>{relativeTime(notification.created_at)}</span>
          </div>
        </div>
        {#if notification.link}
          <a class="btn btn-ghost btn-xs self-center" href={notification.link}>
            Buka
            <Icon icon="lucide:arrow-up-right" size={13} />
          </a>
        {/if}
      </li>
    {:else}
      <li>
        <EmptyState
          icon="lucide:bell-off"
          title="Tidak ada notifikasi"
          description="Notifikasi baru akan muncul di sini."
        />
      </li>
    {/each}
  </ul>
</Panel>
