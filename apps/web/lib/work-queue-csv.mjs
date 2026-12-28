export function buildWorkQueueCsvRows(groups) {
  if (!Array.isArray(groups)) throw new TypeError('Queue groups must be an array');
  return [
    ['Queue', 'Issue / PR number', 'Title', 'Author', 'Assignees', 'Labels', 'Days since update', 'Requested reviewers', 'GitHub URL'],
    ...groups.flatMap(group => {
      if (!group || typeof group.title !== 'string' || !Array.isArray(group.items)) {
        throw new TypeError('Each queue group must contain a title and an items array');
      }
      return group.items.map(item => [
        group.title,
        item.number,
        item.title,
        item.author,
        Array.isArray(item.assignees) ? item.assignees.join('; ') : '',
        Array.isArray(item.labels) ? item.labels.join('; ') : '',
        item.days_since_update,
        Array.isArray(item.requested_reviewers) ? item.requested_reviewers.join('; ') : '',
        item.url,
      ]);
    }),
  ];
}
