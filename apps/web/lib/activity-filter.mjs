/**
 * Filter a collection using searchable text fields.
 * Empty queries return a shallow copy so callers can safely sort or map results.
 */
export function filterByFields(items, query, getFields) {
  const term = String(query ?? '').trim().toLocaleLowerCase();
  if (!term) return [...items];
  return items.filter((item) =>
    getFields(item).some((field) => String(field ?? '').toLocaleLowerCase().includes(term)),
  );
}
