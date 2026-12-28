const FORMULA_PREFIX = /^[\s\uFEFF]*[=+\-@]/;

function escapeCell(value) {
  if (value === null || value === undefined) return '';
  let text = String(value);
  if (typeof value === 'string' && FORMULA_PREFIX.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function serializeCsv(rows) {
  if (!Array.isArray(rows)) throw new TypeError('CSV rows must be an array');
  return rows.map((row) => {
    if (!Array.isArray(row)) throw new TypeError('Each CSV row must be an array');
    return row.map(escapeCell).join(',');
  }).join('\r\n') + (rows.length ? '\r\n' : '');
}
