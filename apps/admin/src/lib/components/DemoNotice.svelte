<script lang="ts">
  import Icon from './Icon.svelte';

  let { demo = false, error = null }: { demo?: boolean; error?: string | null } = $props();
</script>

{#if error}
  <div class="alert alert-warning mb-5 items-start rounded-box text-sm">
    <Icon icon="lucide:triangle-alert" size={18} class="mt-0.5 shrink-0" />
    <div>
      <p class="font-semibold">cc-api belum dapat dihubungi</p>
      <p class="mt-0.5 text-xs opacity-80">{error}. Menampilkan dataset demo.</p>
    </div>
  </div>
{:else if demo}
  <div
    class="mb-5 flex items-center gap-2 rounded-field border border-base-300 bg-base-200/70 px-3 py-2 text-xs text-base-content/60"
  >
    <Icon icon="lucide:flask-conical" size={15} />
    <span>Mode demo — data contoh, belum tersambung ke cc-api.</span>
  </div>
{/if}
