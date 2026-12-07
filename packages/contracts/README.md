# @cc/contracts

DTO bersama untuk **cc-api** dan **cc-web/cc-admin**. Kontrak eksternal memakai `snake_case`
sesuai standar API Command Center.

- cc-api mengimpor tipe untuk memetakan hasil Prisma ke respons HTTP.
- cc-admin hanya memakai `import type`; paket ini tidak memiliki runtime, Prisma, atau akses
  database.
- `apps/admin/src/lib/types.ts` me-re-export tipe domain dari sini agar komponen Svelte tidak
  berubah.

Saat ini paket berisi DTO baca untuk unit, ringkasan grup, keuangan, proyek, request, opportunity,
KPI, pengguna, role, audit, notifikasi, dan integrasi, plus tipe payload JSONB cache BU.

Selanjutnya schema TypeBox untuk validasi request/response Elysia dapat ditambahkan di paket ini
agar OpenAPI dan tipe frontend berasal dari satu sumber.
