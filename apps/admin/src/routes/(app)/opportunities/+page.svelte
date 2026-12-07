<script lang="ts">
  import DemoNotice from '#lib/components/DemoNotice.svelte';
  import PageHeader from '#lib/components/PageHeader.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import StatCard from '#lib/components/StatCard.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Table from '#lib/components/Table.svelte';
  import { formatIdr, formatNumber, formatPercent, relativeTime } from '#lib/utils/format.ts';

  let { data } = $props();

  const opportunities = $derived(data.opportunities.data);
  const pipeline = $derived(
    opportunities
      .filter((item) => !['WON', 'LOST'].includes(item.status))
      .reduce((sum, item) => sum + item.value, 0),
  );
  const won = $derived(opportunities.filter((item) => item.status === 'WON'));
</script>

<svelte:head>
  <title>Opportunity · MAW Command Center</title>
</svelte:head>

<PageHeader
  eyebrow="Sinyal lintas unit"
  title="Opportunity"
  description="Peluang yang ditemukan satu unit dan dapat dikerjakan unit lain dalam grup."
/>

<DemoNotice demo={data.opportunities.demo} error={data.opportunities.error} />

<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
  <StatCard
    label="Total sinyal"
    value={formatNumber(opportunities.length)}
    hint="seluruh unit"
    icon="lucide:sparkles"
  />
  <StatCard
    label="Nilai pipeline"
    value={formatIdr(pipeline)}
    hint="belum won"
    icon="lucide:trending-up"
  />
  <StatCard
    label="Won"
    value={formatNumber(won.length)}
    hint={formatIdr(won.reduce((sum, item) => sum + item.value, 0))}
    icon="lucide:trophy"
    tone="positive"
  />
  <StatCard
    label="Rata-rata keyakinan"
    value={formatPercent(
      opportunities.reduce((sum, item) => sum + item.confidence, 0) /
        Math.max(opportunities.length, 1),
    )}
    hint="confidence"
    icon="lucide:target"
  />
</div>

<Panel class="mt-5" padded={false}>
  <Table>
    <thead>
      <tr>
        <th>Peluang</th>
        <th>Sumber → pemilik</th>
        <th>Status</th>
        <th class="w-32">Keyakinan</th>
        <th class="text-right">Nilai</th>
        <th class="text-right">Diperbarui</th>
      </tr>
    </thead>
    <tbody>
      {#each opportunities as opportunity}
        <tr>
          <td class="max-w-md">
            <p class="font-semibold">{opportunity.title}</p>
            <p class="text-[11px] text-base-content/45">{opportunity.id}</p>
          </td>
          <td class="whitespace-nowrap text-xs">
            {opportunity.source_unit} <span class="text-base-content/35">→</span>
            {opportunity.owner_unit}
          </td>
          <td><StatusBadge status={opportunity.status} /></td>
          <td>
            <div class="flex items-center gap-2">
              <div class="h-1.5 w-20 overflow-hidden rounded-full bg-base-200">
                <div
                  class="h-full rounded-full bg-primary"
                  style={`width:${opportunity.confidence}%`}
                ></div>
              </div>
              <span class="text-xs tabular-nums text-base-content/60">
                {opportunity.confidence}%
              </span>
            </div>
          </td>
          <td class="text-right tabular-nums">{formatIdr(opportunity.value)}</td>
          <td class="whitespace-nowrap text-right text-xs text-base-content/55">
            {relativeTime(opportunity.updated_at)}
          </td>
        </tr>
      {/each}
    </tbody>
  </Table>
</Panel>
