/** Exportação para Excel (.xlsx) e CSV, gerada no navegador. */
export async function exportarExcel(abas: { nome: string; linhas: Record<string, unknown>[] }[], arquivo: string) {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  abas.forEach((a) => {
    const ws = XLSX.utils.json_to_sheet(a.linhas);
    const chaves = Object.keys(a.linhas[0] ?? {});
    ws['!cols'] = chaves.map((k) => ({ wch: Math.min(40, Math.max(10, k.length + 2, ...a.linhas.slice(0, 200).map((l) => String(l[k] ?? '').length + 1))) }));
    XLSX.utils.book_append_sheet(wb, ws, a.nome.slice(0, 31));
  });
  XLSX.writeFile(wb, arquivo.endsWith('.xlsx') ? arquivo : arquivo + '.xlsx');
}

export function exportarCSV(linhas: Record<string, unknown>[], arquivo: string) {
  if (!linhas.length) return;
  const cab = Object.keys(linhas[0]);
  const q = (v: unknown) => {
    const s = typeof v === 'number' ? v.toLocaleString('pt-BR', { useGrouping: false, maximumFractionDigits: 2 }) : String(v ?? '');
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const txt = '﻿' + [cab.join(';')].concat(linhas.map((l) => cab.map((k) => q(l[k])).join(';'))).join('\r\n');
  const url = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = arquivo.endsWith('.csv') ? arquivo : arquivo + '.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
