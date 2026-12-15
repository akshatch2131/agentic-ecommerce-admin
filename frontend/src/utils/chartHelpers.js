export const CHART_PALETTE = [
  '#0071e3',
  '#34c759',
  '#ff9f0a',
  '#5856d6',
  '#32ade6',
  '#ff375f',
  '#8e8e93',
];

export const TOOLTIP_STYLE = {
  backgroundColor: '#ffffff',
  border: '1px solid rgba(0, 0, 0, 0.08)',
  borderRadius: '10px',
  boxShadow: '0 4px 16px rgba(0, 0, 0, 0.08)',
  color: '#1d1d1f',
  fontSize: '13px',
};

export function formatCompactNumber(value, currency = false) {
  const num = Number(value);
  if (!Number.isFinite(num)) return currency ? '₹0' : '0';

  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  const prefix = currency ? '₹' : '';

  if (abs >= 10000000) {
    return `${sign}${prefix}${Number((abs / 10000000).toFixed(1))}Cr`;
  }
  if (abs >= 100000) {
    return `${sign}${prefix}${Number((abs / 100000).toFixed(1))}L`;
  }
  if (abs >= 1000) {
    return `${sign}${prefix}${Number((abs / 1000).toFixed(1))}K`;
  }
  return `${sign}${prefix}${Math.round(abs)}`;
}

export function formatFullNumber(value, currency = false) {
  const num = Number(value);
  if (!Number.isFinite(num)) return currency ? '₹0' : '0';
  const formatted = num.toLocaleString();
  return currency ? `₹${formatted}` : formatted;
}

export function truncateLabel(value, maxLen = 14) {
  const str = String(value ?? '');
  if (str.length <= maxLen) return str;
  return `${str.slice(0, maxLen - 1)}…`;
}

export function normalizeChartData(rawData, xKey, yKey) {
  if (!Array.isArray(rawData)) return [];
  return rawData
    .filter((row) => row && typeof row === 'object')
    .map((row) => {
      const numericVal = Number(row[yKey]);
      return {
        ...row,
        [xKey]: row[xKey] != null && String(row[xKey]).trim() !== '' ? String(row[xKey]) : 'Unknown',
        [yKey]: Number.isFinite(numericVal) ? numericVal : 0,
      };
    });
}

export function groupPieSlices(data, xKey, yKey, maxSlices = 5) {
  if (!Array.isArray(data) || data.length === 0) return [];
  const sorted = [...data].sort((a, b) => Number(b[yKey] || 0) - Number(a[yKey] || 0));
  if (sorted.length <= maxSlices) return sorted;

  const head = sorted.slice(0, maxSlices);
  const tailSum = sorted.slice(maxSlices).reduce((sum, item) => sum + Number(item[yKey] || 0), 0);
  if (tailSum > 0) {
    head.push({ [xKey]: 'Other', [yKey]: tailSum });
  }
  return head;
}

export function isRevenueSpec(spec) {
  const text = `${spec?.title || ''} ${spec?.yKey || ''}`.toLowerCase();
  return text.includes('revenue') || text.includes('sales') || text.includes('price') || text.includes('amount');
}
