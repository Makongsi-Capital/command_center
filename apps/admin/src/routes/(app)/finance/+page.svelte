<script lang="ts">
  import DemoNotice from '#lib/components/DemoNotice.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import PageHeader from '#lib/components/PageHeader.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import StatCard from '#lib/components/StatCard.svelte';
  import Table from '#lib/components/Table.svelte';
  import { formatIdr, formatPercent } from '#lib/utils/format.ts';

  let { data } = $props();

  const finance = $derived(data.finance.data);
  const maxRevenue = $derived(Math.max(...finance.by_unit.map((row) => row.revenue), 1));
</script>

<svelte:head>
  <title>Keuangan grup · MAW Command Center</title>
</svelte:head>

<PageHeader
  eyebrow="Konsolidasi"
  title="Keuangan grup"
  description={`Periode ${finance.period}. Transaksi antar unit dieliminasi sebelum konsolidasi.`}
>
  {#snippet actions()}
    <button
      type="button"
      class="btn btn-outline btn-sm"
      disabled
      title="Ekspor tersedia setelah cc-api aktif"
    >
      <Icon icon="lucide:download" size={15} />
      Ekspor
    </button>
  {/snippet}
</PageHeader>

<DemoNotice demo={data.finance.demo} error={data.finance.error} />

<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
  <StatCard
    label="Pendapatan bruto"
    value={formatIdr(finance.revenue)}
    hint="seluruh unit"
    icon="lucide:trending-up"
    tone="positive"
  />
  <StatCard
    label="Antar unit"
    value={formatIdr(finance.intercompany)}
    hint={`${formatPercent((finance.intercompany / Math.max(finance.revenue, 1)) * 100)} dari bruto`}
    icon="lucide:arrow-left-right"
  />
  <StatCard
    label="Eliminasi"
    value={formatIdr(finance.elimination)}
    hint="transaksi timbal balik"
    icon="lucide:scissors"
    tone="warning"
  />
  <StatCard
    label="Konsolidasi"
    value={formatIdr(finance.consolidated)}
    hint="pendapatan grup"
    icon="lucide:landmark"
  />
</div>

<Panel
  class="mt-5"
  title="Kontribusi per unit"
  description="Pendapatan bruto, transaksi antar unit, dan biaya langsung."
  padded={false}
>
  <Table>
    <thead>
      <tr>
        <th>Unit</th>
        <th class="w-40">Porsi pendapatan</th>
        <th class="text-right">Pendapatan</th>
        <th class="text-right">Antar unit</th>
        <th class="text-right">Biaya</th>
        <th class="text-right">Marjin</th>
      </tr>
    </thead>
    <tbody>
      {#each finance.by_unit as row}
        {@const margin = row.revenue > 0 ? ((row.revenue - row.cost) / row.revenue) * 100 : 0}
        <tr>
          <td>
            <p class="font-semibold">{row.unit_name}</p>
            <p class="text-[11px] uppercase tracking-[0.08em] text-base-content/45">
              {row.unit_code}
            </p>
          </td>
          <td>
            <div class="h-2 w-40 overflow-hidden rounded-full bg-base-200">
              <div
                class="h-full rounded-full bg-primary"
                style={`width:${Math.round((row.revenue / maxRevenue) * 100)}%`}
              ></div>
            </div>
          </td>
          <td class="text-right tabular-nums">{formatIdr(row.revenue)}</td>
          <td class="text-right tabular-nums text-base-content/60">
            {formatIdr(row.intercompany)}
          </td>
          <td class="text-right tabular-nums text-base-content/60">{formatIdr(row.cost)}</td>
          <td class="text-right tabular-nums">
            <span class:text-error={margin < 0} class:font-semibold={true}>
              {formatPercent(margin)}
            </span>
          </td>
        </tr>
      {/each}
    </tbody>
    <tfoot>
      <tr class="font-semibold">
        <td>Total</td>
        <td></td>
        <td class="text-right tabular-nums">{formatIdr(finance.revenue)}</td>
        <td class="text-right tabular-nums">{formatIdr(finance.intercompany)}</td>
        <td class="text-right tabular-nums">
          {formatIdr(finance.by_unit.reduce((sum, row) => sum + row.cost, 0))}
        </td>
        <td></td>
      </tr>
    </tfoot>
  </Table>
</Panel>
