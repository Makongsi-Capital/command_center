<script lang="ts">
  import DemoNotice from '#lib/components/DemoNotice.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import PageHeader from '#lib/components/PageHeader.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import StatCard from '#lib/components/StatCard.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Table from '#lib/components/Table.svelte';
  import { formatIdr, formatNumber, formatPercent, relativeTime } from '#lib/utils/format.ts';

  let { data } = $props();

  const unit = $derived(data.unit);
  const integration = $derived(data.integration);
  const finance = $derived(data.finance);
  const margin = $derived(
    finance && finance.revenue > 0 ? ((finance.revenue - finance.cost) / finance.revenue) * 100 : 0,
  );
</script>

<svelte:head>
  <title>{unit.name} · MAW Command Center</title>
</svelte:head>

<a
  class="mb-4 inline-flex items-center gap-1.5 text-xs text-base-content/55 hover:text-primary"
  href="/units"
>
  <Icon icon="lucide:arrow-left" size={14} />
  Semua unit
</a>

<PageHeader
  eyebrow={`Registry unit · ${unit.code}`}
  title={unit.name}
  description={`${unit.type} · ${unit.app_url || 'URL aplikasi belum terdaftar'}`}
>
  {#snippet actions()}
    <StatusBadge status={unit.status} />
    <button
      type="button"
      class="btn btn-outline btn-sm"
      disabled
      title="Uji koneksi tersedia setelah cc-api aktif"
    >
      <Icon icon="lucide:plug-zap" size={15} />
      Uji koneksi
    </button>
  {/snippet}
</PageHeader>

<DemoNotice demo={data.demo} error={data.error} />

<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
  <StatCard
    label="Pendapatan unit"
    value={finance ? formatIdr(finance.revenue) : '—'}
    hint={finance ? `antar unit ${formatIdr(finance.intercompany)}` : 'belum ada data keuangan'}
    icon="lucide:trending-up"
    tone="positive"
  />
  <StatCard
    label="Marjin kotor"
    value={finance ? formatPercent(margin) : '—'}
    hint={finance ? `biaya ${formatIdr(finance.cost)}` : '—'}
    icon="lucide:percent"
  />
  <StatCard
    label="Proyek terkait"
    value={formatNumber(data.projects.length)}
    hint="lintas unit dalam cakupan"
    icon="lucide:folder-kanban"
  />
  <StatCard
    label="Error integrasi"
    value={formatNumber(unit.open_errors)}
    hint={integration?.last_sync_at
      ? `sinkron ${relativeTime(integration.last_sync_at)}`
      : 'belum pernah sinkron'}
    icon="lucide:triangle-alert"
    tone={unit.open_errors > 0 ? 'critical' : 'default'}
  />
</div>

<div class="mt-5 grid gap-5 xl:grid-cols-3">
  <div class="space-y-5 xl:col-span-2">
    <Panel
      title="Proyek dalam cakupan"
      description="Proyek grup yang melibatkan unit ini."
      padded={false}
    >
      <Table>
        <thead>
          <tr>
            <th>Proyek</th>
            <th>Status</th>
            <th>Progress</th>
            <th class="text-right">Nilai kontrak</th>
          </tr>
        </thead>
        <tbody>
          {#each data.projects as project}
            <tr>
              <td>
                <a
                  class="font-semibold text-primary hover:underline"
                  href={`/projects/${project.id}`}
                >
                  {project.name}
                </a>
                <p class="text-[11px] uppercase tracking-[0.08em] text-base-content/45">
                  {project.project_code}
                </p>
              </td>
              <td><StatusBadge status={project.status} /></td>
              <td>
                <div class="flex items-center gap-2">
                  <div class="h-1.5 w-24 overflow-hidden rounded-full bg-base-200">
                    <div
                      class="h-full rounded-full bg-primary"
                      style={`width:${project.progress}%`}
                    ></div>
                  </div>
                  <span class="text-xs tabular-nums text-base-content/60">{project.progress}%</span>
                </div>
              </td>
              <td class="text-right tabular-nums">{formatIdr(project.contract_value)}</td>
            </tr>
          {:else}
            <tr>
              <td colspan="4" class="py-8 text-center text-sm text-base-content/50">
                Belum ada proyek terkait.
              </td>
            </tr>
          {/each}
        </tbody>
      </Table>
    </Panel>

    <Panel
      title="Request lintas unit"
      description="Request yang dikirim atau diterima unit ini."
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
          {#each data.requests as request}
            <tr>
              <td>
                <a
                  class="font-semibold text-primary hover:underline"
                  href={`/requests/${request.id}`}
                >
                  {request.number}
                </a>
                <p class="max-w-72 truncate text-xs text-base-content/60">{request.title}</p>
              </td>
              <td class="whitespace-nowrap text-xs">{request.from_unit} → {request.to_unit}</td>
              <td><StatusBadge status={request.status} /></td>
              <td class="whitespace-nowrap text-right text-xs text-base-content/55">
                {relativeTime(request.updated_at)}
              </td>
            </tr>
          {:else}
            <tr>
              <td colspan="4" class="py-8 text-center text-sm text-base-content/50">
                Tidak ada request.
              </td>
            </tr>
          {/each}
        </tbody>
      </Table>
    </Panel>
  </div>

  <div class="space-y-5">
    <Panel title="Detail integrasi">
      <dl class="space-y-3 text-[12.5px]">
        <div class="flex items-start justify-between gap-3">
          <dt class="text-base-content/55">Status</dt>
          <dd><StatusBadge status={unit.status} /></dd>
        </div>
        <div class="flex items-start justify-between gap-3">
          <dt class="text-base-content/55">Versi OpenAPI</dt>
          <dd class="font-semibold">{integration?.openapi_version ?? '—'}</dd>
        </div>
        <div class="flex items-start justify-between gap-3">
          <dt class="text-base-content/55">Cursor</dt>
          <dd class="max-w-40 truncate font-mono text-[11px]">{integration?.cursor ?? '—'}</dd>
        </div>
        <div class="flex items-start justify-between gap-3">
          <dt class="text-base-content/55">Pending record</dt>
          <dd class="font-semibold tabular-nums">{integration?.pending_records ?? 0}</dd>
        </div>
        <div class="flex items-start justify-between gap-3">
          <dt class="text-base-content/55">Gagal 24 jam</dt>
          <dd class:text-error={unit.open_errors > 0} class="font-semibold tabular-nums">
            {integration?.failed_runs_24h ?? 0}
          </dd>
        </div>
      </dl>

      <div class="mt-4 border-t border-base-300 pt-4">
        <p class="mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-base-content/45">
          Kapabilitas
        </p>
        <div class="flex flex-wrap gap-1.5">
          {#each unit.capabilities as capability}
            <span class="badge badge-sm badge-ghost">{capability}</span>
          {:else}
            <span class="text-xs text-base-content/50">Belum ada kapabilitas terdaftar.</span>
          {/each}
        </div>
      </div>

      <div class="mt-4 border-t border-base-300 pt-4">
        <p class="mb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-base-content/45">
          Alamat aplikasi
        </p>
        <p class="break-all text-xs text-base-content/65">{unit.app_url || '—'}</p>
      </div>
    </Panel>
  </div>
</div>
