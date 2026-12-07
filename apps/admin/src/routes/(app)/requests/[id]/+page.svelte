<script lang="ts">
  import DemoNotice from '#lib/components/DemoNotice.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import PageHeader from '#lib/components/PageHeader.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import StatCard from '#lib/components/StatCard.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import { formatDate, formatDateTime, formatIdr, relativeTime } from '#lib/utils/format.ts';

  let { data } = $props();

  const request = $derived(data.request);
  const orderedEvents = $derived(
    [...request.events].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    ),
  );
</script>

<svelte:head>
  <title>{request.number} · MAW Command Center</title>
</svelte:head>

<a
  class="mb-4 inline-flex items-center gap-1.5 text-xs text-base-content/55 hover:text-primary"
  href="/requests"
>
  <Icon icon="lucide:arrow-left" size={14} />
  Semua request
</a>

<PageHeader
  eyebrow="Detail request"
  title={request.title}
  description={`${request.number} · ${request.type}`}
>
  {#snippet actions()}
    <StatusBadge status={request.status} />
    <StatusBadge status={request.priority} />
  {/snippet}
</PageHeader>

<DemoNotice demo={data.demo} error={data.error} />

<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
  <StatCard
    label="Nilai request"
    value={request.value === null ? '—' : formatIdr(request.value)}
    hint="estimasi"
    icon="lucide:banknote"
  />
  <StatCard label="PIC" value={request.owner} hint="penanggung jawab" icon="lucide:user-round" />
  <StatCard
    label="Jatuh tempo"
    value={formatDate(request.due_date)}
    hint="WITA"
    icon="lucide:calendar"
    tone={new Date(request.due_date).getTime() < Date.now() ? 'critical' : 'default'}
  />
  <StatCard
    label="Diperbarui"
    value={relativeTime(request.updated_at)}
    hint={formatDateTime(request.updated_at)}
    icon="lucide:history"
  />
</div>

<div class="mt-5 grid gap-5 xl:grid-cols-3">
  <Panel class="xl:col-span-2" title="Timeline" description="Urutan perubahan status request.">
    <ol class="relative space-y-5 border-l border-base-300 pl-5">
      {#each orderedEvents as event}
        <li class="relative">
          <span
            class="absolute -left-[27px] top-1 grid size-3.5 place-items-center rounded-full border-2 border-base-100 bg-primary"
          ></span>
          <div class="flex flex-wrap items-center gap-2">
            <StatusBadge status={event.status} />
            <span class="text-[11px] text-base-content/45">{relativeTime(event.created_at)}</span>
          </div>
          <p class="mt-1.5 text-[13px]">{event.note}</p>
          <p class="mt-1 text-[11px] text-base-content/45">
            {event.actor} · {formatDateTime(event.created_at)}
          </p>
        </li>
      {/each}
    </ol>
  </Panel>

  <div class="space-y-5">
    <Panel title="Rute & metadata">
      <dl class="space-y-3 text-[12.5px]">
        <div class="flex items-center justify-between gap-3">
          <dt class="text-base-content/55">Dari unit</dt>
          <dd class="font-semibold">{request.from_unit}</dd>
        </div>
        <div class="flex items-center justify-between gap-3">
          <dt class="text-base-content/55">Ke unit</dt>
          <dd class="font-semibold">{request.to_unit}</dd>
        </div>
        <div class="flex items-center justify-between gap-3">
          <dt class="text-base-content/55">Jenis</dt>
          <dd><span class="badge badge-sm badge-ghost">{request.type}</span></dd>
        </div>
        <div class="flex items-center justify-between gap-3">
          <dt class="text-base-content/55">Status</dt>
          <dd><StatusBadge status={request.status} /></dd>
        </div>
        <div class="flex items-center justify-between gap-3">
          <dt class="text-base-content/55">Request ID</dt>
          <dd class="font-mono text-[11px]">{request.id}</dd>
        </div>
      </dl>
    </Panel>

    <Panel title="Aksi">
      <div class="space-y-2">
        <button
          type="button"
          class="btn btn-primary btn-sm w-full"
          disabled
          title="Tersedia setelah cc-api aktif"
        >
          Ubah status
        </button>
        <button
          type="button"
          class="btn btn-outline btn-sm w-full"
          disabled
          title="Tersedia setelah cc-api aktif"
        >
          Tambah komentar
        </button>
      </div>
      <p class="mt-3 text-[11px] text-base-content/45">
        Transisi status mengikuti state machine; lompatan status ditolak server.
      </p>
    </Panel>
  </div>
</div>
