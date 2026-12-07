<script lang="ts">
  import DemoNotice from '#lib/components/DemoNotice.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import PageHeader from '#lib/components/PageHeader.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import StatCard from '#lib/components/StatCard.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Table from '#lib/components/Table.svelte';
  import { formatNumber, formatPercent } from '#lib/utils/format.ts';

  let { data } = $props();

  const definitions = $derived(data.definitions.data);
  const scores = $derived([...data.scores.data].sort((a, b) => b.score - a.score));
  const totalWeight = $derived(definitions.reduce((sum, item) => sum + item.weight, 0));
  const pendingVerification = $derived(scores.filter((row) => !row.verified).length);
  const averageScore = $derived(
    scores.reduce((sum, row) => sum + row.score, 0) / Math.max(scores.length, 1),
  );
</script>

<svelte:head>
  <title>KPI · MAW Command Center</title>
</svelte:head>

<PageHeader
  eyebrow="Kinerja grup"
  title="KPI periodik"
  description="Definisi KPI berbobot, skor per periode, dan actual yang menunggu verifikasi."
>
  {#snippet actions()}
    <button
      type="button"
      class="btn btn-outline btn-sm"
      disabled
      title="Input actual tersedia setelah cc-api aktif"
    >
      <Icon icon="lucide:plus" size={15} />
      Input actual
    </button>
  {/snippet}
</PageHeader>

<DemoNotice
  demo={data.definitions.demo || data.scores.demo}
  error={data.definitions.error ?? data.scores.error}
/>

<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
  <StatCard
    label="Rata-rata skor"
    value={formatPercent(averageScore)}
    hint="periode berjalan"
    icon="lucide:gauge"
    tone="positive"
  />
  <StatCard
    label="Definisi KPI"
    value={formatNumber(definitions.length)}
    hint={`bobot ${formatPercent(totalWeight)}`}
    icon="lucide:target"
    tone={totalWeight === 100 ? 'default' : 'critical'}
  />
  <StatCard
    label="Menunggu verifikasi"
    value={formatNumber(pendingVerification)}
    hint="actual manual"
    icon="lucide:clipboard-check"
    tone={pendingVerification > 0 ? 'warning' : 'default'}
  />
  <StatCard
    label="Dinilai"
    value={formatNumber(scores.length)}
    hint="pengguna / posisi"
    icon="lucide:users"
  />
</div>

{#if totalWeight !== 100}
  <div class="alert alert-warning mt-5 rounded-box text-sm">
    <Icon icon="lucide:scale" size={17} />
    <span>
      Total bobot KPI {formatPercent(totalWeight)} — seharusnya 100% sebelum periode dikunci.
    </span>
  </div>
{/if}

<div class="mt-5 grid gap-5 xl:grid-cols-2">
  <Panel title="Skor pengguna" description="Skor berbobot dibatasi maksimum 100%." padded={false}>
    <Table>
      <thead>
        <tr>
          <th>Pengguna</th>
          <th>Unit</th>
          <th class="text-right">Skor</th>
          <th>Verifikasi</th>
        </tr>
      </thead>
      <tbody>
        {#each scores as row}
          <tr>
            <td>
              <p class="font-semibold">{row.user_name}</p>
              <p class="text-[11px] text-base-content/45">{row.position}</p>
            </td>
            <td class="text-xs">{row.unit_code}</td>
            <td class="text-right">
              <span class="font-display font-bold tabular-nums">{formatPercent(row.score)}</span>
            </td>
            <td>
              <StatusBadge
                status={row.verified ? 'ACTIVE' : 'PENDING'}
                label={row.verified ? 'Terverifikasi' : 'Menunggu'}
              />
            </td>
          </tr>
        {/each}
      </tbody>
    </Table>
  </Panel>

  <Panel
    title="Definisi KPI"
    description="Formula dan sumber data setiap indikator."
    padded={false}
  >
    <Table>
      <thead>
        <tr>
          <th>KPI</th>
          <th>Target</th>
          <th class="text-right">Bobot</th>
          <th>Sumber</th>
        </tr>
      </thead>
      <tbody>
        {#each definitions as definition}
          <tr>
            <td>
              <p class="font-semibold">{definition.name}</p>
              <p class="font-mono text-[10.5px] uppercase tracking-wide text-base-content/45">
                {definition.code}
              </p>
            </td>
            <td class="whitespace-nowrap text-xs">
              {definition.target}
              {definition.unit}
              <span class="block text-[10px] text-base-content/40">
                {definition.direction === 'HIGHER_IS_BETTER'
                  ? 'lebih tinggi lebih baik'
                  : 'lebih rendah lebih baik'}
              </span>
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
          </tr>
        {/each}
      </tbody>
    </Table>
  </Panel>
</div>
