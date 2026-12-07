<script lang="ts">
  import DemoNotice from '#lib/components/DemoNotice.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import PageHeader from '#lib/components/PageHeader.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Table from '#lib/components/Table.svelte';
  import { formatPercent } from '#lib/utils/format.ts';

  let { data } = $props();

  const definitions = $derived(data.definitions.data);
  const totalWeight = $derived(definitions.reduce((sum, item) => sum + item.weight, 0));
</script>

<svelte:head>
  <title>Definisi KPI · MAW Command Center</title>
</svelte:head>

<PageHeader
  eyebrow="Administrasi KPI"
  title="Definisi KPI"
  description="Target, arah, bobot, dan sumber data indikator kinerja grup."
>
  {#snippet actions()}
    <button
      type="button"
      class="btn btn-primary btn-sm"
      disabled
      title="Tersedia setelah cc-api aktif"
    >
      <Icon icon="lucide:plus" size={15} />
      Tambah KPI
    </button>
  {/snippet}
</PageHeader>

<DemoNotice demo={data.definitions.demo} error={data.definitions.error} />

<div
  class="mb-4 flex items-center gap-2 rounded-field border border-base-300 bg-base-100 px-4 py-3 text-sm"
>
  <Icon icon="lucide:scale" size={16} class="text-primary" />
  <span>Total bobot:</span>
  <strong class={totalWeight === 100 ? 'text-success' : 'text-error'}>
    {formatPercent(totalWeight)}
  </strong>
  <span class="ml-auto text-xs text-base-content/50">Harus 100% sebelum periode dikunci</span>
</div>

<Panel padded={false}>
  <Table>
    <thead>
      <tr>
        <th>Kode</th>
        <th>Nama</th>
        <th>Cakupan</th>
        <th>Target</th>
        <th>Arah</th>
        <th class="text-right">Bobot</th>
        <th>Sumber</th>
        <th class="text-right">Aksi</th>
      </tr>
    </thead>
    <tbody>
      {#each definitions as definition}
        <tr>
          <td class="font-mono text-[11px]">{definition.code}</td>
          <td class="font-medium">{definition.name}</td>
          <td class="text-xs">{definition.unit_code}</td>
          <td class="whitespace-nowrap text-xs">{definition.target} {definition.unit}</td>
          <td class="text-xs">
            {definition.direction === 'HIGHER_IS_BETTER' ? 'Maksimum' : 'Minimum'}
          </td>
          <td class="text-right tabular-nums">{definition.weight}%</td>
          <td>
            <span
              class="badge badge-xs {definition.source_type === 'BU_API'
                ? 'badge-info'
                : 'badge-ghost'}"
            >
              {definition.source_type === 'BU_API' ? 'BU API' : 'Manual'}
            </span>
          </td>
          <td class="text-right">
            <button type="button" class="btn btn-ghost btn-xs" disabled>Ubah</button>
          </td>
        </tr>
      {/each}
    </tbody>
  </Table>
</Panel>

<p class="mt-3 text-[11px] text-base-content/40">
  Perubahan definisi KPI disimpan dengan riwayat agar skor periode lama tidak berubah.
</p>
