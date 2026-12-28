import { serializeCsv } from './snapshot-csv.mjs';

const HEADERS = [
  'event_id',
  'event_type',
  'action',
  'title',
  'actor',
  'occurred_at',
  'source',
  'source_url',
  'commit_sha',
  'commit_message',
  'record_number',
  'record_state',
  'creator',
  'created_at',
  'closed_at',
  'merged_at',
  'maintenance_signal_index',
  'files_analyzed',
  'total_lines',
];

export function serializeActivityEventsCsv(events) {
  if (!Array.isArray(events)) throw new TypeError('Activity events must be an array');
  const rows = events.map((event) => {
    if (!event || typeof event !== 'object') {
      throw new TypeError('Each activity event must be an object');
    }
    const details = event.details ?? {};
    return [
      event.id,
      event.type,
      event.action,
      event.title,
      event.actor,
      event.occurred_at,
      event.source,
      event.url,
      details.sha,
      details.message,
      details.number,
      details.state,
      details.creator,
      details.created_at,
      details.closed_at,
      details.merged_at,
      details.maintenance_signal_index,
      details.files_analyzed,
      details.total_lines,
    ];
  });
  return serializeCsv([HEADERS, ...rows]);
}
