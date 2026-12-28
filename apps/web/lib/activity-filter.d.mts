export function filterByFields<T>(
  items: readonly T[],
  query: string,
  getFields: (item: T) => readonly (string | number | null | undefined)[],
): T[];
