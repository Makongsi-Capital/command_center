const idr = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

const number = new Intl.NumberFormat('id-ID');

const dateTime = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Makassar',
});

const dateOnly = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium',
  timeZone: 'Asia/Makassar',
});

export const formatIdr = (value: number): string => idr.format(value);

export const formatNumber = (value: number): string => number.format(value);

export const formatPercent = (value: number): string =>
  `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(value)}%`;

export const formatDateTime = (value: string | Date | null | undefined): string =>
  value ? dateTime.format(new Date(value)) : '—';

export const formatDate = (value: string | Date | null | undefined): string =>
  value ? dateOnly.format(new Date(value)) : '—';

export const relativeTime = (value: string | null | undefined): string => {
  if (!value) return 'belum pernah';
  const diffMinutes = Math.round((new Date(value).getTime() - Date.now()) / 60_000);
  const formatter = new Intl.RelativeTimeFormat('id-ID', { numeric: 'auto' });

  if (Math.abs(diffMinutes) < 60) return formatter.format(diffMinutes, 'minute');
  const diffHours = Math.round(diffMinutes / 60);
  if (Math.abs(diffHours) < 24) return formatter.format(diffHours, 'hour');
  return formatter.format(Math.round(diffHours / 24), 'day');
};

export const initials = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
