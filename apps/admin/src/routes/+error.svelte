<script lang="ts">
  import { page } from '$app/state';
  import Icon from '#lib/components/Icon.svelte';

  const title = $derived(page.status === 404 ? 'Halaman tidak ditemukan' : 'Terjadi kesalahan');
  const message = $derived(
    page.error?.message ??
      (page.status === 404
        ? 'Rute yang Anda tuju tidak tersedia di Command Center.'
        : 'Permintaan gagal diproses. Coba muat ulang halaman.'),
  );
</script>

<svelte:head>
  <title>{title} · MAW Command Center</title>
</svelte:head>

<div class="grid min-h-screen place-items-center bg-base-200 px-6">
  <div class="w-full max-w-md rounded-box border border-base-300 bg-base-100 p-8 text-center">
    <span class="mx-auto grid size-12 place-items-center rounded-full bg-error/10 text-error">
      <Icon icon="lucide:unplug" size={22} />
    </span>
    <p class="mt-4 font-display text-4xl font-extrabold">{page.status}</p>
    <h1 class="mt-1 text-lg font-bold">{title}</h1>
    <p class="mt-2 text-sm text-base-content/60">{message}</p>
    <div class="mt-6 flex justify-center gap-2">
      <a class="btn btn-primary btn-sm" href="/">Kembali ke dashboard</a>
      <button type="button" class="btn btn-outline btn-sm" onclick={() => location.reload()}>
        Muat ulang
      </button>
    </div>
  </div>
</div>
