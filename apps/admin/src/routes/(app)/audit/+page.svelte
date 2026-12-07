<script lang="ts">
  import DemoNotice from '#lib/components/DemoNotice.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import PageHeader from '#lib/components/PageHeader.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Table from '#lib/components/Table.svelte';
  import { formatDateTime, relativeTime } from '#lib/utils/format.ts';

  let { data } = $props();

  let query = $state('');

  const entries = $derived(
    data.entries.data.filter((entry) => {
      const needle = query.trim().toLowerCase();
      return (
        !needle ||
        entry.actor.toLowerCase().includes(needle) ||
        entry.action.toLowerCase().includes(needle) ||
        entry.entity.toLowerCase().includes(needle) ||
        (entry.unit_code ?? '').toLowerCase().includes(needle)
      );
    }),
  );
</script>

<svelte:head>
  <title>Audit log · MAW Command Center</title>
</svelte:head>

<PageHeader
  eyebrow="Kepatuhan"
  title="Audit log"
  description="Jejak append-only untuk login, perubahan akses, perubahan data, dan integrasi."
/>

<DemoNotice demo={data.entries.demo} error={data.entries.error} />

<div class="mb-4 flex items-center gap-2">
  <label class="input input-sm w-full max-w-sm rounded-field border-base-300 bg-base-100">
    <Icon icon="lucide:search" size={15} class="text-base-content/40" />
    <input
      type="search"
      placeholder="Cari aktor, aksi, entitas, unit…"
      bind:value={query}
      aria-label="Cari audit"
    />
  </label>
  <p class="ml-auto text-xs text-base-content/55">{entries.length} entri</p>
</div>

<Panel padded={false}>
  <Table>
    <thead>
      <tr>
        <th>Waktu</th>
        <th>Aktor</th>
        <th>Aksi</th>
        <th>Objek</th>
        <th>Unit</th>
        <th>Request ID</th>
        <th>IP</th>
      </tr>
    </thead>
    <tbody>
      {#each entries as entry}
        <tr>
          <td class="whitespace-nowrap text-xs">
            <span class="font-medium">{formatDateTime(entry.created_at)}</span>
            <span class="block text-[10.5px] text-base-content/40">
              {relativeTime(entry.created_at)}
            </span>
          </td>
          <td class="text-xs font-medium">{entry.actor}</td>
          <td>
            <span class="badge badge-xs badge-ghost font-mono">{entry.action}</span>
          </td>
          <td class="text-xs">
            {entry.entity}
            <span class="block font-mono text-[10.5px] text-base-content/40">
              {entry.entity_id}
            </span>
          </td>
          <td class="text-xs">{entry.unit_code ?? 'GROUP'}</td>
          <td class="font-mono text-[10.5px] text-base-content/50">{entry.request_id}</td>
          <td class="font-mono text-[10.5px] text-base-content/50">{entry.ip}</td>
        </tr>
      {:else}
        <tr>
          <td colspan="7" class="py-10 text-center text-sm text-base-content/50">
            Tidak ada entri yang cocok.
          </td>
        </tr>
      {/each}
    </tbody>
  </Table>
</Panel>

<p class="mt-3 text-[11px] text-base-content/40">
  Retensi minimum 1 tahun. Audit tidak dapat diubah atau dihapus dari UI.
</p>
