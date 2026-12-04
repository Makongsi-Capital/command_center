<script lang="ts">
  import AppSidebar from '#lib/components/AppSidebar.svelte';
  import AppTopbar from '#lib/components/AppTopbar.svelte';

  let { data, children } = $props();
</script>

<div class="drawer lg:drawer-open">
  <input id="app-drawer" type="checkbox" class="drawer-toggle" />

  <div class="drawer-content flex min-h-screen flex-col bg-base-200">
    <AppTopbar
      user={data.user}
      demoMode={data.demoMode}
      notificationCount={data.notificationCount}
    />

    <main class="flex-1">
      <div class="page-container">
        {@render children()}
      </div>
    </main>

    <footer class="border-t border-base-300 px-4 py-4 text-[11px] text-base-content/45 md:px-8">
      MAW Group Command Center · Data operasional dimiliki masing-masing unit usaha
    </footer>
  </div>

  <div class="drawer-side z-40">
    <label for="app-drawer" class="drawer-overlay" aria-label="Tutup navigasi"></label>
    <AppSidebar notificationCount={data.notificationCount} requestCount={data.requestCount} />
  </div>
</div>
