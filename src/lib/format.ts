export function formatTanggal(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatSisaWaktu(lockedUntil: number | null): string {
  if (!lockedUntil) return '';
  const diffMs = Math.max(0, lockedUntil - Date.now());
  const totalSeconds = Math.ceil(diffMs / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  if (mins > 0) {
    return `${mins} menit ${secs.toString().padStart(2, '0')} detik`;
  }
  return `${secs} detik`;
}
