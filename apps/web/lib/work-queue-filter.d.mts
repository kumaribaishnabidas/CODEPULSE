export type WorkQueueFilterCategory = 'all' | 'stale' | 'review' | 'draft' | 'unassigned';
export type WorkQueueFilterItem = {
  number: number;
  title: string;
  author?: string | null;
  assignees?: string[];
  labels?: string[];
  requested_reviewers?: string[];
};
export type WorkQueueFilterGroup<T extends WorkQueueFilterItem = WorkQueueFilterItem> = {
  key: string;
  title: string;
  count: number;
  items: T[];
};
export function filterWorkQueueGroups<T extends WorkQueueFilterItem>(
  groups: WorkQueueFilterGroup<T>[],
  query?: string,
  category?: WorkQueueFilterCategory,
): WorkQueueFilterGroup<T>[];
export function countUniqueWorkItems(groups: WorkQueueFilterGroup[]): number;
export function summarizeUniqueWorkItems(groups: WorkQueueFilterGroup[]): {
  pull_requests: number;
  issues: number;
  total: number;
};
