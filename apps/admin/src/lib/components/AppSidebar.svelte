<script lang="ts">
  import { page } from '$app/state';
  import { navSections } from '#lib/nav.ts';
  import Icon from './Icon.svelte';

  let {
    notificationCount = 0,
    requestCount = 0,
  }: { notificationCount?: number; requestCount?: number } = $props();

  const isActive = (href: string, deep = false): boolean => {
    if (page.url.pathname === href) return true;
    return deep && page.url.pathname.startsWith(`${href}/`);
  };

  const badgeCount = (badge?: 'notifications' | 'requests'): number =>
    badge === 'notifications' ? notificationCount : badge === 'requests' ? requestCount : 0;
</script>

<aside
  class="flex min-h-full w-72 flex-col bg-maw-sidebar px-3 pb-4 pt-5 text-maw-sidebar-ink"
  aria-label="Navigasi utama"
>
  <a href="/" class="mb-6 flex items-center gap-3 px-2">
    <span
      class="grid size-10 place-items-center rounded-[11px] bg-white/10 font-display text-[13px] font-extrabold tracking-wide text-white"
    >
      MAW
    </span>
    <span class="leading-tight">
      <b
        class="block font-display text-[13px] font-extrabold uppercase tracking-[0.08em] text-white"
      >
        Command Center
      </b>
      <small class="mt-0.5 block text-[9px] uppercase tracking-[0.22em] text-white/40">
        MAW Group
      </small>
    </span>
  </a>

  <nav class="flex-1 space-y-5 overflow-y-auto">
    {#each navSections as section}
      <div>
        <p class="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-white/35">
          {section.label}
        </p>
        <ul class="space-y-0.5">
          {#each section.items as item}
            {@const active = isActive(item.href, item.deep)}
            {@const count = badgeCount(item.badge)}
            <li>
              <a
                href={item.href}
                aria-current={active ? 'page' : undefined}
                class="flex items-center gap-3 rounded-field px-3 py-2 text-[13.5px] transition-colors {active
                  ? 'bg-maw-sidebar-active font-semibold text-white'
                  : 'text-maw-sidebar-ink/85 hover:bg-white/5 hover:text-white'}"
              >
                <Icon icon={item.icon} size={17} />
                <span class="flex-1">{item.label}</span>
                {#if count > 0}
                  <span
                    class="badge badge-xs border-0 {active
                      ? 'bg-white/20 text-white'
                      : 'bg-white/10 text-white/80'}"
                  >
                    {count}
                  </span>
                {/if}
              </a>
            </li>
          {/each}
        </ul>
      </div>
    {/each}
  </nav>

  <div class="mt-4 rounded-box bg-white/5 p-3 text-[11.5px]">
    <div class="flex items-center gap-2 text-white/85">
      <span class="size-2 rounded-full bg-success"></span>
      <span>cc-api sehat</span>
      <span class="ml-auto text-white/35">demo</span>
    </div>
    <p class="mt-1.5 text-white/35">v0.1.0 · scaffold admin</p>
  </div>
</aside>
