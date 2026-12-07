<script lang="ts">
  import DemoNotice from '#lib/components/DemoNotice.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import PageHeader from '#lib/components/PageHeader.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Table from '#lib/components/Table.svelte';
  import { initials, relativeTime } from '#lib/utils/format.ts';

  let { data } = $props();

  let query = $state('');

  const users = $derived(
    data.users.data.filter((user) => {
      const needle = query.trim().toLowerCase();
      return (
        !needle ||
        user.name.toLowerCase().includes(needle) ||
        user.email.toLowerCase().includes(needle) ||
        user.units.some((unit) => unit.toLowerCase().includes(needle))
      );
    }),
  );
</script>

<svelte:head>
  <title>People & role · MAW Command Center</title>
</svelte:head>

<PageHeader
  eyebrow="Identitas & akses"
  title="People & role"
  description="Pengguna, role grup, dan unit yang dapat diakses. Otorisasi default deny per aksi."
>
  {#snippet actions()}
    <button
      type="button"
      class="btn btn-primary btn-sm"
      disabled
      title="Undangan tersedia setelah cc-api aktif"
    >
      <Icon icon="lucide:user-plus" size={15} />
      Undang pengguna
    </button>
  {/snippet}
</PageHeader>

<DemoNotice demo={data.users.demo} error={data.users.error} />

<div class="mb-4 flex items-center gap-2">
  <label class="input input-sm w-full max-w-xs rounded-field border-base-300 bg-base-100">
    <Icon icon="lucide:search" size={15} class="text-base-content/40" />
    <input
      type="search"
      placeholder="Cari nama, email, unit…"
      bind:value={query}
      aria-label="Cari pengguna"
    />
  </label>
  <p class="ml-auto text-xs text-base-content/55">{users.length} pengguna</p>
</div>

<div class="grid gap-5 xl:grid-cols-3">
  <Panel class="xl:col-span-2" padded={false}>
    <Table>
      <thead>
        <tr>
          <th>Pengguna</th>
          <th>Role</th>
          <th>Unit</th>
          <th>Status</th>
          <th class="text-right">Terakhir aktif</th>
        </tr>
      </thead>
      <tbody>
        {#each users as user}
          <tr>
            <td>
              <div class="flex items-center gap-2.5">
                <span
                  class="grid size-8 shrink-0 place-items-center rounded-full bg-maw-sage text-[10px] font-bold text-maw-ink"
                >
                  {initials(user.name)}
                </span>
                <div class="min-w-0">
                  <p class="truncate font-semibold">{user.name}</p>
                  <p class="truncate text-[11px] text-base-content/50">{user.email}</p>
                </div>
              </div>
            </td>
            <td>
              <div class="flex flex-wrap gap-1">
                {#each user.roles as role}
                  <span class="badge badge-xs badge-ghost">{role.replaceAll('_', ' ')}</span>
                {/each}
              </div>
            </td>
            <td class="text-xs">{user.units.join(', ') || '—'}</td>
            <td><StatusBadge status={user.status} /></td>
            <td class="whitespace-nowrap text-right text-xs text-base-content/55">
              {relativeTime(user.last_active_at)}
            </td>
          </tr>
        {/each}
      </tbody>
    </Table>
  </Panel>

  <Panel title="Role grup" description="Role menentukan permission per aksi.">
    <ul class="space-y-4">
      {#each data.roles.data as role}
        <li class="border-b border-base-300 pb-4 last:border-0 last:pb-0">
          <div class="flex items-center justify-between gap-2">
            <p class="text-[13px] font-semibold">{role.name}</p>
            <span class="badge badge-xs badge-ghost">{role.code}</span>
          </div>
          <div class="mt-1.5 flex flex-wrap gap-1">
            {#each role.permissions as permission}
              <span
                class="rounded bg-base-200 px-1.5 py-0.5 font-mono text-[10px] text-base-content/60"
              >
                {permission}
              </span>
            {/each}
          </div>
        </li>
      {/each}
    </ul>
  </Panel>
</div>
