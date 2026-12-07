<script lang="ts">
  import DemoNotice from '#lib/components/DemoNotice.svelte';
  import PageHeader from '#lib/components/PageHeader.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import StatCard from '#lib/components/StatCard.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Table from '#lib/components/Table.svelte';
  import type { Project } from '#lib/types.ts';
  import { formatIdr, formatNumber, relativeTime } from '#lib/utils/format.ts';

  let { data } = $props();

  let status = $state<'ALL' | Project['status']>('ALL');
  const statuses: Array<'ALL' | Project['status']> = [
    'ALL',
    'PLANNING',
    'ACTIVE',
    'ON_HOLD',
    'COMPLETED',
  ];

  const filtered = $derived(
    data.projects.data.filter((project) => status === 'ALL' || project.status === status),
  );
  const activeValue = $derived(
    data.projects.data
      .filter((project) => project.status === 'ACTIVE')
      .reduce((sum, project) => sum + project.contract_value, 0),
  );
</script>

<svelte:head>
  <title>Proyek grup · MAW Command Center</title>
</svelte:head>

<PageHeader
  eyebrow="Project 360"
  title="Proyek grup"
  description="Proyek yang melibatkan satu atau lebih unit, dengan satu project_code sebagai kunci bisnis."
/>

<DemoNotice demo={data.projects.demo} error={data.projects.error} />

<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
  <StatCard
    label="Total proyek"
    value={formatNumber(data.projects.data.length)}
    hint="lintas unit"
    icon="lucide:folder-kanban"
  />
  <StatCard
    label="Proyek aktif"
    value={formatNumber(data.projects.data.filter((project) => project.status === 'ACTIVE').length)}
    hint="sedang berjalan"
    icon="lucide:activity"
    tone="positive"
  />
  <StatCard
    label="Nilai aktif"
    value={formatIdr(activeValue)}
    hint="kontrak berjalan"
    icon="lucide:banknote"
  />
  <StatCard
    label="Perlu perhatian"
    value={formatNumber(
      data.projects.data.filter((project) => project.status === 'ON_HOLD').length,
    )}
    hint="proyek on hold"
    icon="lucide:pause-circle"
    tone="warning"
  />
</div>

<div class="mb-4 mt-5 flex items-center gap-2">
  <select
    class="select select-sm rounded-field border-base-300 bg-base-100"
    bind:value={status}
    aria-label="Filter status proyek"
  >
    {#each statuses as option}
      <option value={option}>
        {option === 'ALL' ? 'Semua status' : option.replaceAll('_', ' ')}
      </option>
    {/each}
  </select>
  <p class="ml-auto text-xs text-base-content/55">{filtered.length} proyek</p>
</div>

<Panel padded={false}>
  <Table>
    <thead>
      <tr>
        <th>Proyek</th>
        <th>Unit pelaksana</th>
        <th>Status</th>
        <th>Progress</th>
        <th class="text-right">Nilai kontrak</th>
        <th class="text-right">Diperbarui</th>
      </tr>
    </thead>
    <tbody>
      {#each filtered as project}
        <tr>
          <td>
            <a class="font-semibold text-primary hover:underline" href={`/projects/${project.id}`}>
              {project.name}
            </a>
            <p class="text-[11px] uppercase tracking-[0.08em] text-base-content/45">
              {project.project_code}
            </p>
          </td>
          <td>
            <div class="flex flex-wrap gap-1">
              {#each project.units as code}
                <span
                  class="badge badge-xs {code === project.owner_unit
                    ? 'badge-primary badge-soft'
                    : 'badge-ghost'}"
                >
                  {code}
                </span>
              {/each}
            </div>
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
          <td class="whitespace-nowrap text-right text-xs text-base-content/55">
            {relativeTime(project.updated_at)}
          </td>
        </tr>
      {:else}
        <tr>
          <td colspan="6" class="py-10 text-center text-sm text-base-content/50">
            Tidak ada proyek dengan status ini.
          </td>
        </tr>
      {/each}
    </tbody>
  </Table>
</Panel>
