/** WhatsApp share: a plain-text checklist, no links, no personal identifiers. */
export function whatsappUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function openWhatsApp(text: string): void {
  window.open(whatsappUrl(text), '_blank', 'noopener,noreferrer');
}

export function printChecklist(): void {
  window.print();
}

/** National Common Service Centre locator. Verify again before launch. */
export const CSC_URL = 'https://csc.gov.in/';

export function downloadCsv(filename: string, rows: (string | number)[][]): void {
  const escape = (value: string | number): string => {
    const text = String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const csv = rows.map((row) => row.map(escape).join(',')).join('\r\n');
  const blob = new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function isOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}
