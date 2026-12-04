import { defineEnvVars } from '@sveltejs/kit/env';

/**
 * Variabel lingkungan yang dibaca app. Nilai default di sini menjaga perilaku
 * lama ketika `.env` di root monorepo belum diisi.
 */
export const variables = defineEnvVars({
  API_INTERNAL_URL: {
    description: 'Alamat internal cc-api. Hanya dipakai dari server SvelteKit.',
    schema: (value) => value ?? 'http://localhost:3000',
  },
  USE_DEMO_DATA: {
    description: 'Pakai dataset demo selama cc-api belum berjalan.',
    schema: (value) => value === 'true',
  },
  DEV_AUTH_BYPASS: {
    description: 'Izinkan sesi demo tanpa cc-api. WAJIB false di produksi.',
    schema: (value) => value === 'true',
  },
});
