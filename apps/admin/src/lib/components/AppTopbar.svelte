<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import type { SessionUser } from '#lib/types.ts';
  import { initials } from '#lib/utils/format.ts';
  import Icon from './Icon.svelte';

  let {
    user,
    demoMode = false,
    notificationCount = 0,
  }: {
    user: SessionUser;
    demoMode?: boolean;
    notificationCount?: number;
  } = $props();

  let theme = $state('maw');

  onMount(() => {
    theme = document.documentElement.dataset.theme ?? 'maw';
  });

  const toggleTheme = (): void => {
    theme = theme === 'maw' ? 'maw-dark' : 'maw';
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('cc-theme', theme);
    } catch {
      // Abaikan bila localStorage tidak tersedia.
    }
  };

  const signOut = async (): Promise<void> => {
    if (demoMode) {
      document.cookie = 'cc_demo_signed_out=1; path=/; max-age=3600; samesite=lax';
      await goto('/login');
      return;
    }

    try {
      await fetch('/api/auth/sign-out', { method: 'POST' });
    } finally {
      await goto('/login');
    }
  };
</script>

<header
  class="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-base-300 bg-base-100/95 px-4 backdrop-blur md:px-6"
>
  <label
    for="app-drawer"
    class="btn btn-ghost btn-square btn-sm lg:hidden"
    aria-label="Buka navigasi"
  >
    <Icon icon="lucide:menu" size={19} />
  </label>

  <div class="hidden min-w-0 flex-1 items-center gap-2 md:flex">
    <div class="relative w-full max-w-md">
      <span
        class="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-base-content/40"
      >
        <Icon icon="lucide:search" size={16} />
      </span>
      <input
        type="search"
        class="input input-sm w-full rounded-field border-base-300 bg-base-200/70 pl-9 text-[13px]"
        placeholder="Cari unit, proyek, request…"
        aria-label="Pencarian global"
      />
      <kbd class="kbd kbd-xs absolute right-2.5 top-1/2 hidden -translate-y-1/2 lg:inline-flex">
        ⌘K
      </kbd>
    </div>
  </div>

  <div class="ml-auto flex items-center gap-1.5">
    {#if demoMode}
      <span class="badge badge-sm badge-ghost hidden text-base-content/60 sm:inline-flex">
        Data demo
      </span>
    {/if}

    <a
      href="/notifications"
      class="btn btn-ghost btn-circle btn-sm"
      aria-label={`Notifikasi (${notificationCount} belum dibaca)`}
    >
      <span class="indicator">
        <Icon icon="lucide:bell" size={18} />
        {#if notificationCount > 0}
          <span class="badge badge-xs badge-error indicator-item border-0 text-[9px] text-white">
            {notificationCount}
          </span>
        {/if}
      </span>
    </a>

    <button
      type="button"
      class="btn btn-ghost btn-circle btn-sm"
      onclick={toggleTheme}
      aria-label={theme === 'maw' ? 'Aktifkan tema gelap' : 'Aktifkan tema terang'}
    >
      <Icon icon={theme === 'maw' ? 'lucide:moon' : 'lucide:sun'} size={18} />
    </button>

    <div class="mx-1 h-6 w-px bg-base-300"></div>

    <div class="dropdown dropdown-end">
      <button
        type="button"
        tabindex="0"
        class="flex items-center gap-2 rounded-field px-1.5 py-1 text-left hover:bg-base-200"
        aria-label="Menu pengguna"
      >
        <span
          class="grid size-8 place-items-center rounded-full bg-maw-sage font-display text-[11px] font-bold text-maw-ink dark:bg-secondary"
        >
          {initials(user.name)}
        </span>
        <span class="hidden leading-tight lg:block">
          <span class="block max-w-40 truncate text-[13px] font-semibold">{user.name}</span>
          <span class="block text-[10.5px] uppercase tracking-[0.08em] text-base-content/50">
            {user.roles[0]?.replaceAll('_', ' ') ?? 'pengguna'}
          </span>
        </span>
        <Icon icon="lucide:chevron-down" size={14} class="hidden text-base-content/40 lg:block" />
      </button>

      <ul
        class="dropdown-content menu z-50 mt-2 w-60 rounded-box border border-base-300 bg-base-100 p-2 shadow-lg"
      >
        <li class="menu-title -mb-1 flex items-center justify-between">
          <span>{user.email}</span>
        </li>
        <li><a href="/people">Profil & akses</a></li>
        <li><a href="/settings/users">Pengaturan pengguna</a></li>
        <li><a href="/settings/integrations">Integrasi & sinkronisasi</a></li>
        <li>
          <button type="button" class="text-error" onclick={signOut}>
            <Icon icon="lucide:log-out" size={15} />
            Keluar
          </button>
        </li>
      </ul>
    </div>
  </div>
</header>
