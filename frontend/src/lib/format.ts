import type { DisplayUnit } from '../types/mca';

export function formatMoneyFromLakhs(
  valueLakhs: number | null | undefined,
  unit: DisplayUnit = 'lakhs',
  includeSign = false
): string {
  if (valueLakhs === null || valueLakhs === undefined || Number.isNaN(valueLakhs)) {
    return '—';
  }
  const scaled = unit === 'crores' ? valueLakhs / 100 : valueLakhs;
  const suffix = unit === 'crores' ? 'Cr' : 'L';
  const absFormatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: Math.abs(scaled) < 10 ? 2 : 1,
    maximumFractionDigits: 2,
  }).format(Math.abs(scaled));

  if (scaled < 0) return `−₹${absFormatted} ${suffix}`;
  if (includeSign && scaled > 0) return `+₹${absFormatted} ${suffix}`;
  return `₹${absFormatted} ${suffix}`;
}

export function formatINR(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatSmartIndianFromLakhs(valueLakhs: number | null | undefined): string {
  if (valueLakhs === null || valueLakhs === undefined || Number.isNaN(valueLakhs)) return '—';
  if (Math.abs(valueLakhs) >= 100) {
    return formatMoneyFromLakhs(valueLakhs, 'crores');
  }
  return formatMoneyFromLakhs(valueLakhs, 'lakhs');
}

export function formatPercent(val: number | null | undefined, showSign = false): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  const sign = showSign && val > 0 ? '+' : '';
  return `${sign}${val.toFixed(1)}%`;
}

export function formatDisplayDate(iso: string | null | undefined): string {
  if (!iso) return 'Unavailable';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthIdx = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);
  if (monthIdx < 0 || monthIdx > 11 || Number.isNaN(day)) return iso;
  return `${day} ${months[monthIdx]} ${parts[0]}`;
}

export function renderMarkdownBold(text: string): Array<{ text: string; bold: boolean }> {
  const segments: Array<{ text: string; bold: boolean }> = [];
  const regex = /\*\*(.+?)\*\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ text: text.slice(lastIndex, match.index), bold: false });
    }
    segments.push({ text: match[1], bold: true });
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < text.length) {
    segments.push({ text: text.slice(lastIndex), bold: false });
  }
  return segments;
}
