import type { FinanceEntryPayload, UnitSummaryPayload } from '@cc/contracts';
import type { Prisma } from '../generated/prisma/client.ts';
import type { UnitStatus } from '../generated/prisma/enums.ts';
import { createPrismaClient } from '../src/index.ts';

const databaseUrl = process.env.DATABASE_URL ?? 'postgresql://cc:cc@localhost:5434/cc';
const prisma = createPrismaClient({ connectionString: databaseUrl });

const day = 86_400_000;
const now = Date.now();
const ago = (days: number): Date => new Date(now - days * day);
const ahead = (days: number): Date => new Date(now + days * day);
const iso = (date: Date): string => date.toISOString();
const period = new Date(now).toISOString().slice(0, 7);
const json = (value: unknown): Prisma.InputJsonValue => value as Prisma.InputJsonValue;

interface UnitSeed {
  code: string;
  name: string;
  slug: string;
  type: string;
  status: UnitStatus;
  appUrl: string;
  capabilities: string[];
  openapiVersion: string | null;
  summary: UnitSummaryPayload;
}

const unitSeeds: UnitSeed[] = [
  {
    code: 'GROUP',
    name: 'MAW Group',
    slug: 'group',
    type: 'Holding',
    status: 'ACTIVE',
    appUrl: '',
    capabilities: [],
    openapiVersion: null,
    summary: {
      revenue: 0,
      intercompany: 0,
      receivables: 1_320_000_000,
      payables: 960_000_000,
      cash: 3_240_000_000,
      active_projects: 0,
      last_synced_at: iso(ago(0.02)),
      stale_since: null,
      open_errors: 0,
      last_error_at: null,
    },
  },
  {
    code: 'KENDALI',
    name: 'KENDALI Natara',
    slug: 'kendali',
    type: 'Konstruksi',
    status: 'ACTIVE',
    appUrl: 'https://kendali.mawgroup.co.id',
    capabilities: ['projects', 'finance', 'workforce', 'procurement'],
    openapiVersion: 'v1.3.0',
    summary: {
      revenue: 78_400_000_000,
      intercompany: 14_200_000_000,
      receivables: 18_200_000_000,
      payables: 9_400_000_000,
      cash: 22_100_000_000,
      active_projects: 12,
      last_synced_at: iso(ago(0.02)),
      stale_since: null,
      open_errors: 0,
      last_error_at: null,
    },
  },
  {
    code: 'TAJAMA',
    name: 'TAJAMA',
    slug: 'tajama',
    type: 'Properti & Realty',
    status: 'ACTIVE',
    appUrl: 'https://tajama.mawgroup.co.id',
    capabilities: ['projects', 'finance', 'sales'],
    openapiVersion: 'v1.3.0',
    summary: {
      revenue: 46_250_000_000,
      intercompany: 6_800_000_000,
      receivables: 9_100_000_000,
      payables: 6_200_000_000,
      cash: 14_300_000_000,
      active_projects: 7,
      last_synced_at: iso(ago(0.1)),
      stale_since: null,
      open_errors: 1,
      last_error_at: iso(ago(0.3)),
    },
  },
  {
    code: 'BANGUN_NUSA',
    name: 'Bangun Nusa',
    slug: 'bangun-nusa',
    type: 'Konstruksi',
    status: 'CONFORMANT',
    appUrl: 'https://bangunnusa.mawgroup.co.id',
    capabilities: ['projects', 'finance', 'workforce'],
    openapiVersion: 'v1.3.0',
    summary: {
      revenue: 31_900_000_000,
      intercompany: 3_400_000_000,
      receivables: 6_400_000_000,
      payables: 3_100_000_000,
      cash: 8_200_000_000,
      active_projects: 6,
      last_synced_at: iso(ago(1.4)),
      stale_since: iso(ago(0.4)),
      open_errors: 2,
      last_error_at: iso(ago(0.6)),
    },
  },
  {
    code: 'ATI',
    name: 'ATI',
    slug: 'ati',
    type: 'Interior & Arsitektur',
    status: 'ACTIVE',
    appUrl: 'https://ati.mawgroup.co.id',
    capabilities: ['projects', 'design', 'finance'],
    openapiVersion: 'v1.3.0',
    summary: {
      revenue: 18_600_000_000,
      intercompany: 2_100_000_000,
      receivables: 4_200_000_000,
      payables: 2_000_000_000,
      cash: 6_100_000_000,
      active_projects: 5,
      last_synced_at: iso(ago(0.3)),
      stale_since: null,
      open_errors: 0,
      last_error_at: null,
    },
  },
  {
    code: 'DAARP',
    name: 'Ruaka Studio / DAARP',
    slug: 'daarp',
    type: 'Desain',
    status: 'CONFORMANT',
    appUrl: 'https://daarp.mawgroup.co.id',
    capabilities: ['projects', 'design'],
    openapiVersion: 'v1.3.0',
    summary: {
      revenue: 9_600_000_000,
      intercompany: 900_000_000,
      receivables: 2_600_000_000,
      payables: 1_900_000_000,
      cash: 5_000_000_000,
      active_projects: 4,
      last_synced_at: iso(ago(2.2)),
      stale_since: iso(ago(1.1)),
      open_errors: 3,
      last_error_at: iso(ago(0.2)),
    },
  },
  {
    code: 'AZETTA',
    name: 'AZETTA',
    slug: 'azetta',
    type: 'Manufaktur',
    status: 'PENDING',
    appUrl: 'https://azetta.mawgroup.co.id',
    capabilities: ['materials'],
    openapiVersion: null,
    summary: {
      revenue: 0,
      intercompany: 0,
      receivables: 0,
      payables: 0,
      cash: 0,
      active_projects: 0,
      last_synced_at: null,
      stale_since: null,
      open_errors: 0,
      last_error_at: null,
    },
  },
  {
    code: 'HERFEE',
    name: 'HERFEE',
    slug: 'herfee',
    type: 'Retail',
    status: 'UNREGISTERED',
    appUrl: '',
    capabilities: [],
    openapiVersion: null,
    summary: {
      revenue: 0,
      intercompany: 0,
      receivables: 0,
      payables: 0,
      cash: 0,
      active_projects: 0,
      last_synced_at: null,
      stale_since: null,
      open_errors: 0,
      last_error_at: null,
    },
  },
];

const financeSeeds: Record<string, Omit<FinanceEntryPayload, 'period'>> = {
  KENDALI: {
    revenue: 78_400_000_000,
    intercompany: 14_200_000_000,
    cost: 61_300_000_000,
    elimination: 12_400_000_000,
  },
  TAJAMA: {
    revenue: 46_250_000_000,
    intercompany: 6_800_000_000,
    cost: 33_100_000_000,
    elimination: 5_900_000_000,
  },
  BANGUN_NUSA: {
    revenue: 31_900_000_000,
    intercompany: 3_400_000_000,
    cost: 25_800_000_000,
    elimination: 3_000_000_000,
  },
  ATI: {
    revenue: 18_600_000_000,
    intercompany: 2_100_000_000,
    cost: 12_900_000_000,
    elimination: 1_900_000_000,
  },
  DAARP: {
    revenue: 9_600_000_000,
    intercompany: 900_000_000,
    cost: 6_450_000_000,
    elimination: 900_000_000,
  },
};

const roleSeeds = [
  {
    code: 'system_admin',
    name: 'System Administrator',
    permissions: ['user.read', 'user.write', 'unit.write', 'integration.run', 'audit.read'],
  },
  {
    code: 'board',
    name: 'Direksi',
    permissions: ['user.read', 'unit.read', 'kpi.read', 'audit.read'],
  },
  {
    code: 'head_bu',
    name: 'Head of Business Unit',
    permissions: ['unit.read', 'kpi.read', 'kpi.write', 'request.write'],
  },
  {
    code: 'manager',
    name: 'Manager',
    permissions: ['unit.read', 'kpi.read', 'kpi.write', 'request.write'],
  },
  {
    code: 'finance',
    name: 'Finance',
    permissions: ['unit.read', 'finance.read', 'intercompany.write'],
  },
  {
    code: 'read_only',
    name: 'Read only',
    permissions: ['unit.read', 'kpi.read'],
  },
];

const userSeeds = [
  {
    id: 'usr_1',
    name: 'Rahmat Hidayat',
    email: 'direksi@mawgroup.co.id',
    status: 'ACTIVE' as const,
    lastActiveAt: ago(0.01),
    roles: ['board', 'system_admin'],
    units: ['GROUP'],
  },
  {
    id: 'usr_2',
    name: 'Sari Dewi',
    email: 'sari.dewi@mawgroup.co.id',
    status: 'ACTIVE' as const,
    lastActiveAt: ago(0.2),
    roles: ['head_bu', 'manager'],
    units: ['KENDALI'],
  },
  {
    id: 'usr_3',
    name: 'Budi Santoso',
    email: 'budi.santoso@mawgroup.co.id',
    status: 'ACTIVE' as const,
    lastActiveAt: ago(1.1),
    roles: ['manager'],
    units: ['TAJAMA'],
  },
  {
    id: 'usr_4',
    name: 'Nadia Putri',
    email: 'nadia.putri@mawgroup.co.id',
    status: 'ACTIVE' as const,
    lastActiveAt: ago(0.4),
    roles: ['head_bu'],
    units: ['ATI'],
  },
  {
    id: 'usr_5',
    name: 'Andi Pratama',
    email: 'andi.pratama@mawgroup.co.id',
    status: 'ACTIVE' as const,
    lastActiveAt: ago(2.5),
    roles: ['finance'],
    units: ['BANGUN_NUSA', 'GROUP'],
  },
  {
    id: 'usr_6',
    name: 'Yusuf Rahman',
    email: 'yusuf.rahman@mawgroup.co.id',
    status: 'INVITED' as const,
    lastActiveAt: ago(3.2),
    roles: ['manager'],
    units: ['DAARP'],
  },
  {
    id: 'usr_7',
    name: 'Lina Marlina',
    email: 'lina.marlina@mawgroup.co.id',
    status: 'SUSPENDED' as const,
    lastActiveAt: null,
    roles: ['read_only'],
    units: ['GROUP'],
  },
];

const positionSeeds = [
  { unit: 'GROUP', code: 'DIRUT', name: 'Direktur Utama', user: 'usr_1' },
  { unit: 'KENDALI', code: 'DIROPS', name: 'Direktur Operasi', user: 'usr_2' },
  { unit: 'TAJAMA', code: 'HEAD_PROJECT', name: 'Head of Project', user: 'usr_3' },
  { unit: 'ATI', code: 'DESIGN_DIR', name: 'Design Director', user: 'usr_4' },
  { unit: 'BANGUN_NUSA', code: 'FIN_MGR', name: 'Finance Manager', user: 'usr_5' },
  { unit: 'DAARP', code: 'STUDIO_LEAD', name: 'Studio Lead', user: 'usr_6' },
];

const kpiSeeds = [
  {
    code: 'REV_GROWTH',
    name: 'Pertumbuhan pendapatan',
    target: 15,
    unitLabel: '%',
    weight: 25,
    direction: 'HIGHER_IS_BETTER' as const,
    sourceType: 'BU_API' as const,
  },
  {
    code: 'GROSS_MARGIN',
    name: 'Marjin laba kotor',
    target: 18,
    unitLabel: '%',
    weight: 20,
    direction: 'HIGHER_IS_BETTER' as const,
    sourceType: 'BU_API' as const,
  },
  {
    code: 'DSO',
    name: 'Days sales outstanding',
    target: 45,
    unitLabel: 'hari',
    weight: 15,
    direction: 'LOWER_IS_BETTER' as const,
    sourceType: 'BU_API' as const,
  },
  {
    code: 'PROJECT_OTD',
    name: 'Proyek selesai tepat waktu',
    target: 90,
    unitLabel: '%',
    weight: 20,
    direction: 'HIGHER_IS_BETTER' as const,
    sourceType: 'BU_API' as const,
  },
  {
    code: 'SAFETY_LTIFR',
    name: 'LTIFR keselamatan kerja',
    target: 0.5,
    unitLabel: 'per 1 juta jam',
    weight: 10,
    direction: 'LOWER_IS_BETTER' as const,
    sourceType: 'MANUAL' as const,
  },
  {
    code: 'SYNC_FRESHNESS',
    name: 'Kesegaran data unit',
    target: 95,
    unitLabel: '%',
    weight: 10,
    direction: 'HIGHER_IS_BETTER' as const,
    sourceType: 'BU_API' as const,
  },
];

const projectSeeds = [
  {
    id: 'prj_1',
    project_code: 'MAW-TJM-2026-014',
    name: 'Tajama Residence Tahap II',
    owner_unit: 'TAJAMA',
    units: ['TAJAMA', 'KENDALI', 'ATI'],
    status: 'ACTIVE',
    progress: 68,
    contract_value: 142_000_000_000,
    updated_at: iso(ago(0.3)),
  },
  {
    id: 'prj_2',
    project_code: 'MAW-KDL-2026-031',
    name: 'Jalan Tol Seksi 4 — struktur',
    owner_unit: 'KENDALI',
    units: ['KENDALI', 'BANGUN_NUSA'],
    status: 'ACTIVE',
    progress: 41,
    contract_value: 268_500_000_000,
    updated_at: iso(ago(0.1)),
  },
  {
    id: 'prj_3',
    project_code: 'MAW-ATI-2026-009',
    name: 'Interior Menara Nusantara Lantai 12–15',
    owner_unit: 'ATI',
    units: ['ATI', 'DAARP'],
    status: 'ACTIVE',
    progress: 82,
    contract_value: 38_400_000_000,
    updated_at: iso(ago(0.5)),
  },
  {
    id: 'prj_4',
    project_code: 'MAW-BN-2026-008',
    name: 'Gudang Logistik Marunda',
    owner_unit: 'BANGUN_NUSA',
    units: ['BANGUN_NUSA'],
    status: 'ON_HOLD',
    progress: 24,
    contract_value: 57_800_000_000,
    updated_at: iso(ago(6)),
  },
  {
    id: 'prj_5',
    project_code: 'MAW-DRP-2026-002',
    name: 'Masterplan Kawasan Pantai Losari',
    owner_unit: 'DAARP',
    units: ['DAARP', 'TAJAMA'],
    status: 'PLANNING',
    progress: 12,
    contract_value: 9_200_000_000,
    updated_at: iso(ago(1.2)),
  },
  {
    id: 'prj_6',
    project_code: 'MAW-KDL-2025-077',
    name: 'Revitalisasi Pelabuhan Parepare',
    owner_unit: 'KENDALI',
    units: ['KENDALI', 'ATI'],
    status: 'COMPLETED',
    progress: 100,
    contract_value: 89_300_000_000,
    updated_at: iso(ago(18)),
  },
];

const intercompanySeeds = [
  {
    id: 'inv_1',
    pair_id: 'pair_1',
    from_unit: 'KENDALI',
    to_unit: 'TAJAMA',
    number: 'INV/KDL/TJM/2026/0412',
    issued_at: iso(ago(16)),
    due_at: iso(ahead(14)),
    amount: 8_450_000_000,
    status: 'SENT',
    difference: 0,
  },
  {
    id: 'inv_2',
    pair_id: 'pair_1',
    from_unit: 'TAJAMA',
    to_unit: 'KENDALI',
    number: 'INV/TJM/KDL/2026/0281',
    issued_at: iso(ago(15)),
    due_at: iso(ahead(15)),
    amount: 8_450_000_000,
    status: 'PARTIAL',
    difference: 1_200_000_000,
  },
  {
    id: 'inv_3',
    pair_id: 'pair_2',
    from_unit: 'BANGUN_NUSA',
    to_unit: 'KENDALI',
    number: 'INV/BN/KDL/2026/0198',
    issued_at: iso(ago(28)),
    due_at: iso(ahead(2)),
    amount: 3_150_000_000,
    status: 'PAID',
    difference: 0,
  },
  {
    id: 'inv_4',
    pair_id: 'pair_3',
    from_unit: 'ATI',
    to_unit: 'TAJAMA',
    number: 'INV/ATI/TJM/2026/0077',
    issued_at: iso(ago(9)),
    due_at: iso(ahead(21)),
    amount: 1_875_000_000,
    status: 'DRAFT',
    difference: 0,
  },
  {
    id: 'inv_5',
    pair_id: 'pair_4',
    from_unit: 'DAARP',
    to_unit: 'KENDALI',
    number: 'INV/DRP/KDL/2026/0031',
    issued_at: iso(ago(41)),
    due_at: iso(ago(11)),
    amount: 640_000_000,
    status: 'DISPUTED',
    difference: 90_000_000,
  },
];

const obligationSeeds = [
  {
    id: 'obl_1',
    unit_code: 'KENDALI',
    counterparty: 'Bank Mandiri — kredit modal kerja',
    kind: 'LOAN',
    due_at: iso(ahead(6)),
    amount: 12_500_000_000,
    status: 'DUE_SOON',
  },
  {
    id: 'obl_2',
    unit_code: 'TAJAMA',
    counterparty: 'PT Semen Nusantara',
    kind: 'PAYABLE',
    due_at: iso(ago(3)),
    amount: 2_140_000_000,
    status: 'OVERDUE',
  },
  {
    id: 'obl_3',
    unit_code: 'BANGUN_NUSA',
    counterparty: 'Kantor Pajak — PPN November',
    kind: 'TAX',
    due_at: iso(ahead(12)),
    amount: 860_000_000,
    status: 'OPEN',
  },
  {
    id: 'obl_4',
    unit_code: 'ATI',
    counterparty: 'PT Karya Interior',
    kind: 'RECEIVABLE',
    due_at: iso(ahead(4)),
    amount: 1_430_000_000,
    status: 'OPEN',
  },
  {
    id: 'obl_5',
    unit_code: 'DAARP',
    counterparty: 'Sewa studio Q4',
    kind: 'PAYABLE',
    due_at: iso(ago(20)),
    amount: 180_000_000,
    status: 'SETTLED',
  },
];

const requestSeeds = [
  {
    number: 'REQ/2026/12/0042',
    type: 'MANPOWER' as const,
    title: 'Tambah 12 tukang bekisting untuk Tajama Tahap II',
    from: 'TAJAMA',
    to: 'KENDALI',
    status: 'IN_PROGRESS' as const,
    priority: 'HIGH' as const,
    dueDate: ahead(9),
    owner: 'Ir. Budi Santoso',
    value: 1_440_000_000,
    updatedAt: ago(0.2),
    events: [
      {
        status: 'SUBMITTED' as const,
        note: 'Request dikirim dengan kebutuhan 12 orang selama 45 hari.',
        actor: 'Site Manager TAJAMA',
        createdAt: ago(3),
      },
      {
        status: 'ACCEPTED' as const,
        note: 'KENDALI menyanggupi 10 orang; 2 menyusul.',
        actor: 'Dir. Operasi KENDALI',
        createdAt: ago(2.1),
      },
      {
        status: 'IN_PROGRESS' as const,
        note: 'Mobilisasi gelombang pertama 6 orang.',
        actor: 'HR KENDALI',
        createdAt: ago(0.2),
      },
    ],
  },
  {
    number: 'REQ/2026/12/0041',
    type: 'MATERIAL' as const,
    title: 'Pasokan beton readymix K-400 — 850 m³',
    from: 'BANGUN_NUSA',
    to: 'KENDALI',
    status: 'SUBMITTED' as const,
    priority: 'URGENT' as const,
    dueDate: ahead(4),
    owner: 'Logistik BN',
    value: 1_275_000_000,
    updatedAt: ago(0.8),
    events: [
      {
        status: 'SUBMITTED' as const,
        note: 'Batching plant KENDALI diminta konfirmasi slot.',
        actor: 'Procurement BN',
        createdAt: ago(0.8),
      },
    ],
  },
  {
    number: 'REQ/2026/12/0039',
    type: 'DESIGN' as const,
    title: 'Konsep interior lobby Menara Nusantara',
    from: 'ATI',
    to: 'DAARP',
    status: 'DELIVERED' as const,
    priority: 'NORMAL' as const,
    dueDate: ahead(1),
    owner: 'Studio Lead DAARP',
    value: 320_000_000,
    updatedAt: ago(1.4),
    events: [
      {
        status: 'SUBMITTED' as const,
        note: 'Brief dan moodboard dilampirkan.',
        actor: 'Design Manager ATI',
        createdAt: ago(7),
      },
      {
        status: 'DELIVERED' as const,
        note: '3 alternatif konsep dikirim untuk review.',
        actor: 'Studio Lead DAARP',
        createdAt: ago(1.4),
      },
    ],
  },
  {
    number: 'REQ/2026/12/0036',
    type: 'PAYMENT' as const,
    title: 'Percepatan pembayaran termin 2 DAARP',
    from: 'DAARP',
    to: 'TAJAMA',
    status: 'REJECTED' as const,
    priority: 'HIGH' as const,
    dueDate: ago(2),
    owner: 'Finance TAJAMA',
    value: 640_000_000,
    updatedAt: ago(2.2),
    events: [
      {
        status: 'SUBMITTED' as const,
        note: 'Permintaan percepatan sebelum tutup buku.',
        actor: 'Finance DAARP',
        createdAt: ago(5),
      },
      {
        status: 'REJECTED' as const,
        note: 'Ditolak: dokumen BAST belum lengkap.',
        actor: 'Finance TAJAMA',
        createdAt: ago(2.2),
      },
    ],
  },
  {
    number: 'REQ/2026/11/0028',
    type: 'SPECIALIST' as const,
    title: 'Tenaga ahli geoteknik untuk Marunda',
    from: 'BANGUN_NUSA',
    to: 'KENDALI',
    status: 'CLOSED' as const,
    priority: 'NORMAL' as const,
    dueDate: ago(8),
    owner: 'Ir. Sari Dewi',
    value: 185_000_000,
    updatedAt: ago(8.4),
    events: [
      {
        status: 'CLOSED' as const,
        note: 'Laporan geoteknik diterima dan pekerjaan selesai.',
        actor: 'Project Director BN',
        createdAt: ago(8.4),
      },
    ],
  },
];

const opportunitySeeds = [
  {
    title: 'Kawasan industri Kendari — masterplan + konstruksi',
    source: 'TAJAMA',
    owner: 'KENDALI',
    value: 320_000_000_000,
    confidence: 65,
    status: 'QUALIFYING' as const,
    updatedAt: ago(0.4),
  },
  {
    title: 'Renovasi 40 unit hotel bintang empat Makassar',
    source: 'ATI',
    owner: 'ATI',
    value: 48_000_000_000,
    confidence: 80,
    status: 'PURSUING' as const,
    updatedAt: ago(1.3),
  },
  {
    title: 'Supply material precast untuk proyek tol',
    source: 'AZETTA',
    owner: 'BANGUN_NUSA',
    value: 22_500_000_000,
    confidence: 45,
    status: 'NEW' as const,
    updatedAt: ago(2.6),
  },
  {
    title: 'Revitalisasi pasar daerah — Pemerintah Kota',
    source: 'DAARP',
    owner: 'KENDALI',
    value: 75_000_000_000,
    confidence: 100,
    status: 'WON' as const,
    updatedAt: ago(9),
  },
];

async function clearDatabase(): Promise<void> {
  await prisma.requestEvent.deleteMany();
  await prisma.crossUnitRequest.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.idempotencyKey.deleteMany();
  await prisma.webhookDelivery.deleteMany();
  await prisma.integrationError.deleteMany();
  await prisma.syncRun.deleteMany();
  await prisma.syncCursor.deleteMany();
  await prisma.serviceClient.deleteMany();
  await prisma.cacheObligation.deleteMany();
  await prisma.cacheIntercompany.deleteMany();
  await prisma.cacheProject.deleteMany();
  await prisma.cacheFinanceEntry.deleteMany();
  await prisma.cacheUnitSummary.deleteMany();
  await prisma.opportunitySignal.deleteMany();
  await prisma.workItem.deleteMany();
  await prisma.kpiScore.deleteMany();
  await prisma.kpiActual.deleteMany();
  await prisma.kpiPeriod.deleteMany();
  await prisma.userPosition.deleteMany();
  await prisma.positionKpi.deleteMany();
  await prisma.position.deleteMany();
  await prisma.userUnitRole.deleteMany();
  await prisma.rolePermission.deleteMany();
  await prisma.permission.deleteMany();
  await prisma.role.deleteMany();
  await prisma.userProfile.deleteMany();
  await prisma.user.deleteMany();
  await prisma.unit.deleteMany();
}

async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Seed demo tidak boleh dijalankan pada NODE_ENV=production.');
  }

  await clearDatabase();

  const unitIds = new Map<string, string>();
  for (const seed of unitSeeds) {
    const unit = await prisma.unit.create({
      data: {
        code: seed.code,
        name: seed.name,
        slug: seed.slug,
        type: seed.type,
        status: seed.status,
        appUrl: seed.appUrl,
        capabilities: seed.capabilities,
        openapiVersion: seed.openapiVersion,
      },
    });
    unitIds.set(seed.code, unit.id);

    await prisma.cacheUnitSummary.create({
      data: {
        sourceUnitId: unit.id,
        sourceId: `summary:${seed.code}`,
        sourceVersion: '1.0.0',
        syncedAt: seed.summary.last_synced_at ? new Date(seed.summary.last_synced_at) : ago(30),
        payload: json(seed.summary),
      },
    });
  }

  const unitId = (code: string): string => {
    const id = unitIds.get(code);
    if (!id) throw new Error(`Unit ${code} belum dibuat.`);
    return id;
  };

  for (const [code, finance] of Object.entries(financeSeeds)) {
    await prisma.cacheFinanceEntry.create({
      data: {
        sourceUnitId: unitId(code),
        sourceId: `finance:${code}:${period}`,
        sourceVersion: '1.0.0',
        period,
        syncedAt: ago(0.1),
        payload: json({ period, ...finance } satisfies FinanceEntryPayload),
      },
    });
  }

  for (const project of projectSeeds) {
    await prisma.cacheProject.create({
      data: {
        sourceUnitId: unitId(project.owner_unit),
        sourceId: project.id,
        sourceVersion: '1.0.0',
        syncedAt: ago(0.3),
        payload: json(project),
      },
    });
  }

  for (const invoice of intercompanySeeds) {
    await prisma.cacheIntercompany.create({
      data: {
        sourceUnitId: unitId(invoice.from_unit),
        sourceId: invoice.id,
        sourceVersion: '1.0.0',
        syncedAt: ago(0.2),
        payload: json(invoice),
      },
    });
  }

  for (const obligation of obligationSeeds) {
    await prisma.cacheObligation.create({
      data: {
        sourceUnitId: unitId(obligation.unit_code),
        sourceId: obligation.id,
        sourceVersion: '1.0.0',
        syncedAt: ago(0.2),
        payload: json(obligation),
      },
    });
  }

  const permissions = new Map<string, string>();
  const permissionCodes = [...new Set(roleSeeds.flatMap((role) => role.permissions))];
  for (const code of permissionCodes) {
    const permission = await prisma.permission.create({ data: { code, name: code } });
    permissions.set(code, permission.id);
  }

  const roleIds = new Map<string, string>();
  for (const seed of roleSeeds) {
    const role = await prisma.role.create({ data: { code: seed.code, name: seed.name } });
    roleIds.set(seed.code, role.id);

    await prisma.rolePermission.createMany({
      data: seed.permissions.map((code) => ({
        roleId: role.id,
        permissionId: permissions.get(code) as string,
      })),
    });
  }

  for (const seed of userSeeds) {
    await prisma.user.create({
      data: {
        id: seed.id,
        name: seed.name,
        email: seed.email,
        emailVerified: true,
        profile: {
          create: { status: seed.status, lastActiveAt: seed.lastActiveAt },
        },
      },
    });

    for (const unitCode of seed.units) {
      for (const roleCode of seed.roles) {
        const roleId = roleIds.get(roleCode);
        if (!roleId) continue;
        await prisma.userUnitRole.create({
          data: { userId: seed.id, unitId: unitId(unitCode), roleId },
        });
      }
    }
  }

  const positionIds = new Map<string, string>();
  for (const seed of positionSeeds) {
    const position = await prisma.position.create({
      data: {
        unitId: unitId(seed.unit),
        code: seed.code,
        name: seed.name,
      },
    });
    positionIds.set(seed.code, position.id);

    await prisma.userPosition.create({
      data: {
        userId: seed.user,
        positionId: position.id,
        startedAt: ago(365),
      },
    });
  }

  const groupPositionId = positionIds.get('DIRUT') as string;
  for (const seed of kpiSeeds) {
    await prisma.positionKpi.create({
      data: { positionId: groupPositionId, ...seed },
    });
  }

  const kpiPeriod = await prisma.kpiPeriod.create({
    data: { period, status: 'OPEN' },
  });

  const scoreSeeds = [
    { userId: 'usr_1', unitCode: 'GROUP', position: 'Direktur Utama', score: 91.4, verified: true },
    {
      userId: 'usr_2',
      unitCode: 'KENDALI',
      position: 'Direktur Operasi',
      score: 88.2,
      verified: true,
    },
    {
      userId: 'usr_3',
      unitCode: 'TAJAMA',
      position: 'Head of Project',
      score: 84.7,
      verified: false,
    },
    { userId: 'usr_4', unitCode: 'ATI', position: 'Design Director', score: 93.1, verified: true },
    {
      userId: 'usr_5',
      unitCode: 'BANGUN_NUSA',
      position: 'Finance Manager',
      score: 76.5,
      verified: false,
    },
    { userId: 'usr_6', unitCode: 'DAARP', position: 'Studio Lead', score: 81.9, verified: false },
  ];

  for (const seed of scoreSeeds) {
    await prisma.kpiScore.create({
      data: {
        periodId: kpiPeriod.id,
        userId: seed.userId,
        unitCode: seed.unitCode,
        positionLabel: seed.position,
        score: seed.score,
        verified: seed.verified,
        calculatedAt: ago(1),
      },
    });
  }

  await prisma.kpiActual.createMany({
    data: [
      {
        periodId: kpiPeriod.id,
        userId: 'usr_3',
        kpiCode: 'REV_GROWTH',
        actualValue: 12.4,
        status: 'SUBMITTED',
      },
      {
        periodId: kpiPeriod.id,
        userId: 'usr_5',
        kpiCode: 'GROSS_MARGIN',
        actualValue: 16.1,
        status: 'SUBMITTED',
      },
    ],
  });

  for (const seed of requestSeeds) {
    const request = await prisma.crossUnitRequest.create({
      data: {
        number: seed.number,
        requestType: seed.type,
        title: seed.title,
        fromUnitId: unitId(seed.from),
        toUnitId: unitId(seed.to),
        status: seed.status,
        priority: seed.priority,
        dueDate: seed.dueDate,
        ownerLabel: seed.owner,
        value: seed.value,
        updatedAt: seed.updatedAt,
        createdAt: ago(10),
      },
    });

    for (const event of seed.events) {
      await prisma.requestEvent.create({
        data: {
          requestId: request.id,
          status: event.status,
          note: event.note,
          actorLabel: event.actor,
          createdAt: event.createdAt,
        },
      });
    }
  }

  for (const seed of opportunitySeeds) {
    await prisma.opportunitySignal.create({
      data: {
        sourceUnitId: unitId(seed.source),
        ownerUnitId: unitId(seed.owner),
        title: seed.title,
        value: seed.value,
        confidence: seed.confidence,
        status: seed.status,
        updatedAt: seed.updatedAt,
      },
    });
  }

  const notificationSeeds = [
    {
      type: 'integration.error',
      priority: 'HIGH' as const,
      title: 'Sinkronisasi DAARP gagal',
      body: '3 kegagalan berturut-turut pada stream projects. Periksa endpoint BU.',
      link: '/settings/integrations',
      readAt: null,
      createdAt: ago(0.2),
      unit: 'DAARP',
    },
    {
      type: 'request.updated',
      priority: 'NORMAL' as const,
      title: 'Request manpower diterima KENDALI',
      body: 'REQ/2026/12/0042 berubah menjadi IN_PROGRESS.',
      link: '/requests',
      readAt: null,
      createdAt: ago(0.2),
      unit: null,
    },
    {
      type: 'kpi.verify',
      priority: 'NORMAL' as const,
      title: '2 actual KPI menunggu verifikasi',
      body: `Periode ${period}: Budi Santoso dan Andi Pratama.`,
      link: '/kpi',
      readAt: null,
      createdAt: ago(0.9),
      unit: null,
    },
    {
      type: 'finance.intercompany',
      priority: 'HIGH' as const,
      title: 'Selisih invoice antar unit Rp 90 juta',
      body: 'DAARP → KENDALI ditandai DISPUTED.',
      link: '/finance/intercompany',
      readAt: ago(0.5),
      createdAt: ago(1.6),
      unit: 'DAARP',
    },
    {
      type: 'unit.stale',
      priority: 'NORMAL' as const,
      title: 'BANGUN_NUSA melewati batas stale',
      body: 'Data terakhir 12 jam lalu. Jadwalkan sinkronisasi ulang.',
      link: '/units/bangun-nusa',
      readAt: ago(0.1),
      createdAt: ago(1.1),
      unit: 'BANGUN_NUSA',
    },
  ];

  for (const seed of notificationSeeds) {
    await prisma.notification.create({
      data: {
        userId: 'usr_1',
        unitId: seed.unit ? unitId(seed.unit) : null,
        type: seed.type,
        priority: seed.priority,
        title: seed.title,
        body: seed.body,
        link: seed.link,
        readAt: seed.readAt,
        createdAt: seed.createdAt,
      },
    });
  }

  const auditSeeds = [
    {
      actor: 'Rahmat Hidayat',
      actorId: 'usr_1',
      unit: null,
      action: 'auth.login',
      entity: 'session',
      entityId: 'ses_9f21',
      requestId: 'req_01JQ8K2M4T',
      ip: '103.28.14.22',
      createdAt: ago(0.02),
    },
    {
      actor: 'Andi Pratama',
      actorId: 'usr_5',
      unit: 'BANGUN_NUSA',
      action: 'kpi.actual.verify',
      entity: 'kpi_actual',
      entityId: 'kpa_4412',
      requestId: 'req_01JQ8JZ7X1',
      ip: '103.28.14.57',
      createdAt: ago(0.3),
    },
    {
      actor: 'Sari Dewi',
      actorId: 'usr_2',
      unit: 'KENDALI',
      action: 'request.status.change',
      entity: 'cross_unit_request',
      entityId: 'req_1',
      requestId: 'req_01JQ8HY2C9',
      ip: '103.28.14.31',
      createdAt: ago(0.4),
    },
    {
      actor: 'Rahmat Hidayat',
      actorId: 'usr_1',
      unit: null,
      action: 'role.assign',
      entity: 'user',
      entityId: 'usr_5',
      requestId: 'req_01JQ8GK5B7',
      ip: '103.28.14.22',
      createdAt: ago(1.2),
    },
    {
      actor: 'system',
      actorId: null,
      unit: 'DAARP',
      action: 'integration.sync.failed',
      entity: 'sync_run',
      entityId: 'syn_8821',
      requestId: 'req_01JQ8F1QAA',
      ip: '10.10.4.18',
      createdAt: ago(1.5),
    },
    {
      actor: 'Nadia Putri',
      actorId: 'usr_4',
      unit: 'ATI',
      action: 'project.read',
      entity: 'cache_project',
      entityId: 'prj_3',
      requestId: 'req_01JQ8D8N22',
      ip: '103.28.14.40',
      createdAt: ago(2.1),
    },
    {
      actor: 'Rahmat Hidayat',
      actorId: 'usr_1',
      unit: null,
      action: 'integration.client.rotate',
      entity: 'service_client',
      entityId: 'cli_azetta',
      requestId: 'req_01JQ8C0K19',
      ip: '103.28.14.22',
      createdAt: ago(3.4),
    },
  ];

  for (const seed of auditSeeds) {
    await prisma.auditLog.create({
      data: {
        actorId: seed.actorId,
        actorName: seed.actor,
        unitId: seed.unit ? unitId(seed.unit) : null,
        action: seed.action,
        entity: seed.entity,
        entityId: seed.entityId,
        requestId: seed.requestId,
        ip: seed.ip,
        createdAt: seed.createdAt,
      },
    });
  }

  const cursorBase = 9000;
  for (const [index, seed] of unitSeeds.entries()) {
    if (!seed.summary.last_synced_at) continue;

    await prisma.syncCursor.create({
      data: {
        unitId: unitId(seed.code),
        stream: 'v1',
        cursor: `cur_${seed.code.toLowerCase()}_${cursorBase + index}`,
        lastSyncedAt: new Date(seed.summary.last_synced_at),
        pendingRecords: [0, 0, 12, 0, 0, 148, 0, 0][index] ?? 0,
      },
    });

    await prisma.syncRun.create({
      data: {
        unitId: unitId(seed.code),
        stream: 'v1',
        startedAt: ago(seed.summary.last_synced_at ? 0.05 : 1),
        finishedAt: ago(0.049),
        status: 'SUCCESS',
        records: 120 + index * 17,
      },
    });

    for (let attempt = 0; attempt < seed.summary.open_errors; attempt += 1) {
      const startedAt = ago(0.1 * (attempt + 1));

      await prisma.syncRun.create({
        data: {
          unitId: unitId(seed.code),
          stream: 'v1',
          startedAt,
          finishedAt: new Date(startedAt.getTime() + 4_000),
          status: 'FAILED',
          records: 0,
          error: 'Upstream BU mengembalikan 503',
        },
      });

      await prisma.integrationError.create({
        data: {
          unitId: unitId(seed.code),
          requestId: `req_${seed.code}_${attempt + 1}`,
          entity: seed.capabilities[attempt % Math.max(seed.capabilities.length, 1)] ?? 'summary',
          errorCode: 'BU_UPSTREAM_UNAVAILABLE',
          rawPayload: { status: 503, path: '/v1/projects' },
          createdAt: startedAt,
        },
      });
    }
  }

  console.info(
    `Seed selesai: ${unitSeeds.length} unit, ${userSeeds.length} pengguna, ` +
      `${projectSeeds.length} proyek, ${requestSeeds.length} request, ` +
      `${intercompanySeeds.length} invoice antar unit.`,
  );
}

main()
  .catch((error) => {
    console.error('Seed gagal:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
