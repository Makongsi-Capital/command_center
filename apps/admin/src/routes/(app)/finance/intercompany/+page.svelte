<script lang="ts">
  import DemoNotice from '#lib/components/DemoNotice.svelte';
  import PageHeader from '#lib/components/PageHeader.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import StatCard from '#lib/components/StatCard.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Table from '#lib/components/Table.svelte';
  import { formatDate, formatIdr, formatNumber } from '#lib/utils/format.ts';

  let { data } = $props();

  const invoices = $derived(data.invoices.data);
  const outstanding = $derived(
    invoices
      .filter((invoice) => ['SENT', 'PARTIAL'].includes(invoice.status))
      .reduce((sum, invoice) => sum + invoice.amount, 0)
  );
  const disputed = $derived(
    invoices.filter((invoice) => invoice.status === 'DISPUTED')
  );
  const difference = $derived(
    invoices.reduce((sum, invoice) => sum + Math.abs(invoice.difference), 0)
  );
</script>

<svelte:head>
  <title>Tagihan antar unit · MAW Command Center</title>
</svelte:head>

<PageHeader
  eyebrow="Eliminasi grup"
  title="Tagihan antar unit"
  description="Pasangan invoice timbal balik, status konfirmasi, dan selisih yang perlu direkonsiliasi."
/>

<DemoNotice demo={data.invoices.demo} error={data.invoices.error} />

<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
  <StatCard
    label="Invoice aktif"
    value={formatNumber(invoices.length)}
    hint="periode berjalan"
    icon="lucide:file-text"
  />
  <StatCard
    label="Nilai berjalan"
    value={formatIdr(outstanding)}
    hint="SENT + PARTIAL"
    icon="lucide:clock"
    tone="warning"
  />
  <StatCard
    label="Dispute"
    value={formatNumber(disputed.length)}
    hint="menunggu penyelesaian"
    icon="lucide:scale"
    tone={disputed.length > 0 ? 'critical' : 'default'}
  />
  <StatCard
    label="Selisih"
    value={formatIdr(difference)}
    hint="perlu rekonsiliasi"
    icon="lucide:diff"
    tone={difference > 0 ? 'warning' : 'default'}
  />
</div>

<Panel class="mt-5" title="Daftar invoice" padded={false}>
  <Table>
    <thead>
      <tr>
        <th>Invoice</th>
        <th>Rute</th>
        <th>Terbit</th>
        <th>Jatuh tempo</th>
        <th class="text-right">Nilai</th>
        <th class="text-right">Selisih</th>
        <th>Status</th>
      </tr>
    </thead>
    <tbody>
      {#each invoices as invoice}
        <tr>
          <td class="whitespace-nowrap">
            <p class="font-mono text-[12px] font-semibold">{invoice.number}</p>
            <p class="text-[10.5px] uppercase tracking-[0.08em] text-base-content/45">
              pair {invoice.pair_id}
            </p>
          </td>
          <td class="whitespace-nowrap text-xs">{invoice.from_unit} → {invoice.to_unit}</td>
          <td class="whitespace-nowrap text-xs">{formatDate(invoice.issued_at)}</td>
          <td class="whitespace-nowrap text-xs">{formatDate(invoice.due_at)}</td>
          <td class="text-right tabular-nums">{formatIdr(invoice.amount)}</td>
          <td class="text-right tabular-nums">
            <span class:text-error={invoice.difference !== 0}>
              {invoice.difference === 0 ? '—' : formatIdr(invoice.difference)}
            </span>
          </td>
          <td><StatusBadge status={invoice.status} /></td>
        </tr>
      {/each}
    </tbody>
  </Table>
</Panel>
