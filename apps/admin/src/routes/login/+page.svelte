<script lang="ts">
  import { goto } from '$app/navigation';
  import Icon from '#lib/components/Icon.svelte';

  let { data } = $props();

  let email = $state('');
  let password = $state('');
  let error = $state<string | null>(null);
  let pending = $state(false);

  const signIn = async (event: SubmitEvent): Promise<void> => {
    event.preventDefault();
    error = null;
    pending = true;

    try {
      const response = await fetch('/api/auth/sign-in/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        error =
          response.status === 401 || response.status === 400
            ? 'Email atau kata sandi tidak sesuai.'
            : `Gagal masuk (${response.status}). Periksa apakah cc-api berjalan.`;
        return;
      }

      await goto(data.redirectTo, { refreshAll: true });
    } catch {
      error = 'cc-api tidak dapat dihubungi. Gunakan mode demo untuk meninjau antarmuka.';
    } finally {
      pending = false;
    }
  };

  const enterDemo = async (): Promise<void> => {
    document.cookie = 'cc_demo_signed_out=; path=/; max-age=0';
    await goto(data.redirectTo, { refreshAll: true });
  };
</script>

<svelte:head>
  <title>Masuk · MAW Command Center</title>
</svelte:head>

<div class="grid min-h-screen lg:grid-cols-[1.05fr_0.95fr]">
  <section
    class="relative hidden flex-col justify-between overflow-hidden bg-maw-sidebar p-10 text-white lg:flex xl:p-14"
  >
    <div
      class="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-white/5 blur-2xl"
    ></div>
    <div
      class="pointer-events-none absolute -bottom-32 -left-20 size-[28rem] rounded-full bg-maw-sage/10 blur-3xl"
    ></div>

    <div class="relative flex items-center gap-3">
      <span
        class="grid size-11 place-items-center rounded-xl bg-white/10 font-display text-sm font-extrabold"
      >
        MAW
      </span>
      <div class="leading-tight">
        <p class="font-display text-sm font-extrabold uppercase tracking-[0.08em]">
          Command Center
        </p>
        <p class="text-[10px] uppercase tracking-[0.24em] text-white/40">MAW Group</p>
      </div>
    </div>

    <div class="relative max-w-lg">
      <p class="mb-3 text-[10.5px] font-semibold uppercase tracking-[0.2em] text-white/45">
        Tata kelola grup
      </p>
      <h1 class="font-display text-4xl font-extrabold leading-[1.1] xl:text-5xl">
        Satu pintu untuk melihat dan mengendalikan grup.
      </h1>
      <p class="mt-5 max-w-md text-sm leading-relaxed text-white/65">
        Konsolidasi keuangan, registry unit, KPI, dan workflow lintas unit — dibaca dari API unit,
        dikelola sebagai satu kebenaran tata kelola.
      </p>

      <dl class="mt-10 grid max-w-md grid-cols-3 gap-4 border-t border-white/10 pt-6">
        <div>
          <dt class="text-[10px] uppercase tracking-[0.14em] text-white/40">Unit terdaftar</dt>
          <dd class="mt-1 font-display text-2xl font-extrabold">7</dd>
        </div>
        <div>
          <dt class="text-[10px] uppercase tracking-[0.14em] text-white/40">Proyek aktif</dt>
          <dd class="mt-1 font-display text-2xl font-extrabold">34</dd>
        </div>
        <div>
          <dt class="text-[10px] uppercase tracking-[0.14em] text-white/40">Kesegaran data</dt>
          <dd class="mt-1 font-display text-2xl font-extrabold">96%</dd>
        </div>
      </dl>
    </div>

    <p class="relative text-[11px] text-white/30">
      Data operasional tetap milik masing-masing unit usaha. Command Center hanya membaca melalui
      API.
    </p>
  </section>

  <section class="flex items-center justify-center bg-base-200 px-5 py-12 sm:px-8">
    <div class="w-full max-w-sm">
      <div class="mb-8 flex items-center gap-3 lg:hidden">
        <span
          class="grid size-10 place-items-center rounded-xl bg-maw-sidebar font-display text-[12px] font-extrabold text-white"
        >
          MAW
        </span>
        <div class="leading-tight">
          <p class="font-display text-sm font-extrabold uppercase tracking-[0.08em]">
            Command Center
          </p>
          <p class="text-[9px] uppercase tracking-[0.22em] text-base-content/45">MAW Group</p>
        </div>
      </div>

      <p class="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
        Selamat datang
      </p>
      <h2 class="mt-1 font-display text-2xl font-extrabold">Masuk ke Command Center</h2>
      <p class="mt-1.5 text-sm text-base-content/60">
        Gunakan akun yang terdaftar di Better Auth untuk mengakses data grup.
      </p>

      {#if error}
        <div role="alert" class="alert alert-error mt-5 items-start text-sm">
          <Icon icon="lucide:circle-alert" size={17} class="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      {/if}

      <form class="mt-6 space-y-4" onsubmit={signIn}>
        <label class="form-control block">
          <span class="mb-1.5 block text-xs font-semibold text-base-content/70">Email</span>
          <input
            class="input w-full rounded-field border-base-300 bg-base-100"
            type="email"
            name="email"
            autocomplete="username"
            placeholder="nama@mawgroup.co.id"
            bind:value={email}
            required
          />
        </label>

        <label class="form-control block">
          <span class="mb-1.5 block text-xs font-semibold text-base-content/70">Kata sandi</span>
          <input
            class="input w-full rounded-field border-base-300 bg-base-100"
            type="password"
            name="password"
            autocomplete="current-password"
            placeholder="••••••••"
            bind:value={password}
            required
          />
        </label>

        <button class="btn btn-primary w-full" type="submit" disabled={pending}>
          {#if pending}
            <span class="loading loading-spinner loading-sm"></span>
            Memeriksa…
          {:else}
            Masuk
            <Icon icon="lucide:arrow-right" size={16} />
          {/if}
        </button>
      </form>

      {#if data.demoMode}
        <div class="divider my-6 text-[10px] uppercase tracking-[0.16em] text-base-content/35">
          atau
        </div>
        <button type="button" class="btn btn-outline w-full" onclick={enterDemo}>
          <Icon icon="lucide:flask-conical" size={16} />
          Masuk dengan data demo
        </button>
        <p class="mt-2 text-center text-[11px] text-base-content/45">
          Mode scaffold: belum ada cc-api. Data contoh tidak disimpan.
        </p>
      {/if}

      <p class="mt-8 text-center text-[11px] text-base-content/45">
        Sesi dikelola Better Auth · cookie HttpOnly · akses default deny
      </p>
    </div>
  </section>
</div>
