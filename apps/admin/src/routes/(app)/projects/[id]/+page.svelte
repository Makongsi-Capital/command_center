<script lang="ts">
  import DemoNotice from '#lib/components/DemoNotice.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import PageHeader from '#lib/components/PageHeader.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import StatCard from '#lib/components/StatCard.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import { formatDateTime, formatIdr, formatNumber } from '#lib/utils/format.ts';

  let { data } = $props();

  const project = $derived(data.project);
</script>

<svelte:head>
  <title>{project.name} · MAW Command Center</title>
</svelte:head>

<a
  class="mb-4 inline-flex items-center gap-1.5 text-xs text-base-content/55 hover:text-primary"
  href="/projects"
>
  <Icon icon="lucide:arrow-left" size={14} />
  Semua proyek
</a>

<PageHeader
  eyebrow={`Project 360 · ${project.project_code}`}
  title={project.name}
  description={`Unit pemilik: ${project.owner_unit} · ${project.units.length} unit terlibat`}
>
  {#snippet actions()}
    <StatusBadge status={project.status} />
  {/snippet}
</PageHeader>

<DemoNotice demo={data.demo} error={data.error} />

<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
  <StatCard
    label="Nilai kontrak"
    value={formatIdr(project.contract_value)}
    hint="nilai tercatat di unit pemilik"
    icon="lucide:banknote"
  />
  <StatCard
    label="Progress"
    value={`${project.progress}%`}
    hint="progres agregat"
    icon="lucide:gauge"
    tone={project.progress >= 100 ? 'positive' : 'default'}
  />
  <StatCard
    label="Diperbarui"
    value={formatDateTime(project.updated_at)}
    hint="WITA"
    icon="lucide:history"
  />
</div>

<div class="mt-5 grid gap-5 xl:grid-cols-3">
  <Panel class="xl:col-span-2" title="Ringkasan proyek">
    <div class="mb-6">
      <div class="mb-2 flex items-center justify-between text-xs text-base-content/55">
        <span>Progress keseluruhan</span>
        <span class="font-semibold tabular-nums text-base-content/75">{project.progress}%</span>
      </div>
      <div class="h-2.5 overflow-hidden rounded-full bg-base-200">
        <div class="h-full rounded-full bg-primary" style={`width:${project.progress}%`}></div>
      </div>
    </div>

    <div class="grid gap-4 sm:grid-cols-2">
      <div>
        <p class="text-[11px] font-semibold uppercase tracking-[0.1em] text-base-content/45">
          Kode proyek
        </p>
        <p class="mt-1 font-mono text-sm">{project.project_code}</p>
      </div>
      <div>
        <p class="text-[11px] font-semibold uppercase tracking-[0.1em] text-base-content/45">
          Unit pemilik
        </p>
        <p class="mt-1 text-sm font-semibold">{project.owner_unit}</p>
      </div>
      <div>
        <p class="text-[11px] font-semibold uppercase tracking-[0.1em] text-base-content/45">
          Unit terlibat
        </p>
        <div class="mt-1.5 flex flex-wrap gap-1.5">
          {#each project.units as code}
            <span
              class="badge badge-sm {code === project.owner_unit
                ? 'badge-primary badge-soft'
                : 'badge-ghost'}"
            >
              {code}
            </span>
          {/each}
        </div>
      </div>
      <div>
        <p class="text-[11px] font-semibold uppercase tracking-[0.1em] text-base-content/45">
          Jumlah unit
        </p>
        <p class="mt-1 text-sm font-semibold">{formatNumber(project.units.length)}</p>
      </div>
    </div>
  </Panel>

  <Panel title="Catatan data">
    <div class="space-y-3 text-[12.5px] text-base-content/65">
      <p>
        Proyek ini adalah <strong>cache ternormalisasi</strong> dari API unit. Sumber kebenaran tetap
        berada di database unit pemilik.
      </p>
      <p>
        Satu <code class="rounded bg-base-200 px-1 py-0.5 text-[11px]">project_code</code> dipakai untuk
        menggabungkan progres dari beberapa unit tanpa menduplikasi proyek.
      </p>
      <p class="rounded-field bg-base-200/70 p-3 text-[11.5px]">
        Detail anggaran, RAB, dan dokumen kontrak tidak disimpan di Command Center.
      </p>
    </div>
  </Panel>
</div>
