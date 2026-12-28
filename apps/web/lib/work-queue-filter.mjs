const categoryKeys = {
  all: null,
  stale: new Set(['stale_pull_requests', 'stale_issues']),
  review: new Set(['awaiting_review']),
  draft: new Set(['draft_pull_requests']),
  unassigned: new Set(['unassigned_issues']),
};

/**
 * Filter already-sampled GitHub attention queues. Group overlap is preserved
 * because a single issue or PR can legitimately need multiple kinds of attention.
 */
export function filterWorkQueueGroups(groups, query = '', category = 'all') {
  const normalized = typeof query === 'string' ? query.trim().toLocaleLowerCase() : '';
  const allowed = categoryKeys[category] ?? null;
  return (Array.isArray(groups) ? groups : [])
    .filter((group) => !allowed || allowed.has(group.key))
    .map((group) => ({
      ...group,
      items: (Array.isArray(group.items) ? group.items : []).filter((item) => {
        if (!normalized) return true;
        const fields = [
          item?.title,
          item?.author,
          item?.number === undefined ? '' : String(item.number),
          ...(Array.isArray(item?.assignees) ? item.assignees : []),
          ...(Array.isArray(item?.labels) ? item.labels : []),
          ...(Array.isArray(item?.requested_reviewers) ? item.requested_reviewers : []),
        ];
        return fields.some((field) => String(field ?? '').toLocaleLowerCase().includes(normalized));
      }),
    }));
}

/**
 * Count distinct GitHub issues/PRs represented across groups without
 * double-counting an item that appears in multiple attention categories.
 * GitHub shares issue numbers between issues and pull requests in a repository.
 */
export function countUniqueWorkItems(groups) {
  const numbers = new Set();
  for (const group of Array.isArray(groups) ? groups : []) {
    for (const item of Array.isArray(group?.items) ? group.items : []) {
      if (Number.isSafeInteger(item?.number) && item.number > 0) {
        numbers.add(item.number);
      }
    }
  }
  return numbers.size;
}
