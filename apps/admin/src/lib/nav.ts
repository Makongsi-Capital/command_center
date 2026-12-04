import type { IconName } from '#lib/icons.ts';

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  badge?: 'notifications' | 'requests';
  /** Tandai aktif juga untuk rute turunan (mis. /units/[code]). */
  deep?: boolean;
}

export interface NavSection {
  label: string;
  items: NavItem[];
}

export const navSections: NavSection[] = [
  {
    label: 'Ringkasan',
    items: [{ href: '/', label: 'Dashboard', icon: 'lucide:layout-dashboard' }],
  },
  {
    label: 'Organisasi',
    items: [
      { href: '/units', label: 'Unit usaha', icon: 'lucide:building-2', deep: true },
      { href: '/people', label: 'People & role', icon: 'lucide:users' },
      { href: '/kpi', label: 'KPI', icon: 'lucide:target' },
    ],
  },
  {
    label: 'Keuangan',
    items: [
      { href: '/finance', label: 'Keuangan grup', icon: 'lucide:wallet' },
      { href: '/finance/intercompany', label: 'Antar unit', icon: 'lucide:arrow-left-right' },
      { href: '/finance/obligations', label: 'Kewajiban', icon: 'lucide:receipt-text' },
    ],
  },
  {
    label: 'Operasional',
    items: [
      { href: '/projects', label: 'Proyek', icon: 'lucide:folder-kanban', deep: true },
      { href: '/requests', label: 'Request', icon: 'lucide:inbox', badge: 'requests', deep: true },
      { href: '/opportunities', label: 'Opportunity', icon: 'lucide:sparkles' },
    ],
  },
  {
    label: 'Administrasi',
    items: [
      { href: '/notifications', label: 'Notifikasi', icon: 'lucide:bell', badge: 'notifications' },
      { href: '/audit', label: 'Audit log', icon: 'lucide:shield-check' },
      { href: '/settings/integrations', label: 'Integrasi', icon: 'lucide:plug' },
      { href: '/settings/users', label: 'Pengguna', icon: 'lucide:user-cog' },
      { href: '/settings/kpi', label: 'Definisi KPI', icon: 'lucide:sliders-horizontal' },
    ],
  },
];
