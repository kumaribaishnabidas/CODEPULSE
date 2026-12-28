export interface ActivityTimelineEvent {
  id: string;
  type: string;
  occurred_at: string;
}
export interface ActivityTimelineOptions {
  type?: string;
  windowDays?: number | string;
  generatedAt: string;
  order?: 'newest' | 'oldest';
}
export function filterAndSortActivityEvents<T extends ActivityTimelineEvent>(
  events: readonly T[],
  options: ActivityTimelineOptions,
): T[];
