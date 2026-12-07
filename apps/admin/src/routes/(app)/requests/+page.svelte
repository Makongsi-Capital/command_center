<script lang="ts">
  import DemoNotice from '#lib/components/DemoNotice.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import PageHeader from '#lib/components/PageHeader.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Table from '#lib/components/Table.svelte';
  import type { CrossUnitRequest, RequestStatus } from '#lib/types.ts';
  import { formatDate, formatIdr, relativeTime } from '#lib/utils/format.ts';

  let { data } = $props();

  let status = $state<'ALL' | RequestStatus>('ALL');
  let type = $state<'ALL' | CrossUnitRequest['type']>('ALL');

  const statuses: Array<'ALL' | RequestStatus> = [
    'ALL',
    'SUBMITTED',
    'ACCEPTED',
    'IN_PROGRESS',
    'DELIVERED',
    'CLOSED',
    'REJECTED',
  ];
  const types: Array<'ALL' | CrossUnitRequest['type']> = [
    'ALL',
    'MANPOWER',
    'MATERIAL',
    'SPECIALIST',
    'DESIGN',
    'RND',
    'PAYMENT',
    'GENERAL',
  ];

  const filtered = $derived(
    data.requests.data.filter(
      (request) =>
        (status === 'ALL' || request.status === status) &&
        (type === 'ALL' || request.type === type),
    ),
  );
  const open = $derived(
    data.requests.data.filter((request) => !['CLOSED', 'REJECTED'].includes(request.status)),
  );
</script>

<svelte:head>
  <title>Request lintas unit · MAW Command Center</title>
</svelte:head>

<PageHeader
  eyebrow="Workflow lintas unit"
  title="Request lintas unit"
  description="Permintaan manpower, material, spesialis, desain, dan pembayaran antar unit."
>
  {#snippet actions()}
    <button
      type="button"
      class="btn btn-primary btn-sm"
      disabled
      title="Form request tersedia setelah cc-api aktif"
    >
      <Icon icon="lucide:plus" size={15} />
      Buat request
    </button>
  {/snippet}
</PageHeader>

<DemoNotice demo={data.requests.demo} error={data.requests.error} />

<div class="mb-4 flex flex-wrap items-center gap-2">
  <select
    class="select select-sm rounded-field border-base-300 bg-base-100"
    bind:value={status}
    aria-label="Filter status"
  >
    {#each statuses as option}
      <option value={option}>
        {option === 'ALL' ? 'Semua status' : option.replaceAll('_', ' ')}
      </option>
    {/each}
  </select>

  <select
    class="select select-sm rounded-field border-base-300 bg-base-100"
    bind:value={type}
    aria-label="Filter jenis"
  >
    {#each types as option}
      <option value={option}>{option === 'ALL' ? 'Semua jenis' : option}</option>
    {/each}
  </select>

  <p class="ml-auto text-xs text-base-content/55">
    {open.length} request terbuka · {filtered.length} ditampilkan
  </p>
</div>

<Panel padded={false}>
  <Table>
    <thead>
      <tr>
        <th>Request</th>
        <th>Jenis</th>
        <th>Rute</th>
        <th>Prioritas</th>
        <th>Status</th>
        <th>Jatuh tempo</th>
        <th class="text-right">Nilai</th>
        <th class="text-right">Diperbarui</th>
      </tr>
    </thead>
    <tbody>
      {#each filtered as request}
        <tr>
          <td>
            <a class="font-semibold text-primary hover:underline" href={`/requests/${request.id}`}>
              {request.number}
            </a>
            <p class="max-w-72 truncate text-xs text-base-content/60">{request.title}</p>
          </td>
          <td><span class="badge badge-xs badge-ghost">{request.type}</span></td>
          <td class="whitespace-nowrap text-xs">{request.from_unit} → {request.to_unit}</td>
          <td><StatusBadge status={request.priority} /></td>
          <td><StatusBadge status={request.status} /></td>
          <td class="whitespace-nowrap text-xs">{formatDate(request.due_date)}</td>
          <td class="text-right tabular-nums">
            {request.value === null ? '—' : formatIdr(request.value)}
          </td>
          <td class="whitespace-nowrap text-right text-xs text-base-content/55">
            {relativeTime(request.updated_at)}
          </td>
        </tr>
      {:else}
        <tr>
          <td colspan="8" class="py-10 text-center text-sm text-base-content/50">
            Tidak ada request yang cocok dengan filter.
          </td>
        </tr>
      {/each}
    </tbody>
  </Table>
</Panel>
