<script lang="ts">
  import DemoNotice from '#lib/components/DemoNotice.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import type { IconName } from '#lib/icons.ts';
  import PageHeader from '#lib/components/PageHeader.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import StatCard from '#lib/components/StatCard.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Table from '#lib/components/Table.svelte';
  import { formatDateTime, formatIdr, formatNumber, relativeTime } from '#lib/utils/format.ts';

  let { data } = $props();

  const summary = $derived(data.summary.data);
  const requests = $derived(
    [...data.requests.data]
      .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
      .slice(0, 5),
  );
  const demo = $derived(data.summary.demo || data.requests.demo);
  const error = $derived(data.summary.error ?? data.requests.error);

  const connected = $derived(
    summary.units.filter((unit) => unit.status === 'ACTIVE' || unit.status === 'CONFORMANT').length,
  );
  const stale = $derived(summary.units.filter((unit) => unit.stale_since).length);
  const integrationReadiness = $derived(
    Math.round((connected / Math.max(summary.units.length, 1)) * 100),
  );

  const severityIcon: Record<string, IconName> = {
    critical: 'lucide:circle-alert',
    warning: 'lucide:triangle-alert',
    info: 'lucide:info',
  };

  const severityColor: Record<string, string> = {
    critical: 'text-error bg-error/10',
    warning: 'text-warning bg-warning/10',
    info: 'text-info bg-info/10',
  };

  const reload = (): void => location.reload();
</script>

<svelte:head>
  <title>Dashboard · MAW Command Center</title>
</svelte:head>

<PageHeader
  eyebrow="Konsolidasi grup"
  title="Ringkasan grup"
  description={`Data per ${formatDateTime(summary.generated_at)} WITA. Angka operasional dibaca dari API unit.`}
>
  {#snippet actions()}
    <button type="button" class="btn btn-outline btn-sm" onclick={reload}>
      <Icon icon="lucide:refresh-cw" size={15} />
      Muat ulang
    </button>
  {/snippet}
</PageHeader>

<DemoNotice {demo} {error} />

<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
  <StatCard
    label="Pendapatan eksternal"
    value={formatIdr(summary.external_revenue)}
    hint="di luar transaksi antar unit"
    icon="lucide:trending-up"
    tone="positive"
  />
  <StatCard
    label="Kas & setara kas"
    value={formatIdr(summary.cash)}
    hint="posisi konsolidasi"
    icon="lucide:banknote"
  />
  <StatCard
    label="Piutang usaha"
    value={formatIdr(summary.receivables)}
    hint={`utang ${formatIdr(summary.payables)}`}
    icon="lucide:receipt"
    tone="warning"
  />
  <StatCard
    label="Proyek aktif"
    value={formatNumber(summary.active_projects)}
    hint={`${summary.open_requests} request terbuka`}
    icon="lucide:folder-kanban"
  />
</div>

<div class="mt-5 grid gap-5 xl:grid-cols-3">
  <div class="space-y-5 xl:col-span-2">
    <Panel
      title="Kesehatan unit"
      description="Status koneksi, kesegaran data, dan kontribusi pendapatan."
      padded={false}
    >
      <Table>
        <thead>
          <tr>
            <th>Unit</th>
            <th>Status</th>
            <th class="text-right">Pendapatan</th>
            <th class="text-right">Proyek</th>
            <th>Terakhir sinkron</th>
          </tr>
        </thead>
        <tbody>
          {#each summary.units as unit}
            <tr>
              <td>
                <a
                  class="font-semibold text-primary hover:underline"
                  href={`/units/${unit.unit_code}`}
                >
                  {unit.unit_name}
                </a>
                <p class="text-[11px] uppercase tracking-[0.08em] text-base-content/45">
                  {unit.unit_code.replaceAll('_', ' ')}
                </p>
              </td>
              <td>
                <StatusBadge status={unit.status} />
                {#if unit.stale_since}
                  <span class="mt-1 block text-[10.5px] text-warning">
                    stale {relativeTime(unit.stale_since)}
                  </span>
                {/if}
              </td>
              <td class="text-right tabular-nums">{formatIdr(unit.revenue)}</td>
              <td class="text-right tabular-nums">{unit.active_projects}</td>
              <td class="whitespace-nowrap text-xs text-base-content/60">
                {relativeTime(unit.last_synced_at)}
              </td>
            </tr>
          {/each}
        </tbody>
      </Table>
    </Panel>

    <Panel
      title="Request lintas unit terbaru"
      description="Perubahan status terakhir dari workflow lintas unit."
      padded={false}
    >
      <Table>
        <thead>
          <tr>
            <th>Request</th>
            <th>Rute</th>
            <th>Status</th>
            <th class="text-right">Diperbarui</th>
          </tr>
        </thead>
        <tbody>
          {#each requests as request}
            <tr>
              <td>
                <a
                  class="font-semibold text-primary hover:underline"
                  href={`/requests/${request.id}`}
                >
                  {request.number}
                </a>
                <p class="max-w-64 truncate text-xs text-base-content/60">{request.title}</p>
              </td>
              <td class="whitespace-nowrap text-xs">
                {request.from_unit} <span class="text-base-content/35">→</span>
                {request.to_unit}
              </td>
              <td><StatusBadge status={request.status} /></td>
              <td class="whitespace-nowrap text-right text-xs text-base-content/55">
                {relativeTime(request.updated_at)}
              </td>
            </tr>
          {/each}
        </tbody>
      </Table>
    </Panel>
  </div>

  <div class="space-y-5">
    <Panel title="Perlu perhatian" description={`${summary.alerts.length} sinyal terbuka`}>
      <ul class="space-y-3">
        {#each summary.alerts as alert}
          <li class="flex gap-3">
            <span
              class="mt-0.5 grid size-8 shrink-0 place-items-center rounded-field {severityColor[
                alert.severity
              ]}"
            >
              <Icon icon={severityIcon[alert.severity]} size={16} />
            </span>
            <div class="min-w-0">
              <p class="text-[13px] font-semibold leading-snug">{alert.title}</p>
              <p class="mt-0.5 text-[11.5px] leading-snug text-base-content/55">{alert.detail}</p>
              <p class="mt-1 text-[10.5px] uppercase tracking-[0.08em] text-base-content/40">
                {alert.unit_code ?? 'GROUP'} · {relativeTime(alert.created_at)}
              </p>
            </div>
          </li>
        {/each}
      </ul>
    </Panel>

    <Panel title="Kesiapan integrasi" description="Unit dengan koneksi aktif dan data segar.">
      <div class="flex items-end justify-between">
        <p class="font-display text-3xl font-extrabold">{integrationReadiness}%</p>
        <p class="text-xs text-base-content/55">
          {connected}/{summary.units.length} unit terhubung
        </p>
      </div>
      <div class="mt-2 h-2 overflow-hidden rounded-full bg-base-200">
        <div class="h-full rounded-full bg-primary" style={`width:${integrationReadiness}%`}></div>
      </div>

      <dl class="mt-4 space-y-2 text-[12.5px]">
        <div class="flex items-center justify-between">
          <dt class="text-base-content/60">Data stale</dt>
          <dd class="font-semibold {stale > 0 ? 'text-warning' : 'text-success'}">{stale} unit</dd>
        </div>
        <div class="flex items-center justify-between">
          <dt class="text-base-content/60">Request terbuka</dt>
          <dd class="font-semibold">{summary.open_requests}</dd>
        </div>
        <div class="flex items-center justify-between">
          <dt class="text-base-content/60">Pendapatan antar unit</dt>
          <dd class="font-semibold">{formatIdr(summary.intercompany_revenue)}</dd>
        </div>
      </dl>

      <a class="btn btn-outline btn-sm mt-4 w-full" href="/settings/integrations">
        <Icon icon="lucide:plug" size={15} />
        Kelola integrasi
      </a>
    </Panel>
  </div>
</div>
