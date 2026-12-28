export function buildWorkQueueCsvRows(groups: {
  title: string;
  items: {
    number: number;
    title: string;
    author: string | null;
    assignees: string[];
    labels: string[];
    days_since_update: number | null;
    requested_reviewers?: string[];
    url: string | null;
  }[];
}[]): unknown[][];
