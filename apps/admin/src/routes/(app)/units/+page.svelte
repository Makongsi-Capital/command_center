<script lang="ts">
  import DemoNotice from '#lib/components/DemoNotice.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import PageHeader from '#lib/components/PageHeader.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Table from '#lib/components/Table.svelte';
  import type { UnitStatus } from '#lib/types.ts';
  import { relativeTime } from '#lib/utils/format.ts';

  let { data } = $props();

  let query = $state('');
  let status = $state<'ALL' | UnitStatus>('ALL');

  const statuses: Array<'ALL' | UnitStatus> = [
    'ALL',
    'ACTIVE',
    'CONFORMANT',
    'PENDING',
    'UNREGISTERED',
    'SUSPENDED',
  ];

  const filtered = $derived(
    data.units.data.filter((unit) => {
      const matchesStatus = status === 'ALL' || unit.status === status;
      const needle = query.trim().toLowerCase();
      const matchesQuery =
        !needle ||
        unit.name.toLowerCase().includes(needle) ||
        unit.code.toLowerCase().includes(needle) ||
        unit.type.toLowerCase().includes(needle);
      return matchesStatus && matchesQuery;
    }),
  );

  const healthy = $derived(
    data.units.data.filter((unit) => unit.status === 'ACTIVE' || unit.status === 'CONFORMANT')
      .length,
  );
</script>

<svelte:head>
  <title>Unit usaha · MAW Command Center</title>
</svelte:head>

<PageHeader
  eyebrow="Registry unit"
  title="Unit usaha"
  description="Daftar Business Unit, status koneksi, kapabilitas, dan kesegaran data."
>
  {#snippet actions()}
    <button
      type="button"
      class="btn btn-primary btn-sm"
      disabled
      title="Form tambah unit tersedia setelah cc-api aktif"
    >
      <Icon icon="lucide:plus" size={15} />
      Tambah unit
    </button>
  {/snippet}
</PageHeader>

<DemoNotice demo={data.units.demo} error={data.units.error} />

<div class="mb-4 flex flex-wrap items-center gap-2">
  <label class="input input-sm w-full max-w-xs rounded-field border-base-300 bg-base-100 sm:w-64">
    <Icon icon="lucide:search" size={15} class="text-base-content/40" />
    <input
      type="search"
      placeholder="Cari kode, nama, atau jenis…"
      bind:value={query}
      aria-label="Cari unit"
    />
  </label>

  <select
    class="select select-sm rounded-field border-base-300 bg-base-100"
    bind:value={status}
    aria-label="Filter status"
  >
    {#each statuses as option}
      <option value={option}>{option === 'ALL' ? 'Semua status' : option}</option>
    {/each}
  </select>

  <p class="ml-auto text-xs text-base-content/55">
    {healthy}/{data.units.data.length} unit terhubung
  </p>
</div>

<Panel padded={false}>
  <Table>
    <thead>
      <tr>
        <th>Unit</th>
        <th>Jenis</th>
        <th>Status</th>
        <th>Kapabilitas</th>
        <th>Sinkron terakhir</th>
        <th class="text-right">Error</th>
        <th></th>
      </tr>
    </thead>
    <tbody>
      {#each filtered as unit}
        <tr>
          <td>
            <p class="font-semibold">{unit.name}</p>
            <p class="text-[11px] uppercase tracking-[0.08em] text-base-content/45">{unit.code}</p>
          </td>
          <td class="whitespace-nowrap text-xs">{unit.type}</td>
          <td>
            <StatusBadge status={unit.status} />
          </td>
          <td>
            <div class="flex max-w-52 flex-wrap gap-1">
              {#each unit.capabilities.slice(0, 3) as capability}
                <span class="badge badge-xs badge-ghost">{capability}</span>
              {/each}
              {#if unit.capabilities.length > 3}
                <span class="badge badge-xs badge-ghost">+{unit.capabilities.length - 3}</span>
              {/if}
            </div>
          </td>
          <td class="whitespace-nowrap text-xs text-base-content/60">
            {relativeTime(unit.last_synced_at)}
            {#if unit.stale_since}
              <span class="mt-1 block text-[10.5px] text-warning">
                stale {relativeTime(unit.stale_since)}
              </span>
            {/if}
          </td>
          <td class="text-right">
            <span class:text-error={unit.open_errors > 0} class="text-xs font-semibold">
              {unit.open_errors}
            </span>
          </td>
          <td class="text-right">
            <a class="btn btn-ghost btn-xs" href={`/units/${unit.code}`}>
              Detail
              <Icon icon="lucide:arrow-right" size={13} />
            </a>
          </td>
        </tr>
      {:else}
        <tr>
          <td colspan="7">
            <EmptyState
              icon="lucide:search-x"
              title="Tidak ada unit yang cocok"
              description="Ubah kata kunci pencarian atau filter status."
            />
          </td>
        </tr>
      {/each}
    </tbody>
  </Table>
</Panel>
