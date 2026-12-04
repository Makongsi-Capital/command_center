<script lang="ts">
  import DemoNotice from '#lib/components/DemoNotice.svelte';
  import PageHeader from '#lib/components/PageHeader.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import StatCard from '#lib/components/StatCard.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Table from '#lib/components/Table.svelte';
  import { formatDate, formatIdr, formatNumber } from '#lib/utils/format.ts';

  let { data } = $props();

  const obligations = $derived(data.obligations.data);
  const overdue = $derived(obligations.filter((item) => item.status === 'OVERDUE'));
  const dueSoon = $derived(obligations.filter((item) => item.status === 'DUE_SOON'));
  const open = $derived(obligations.filter((item) => item.status !== 'SETTLED'));
</script>

<svelte:head>
  <title>Kewajiban · MAW Command Center</title>
</svelte:head>

<PageHeader
  eyebrow="Keuangan grup"
  title="Kewajiban"
  description="Utang, piutang, pajak, dan pinjaman lintas unit dengan jatuh tempo terdekat."
/>

<DemoNotice demo={data.obligations.demo} error={data.obligations.error} />

<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
  <StatCard
    label="Kewajiban terbuka"
    value={formatNumber(open.length)}
    hint="belum lunas"
    icon="lucide:receipt-text"
  />
  <StatCard
    label="Jatuh tempo ≤ 7 hari"
    value={formatNumber(dueSoon.length)}
    hint="perlu perhatian"
    icon="lucide:calendar-clock"
    tone="warning"
  />
  <StatCard
    label="Terlambat"
    value={formatNumber(overdue.length)}
    hint={formatIdr(overdue.reduce((sum, item) => sum + item.amount, 0))}
    icon="lucide:alarm-clock"
    tone={overdue.length > 0 ? 'critical' : 'default'}
  />
  <StatCard
    label="Total terbuka"
    value={formatIdr(open.reduce((sum, item) => sum + item.amount, 0))}
    hint="semua jenis"
    icon="lucide:wallet"
  />
</div>

<Panel class="mt-5" title="Daftar kewajiban" padded={false}>
  <Table>
    <thead>
      <tr>
        <th>Pihak</th>
        <th>Unit</th>
        <th>Jenis</th>
        <th>Jatuh tempo</th>
        <th class="text-right">Nilai</th>
        <th>Status</th>
      </tr>
    </thead>
    <tbody>
      {#each obligations as obligation}
        <tr>
          <td class="font-medium">{obligation.counterparty}</td>
          <td class="text-xs">{obligation.unit_code}</td>
          <td class="text-xs">{obligation.kind}</td>
          <td class="whitespace-nowrap text-xs">{formatDate(obligation.due_at)}</td>
          <td class="text-right tabular-nums">{formatIdr(obligation.amount)}</td>
          <td><StatusBadge status={obligation.status} /></td>
        </tr>
      {/each}
    </tbody>
  </Table>
</Panel>
