<script lang="ts">
  import DemoNotice from '#lib/components/DemoNotice.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import PageHeader from '#lib/components/PageHeader.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Table from '#lib/components/Table.svelte';
  import { formatNumber, relativeTime } from '#lib/utils/format.ts';

  let { data } = $props();

  const users = $derived(data.users.data);
</script>

<svelte:head>
  <title>Pengguna · MAW Command Center</title>
</svelte:head>

<PageHeader
  eyebrow="Administrasi"
  title="Pengaturan pengguna"
  description="Kelola akun Better Auth, role grup, dan akses unit. Perubahan sensitif diaudit."
>
  {#snippet actions()}
    <button
      type="button"
      class="btn btn-primary btn-sm"
      disabled
      title="Tersedia setelah cc-api aktif"
    >
      <Icon icon="lucide:user-plus" size={15} />
      Tambah pengguna
    </button>
  {/snippet}
</PageHeader>

<DemoNotice demo={data.users.demo} error={data.users.error} />

<div class="grid gap-4 sm:grid-cols-3">
  <div class="rounded-box border border-base-300 bg-base-100 p-4">
    <p class="text-xs uppercase tracking-[0.08em] text-base-content/50">Total pengguna</p>
    <p class="mt-1 font-display text-2xl font-extrabold">{formatNumber(users.length)}</p>
  </div>
  <div class="rounded-box border border-base-300 bg-base-100 p-4">
    <p class="text-xs uppercase tracking-[0.08em] text-base-content/50">Aktif</p>
    <p class="mt-1 font-display text-2xl font-extrabold">
      {formatNumber(users.filter((user) => user.status === 'ACTIVE').length)}
    </p>
  </div>
  <div class="rounded-box border border-base-300 bg-base-100 p-4">
    <p class="text-xs uppercase tracking-[0.08em] text-base-content/50">Role tersedia</p>
    <p class="mt-1 font-display text-2xl font-extrabold">
      {formatNumber(data.roles.data.length)}
    </p>
  </div>
</div>

<Panel class="mt-5" padded={false}>
  <Table>
    <thead>
      <tr>
        <th>Pengguna</th>
        <th>Role</th>
        <th>Unit</th>
        <th>Status</th>
        <th class="text-right">Terakhir aktif</th>
        <th class="text-right">Aksi</th>
      </tr>
    </thead>
    <tbody>
      {#each users as user}
        <tr>
          <td>
            <p class="font-semibold">{user.name}</p>
            <p class="text-[11px] text-base-content/50">{user.email}</p>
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
          <td class="text-right">
            <button type="button" class="btn btn-ghost btn-xs" disabled>Ubah</button>
          </td>
        </tr>
      {/each}
    </tbody>
  </Table>
</Panel>

<Panel class="mt-5" title="Matriks role" description="Role dan permission yang melekat.">
  <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
    {#each data.roles.data as role}
      <div class="rounded-box border border-base-300 p-3.5">
        <div class="flex items-center justify-between gap-2">
          <p class="text-[13px] font-semibold">{role.name}</p>
          <span class="badge badge-xs badge-ghost">{role.code}</span>
        </div>
        <div class="mt-2 flex flex-wrap gap-1">
          {#each role.permissions as permission}
            <span
              class="rounded bg-base-200 px-1.5 py-0.5 font-mono text-[10px] text-base-content/60"
            >
              {permission}
            </span>
          {/each}
        </div>
      </div>
    {/each}
  </div>
</Panel>
