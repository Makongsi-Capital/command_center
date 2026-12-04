<script lang="ts">
  import DemoNotice from '#lib/components/DemoNotice.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import PageHeader from '#lib/components/PageHeader.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import StatCard from '#lib/components/StatCard.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Table from '#lib/components/Table.svelte';
  import { formatNumber, relativeTime } from '#lib/utils/format.ts';

  let { data, form } = $props();

  const integrations = $derived(data.integrations.data);
  const failing = $derived(integrations.filter((item) => item.failed_runs_24h > 0));
  const pending = $derived(integrations.reduce((sum, item) => sum + item.pending_records, 0));
</script>

<svelte:head>
  <title>Integrasi · MAW Command Center</title>
</svelte:head>

<PageHeader
  eyebrow="Integration hub"
  title="Integrasi unit"
  description="Client OAuth2, versi kontrak, cursor sinkronisasi, dan kegagalan per unit."
/>

<DemoNotice demo={data.integrations.demo} error={data.integrations.error} />

{#if form?.message}
  <div
    role="status"
    class="alert mb-5 rounded-box text-sm {form.success ? 'alert-success' : 'alert-error'}"
  >
    <Icon icon={form.success ? 'lucide:circle-check' : 'lucide:circle-alert'} size={17} />
    <span>{form.message}</span>
  </div>
{/if}

<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
  <StatCard
    label="Unit terdaftar"
    value={formatNumber(integrations.length)}
    hint="registry"
    icon="lucide:building-2"
  />
  <StatCard
    label="Unit bermasalah"
    value={formatNumber(failing.length)}
    hint="gagal dalam 24 jam"
    icon="lucide:triangle-alert"
    tone={failing.length > 0 ? 'critical' : 'default'}
  />
  <StatCard
    label="Record tertunda"
    value={formatNumber(pending)}
    hint="menunggu sinkronisasi"
    icon="lucide:database"
    tone={pending > 0 ? 'warning' : 'default'}
  />
  <StatCard
    label="Kontrak"
    value="v1"
    hint="BU API standard"
    icon="lucide:file-json"
  />
</div>

<Panel class="mt-5" title="Status per unit" description="Sinkronisasi L1 dan change feed." padded={false}>
  <Table>
    <thead>
      <tr>
        <th>Unit</th>
        <th>Status</th>
        <th>OpenAPI</th>
        <th>Sinkron terakhir</th>
        <th class="text-right">Pending</th>
        <th class="text-right">Gagal 24h</th>
        <th class="text-right">Aksi</th>
      </tr>
    </thead>
    <tbody>
      {#each integrations as integration}
        <tr>
          <td>
            <p class="font-semibold">{integration.unit_name}</p>
            <p class="text-[11px] uppercase tracking-[0.08em] text-base-content/45">
              {integration.unit_code}
            </p>
          </td>
          <td><StatusBadge status={integration.status} /></td>
          <td class="text-xs">{integration.openapi_version}</td>
          <td class="whitespace-nowrap text-xs text-base-content/60">
            {relativeTime(integration.last_sync_at)}
            {#if integration.cursor}
              <span class="block max-w-40 truncate font-mono text-[10px] text-base-content/40">
                {integration.cursor}
              </span>
            {/if}
          </td>
          <td class="text-right text-xs tabular-nums">{integration.pending_records}</td>
          <td class="text-right">
            <span class:text-error={integration.failed_runs_24h > 0} class="text-xs font-semibold">
              {integration.failed_runs_24h}
            </span>
          </td>
          <td class="text-right">
            <form method="POST" action="?/sync">
              <input type="hidden" name="unit_code" value={integration.unit_code} />
              <button
                type="submit"
                class="btn btn-ghost btn-xs"
                disabled={integration.status === 'UNREGISTERED'}
              >
                <Icon icon="lucide:refresh-cw" size={13} />
                Sinkron
              </button>
            </form>
          </td>
        </tr>
      {/each}
    </tbody>
  </Table>
</Panel>

<p class="mt-3 text-[11px] text-base-content/40">
  Secret client tidak pernah ditampilkan. Rotasi secret dilakukan lewat prosedur terpisah dan
  dicatat di audit log.
</p>
