'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

export type RepositoryTableRow = {
  id: string | number;
  full_name: string;
  html_url: string;
  description: string | null;
  language: string | null;
  stars: number;
  forks: number;
  default_branch?: string;
};

type Props = {
  repositories: RepositoryTableRow[];
  selectedIds?: Array<string | number>;
  onSelectionChange?: (ids: Array<string | number>) => void;
  selectionLimit?: number;
  emptyMessage?: string;
};

export default function RepositoryTable({
  repositories,
  selectedIds = [],
  onSelectionChange,
  selectionLimit = 100,
  emptyMessage = 'No repositories match this view.',
}: Props) {
  const [query, setQuery] = useState('');
  const [filterQuery, setFilterQuery] = useState('');
  useEffect(() => {
    const timeout = window.setTimeout(() => setFilterQuery(query), 180);
    return () => window.clearTimeout(timeout);
  }, [query]);
  const [sortBy, setSortBy] = useState<'name' | 'stars' | 'forks'>('name');
  const [direction, setDirection] = useState<'asc' | 'desc'>('asc');
  const visible = useMemo(() => {
    const term = filterQuery.trim().toLowerCase();
    return repositories
      .filter((repo) => !term || [repo.full_name, repo.description || '', repo.language || ''].some((value) => value.toLowerCase().includes(term)))
      .sort((a, b) => {
        const comparison = sortBy === 'name'
          ? a.full_name.localeCompare(b.full_name)
          : sortBy === 'stars' ? a.stars - b.stars : a.forks - b.forks;
        return direction === 'asc' ? comparison : -comparison;
      });
  }, [repositories, filterQuery, sortBy, direction]);
  const selectedVisible = visible.filter((repo) => selectedIds.includes(repo.id));
  const allVisibleSelected = visible.length > 0 && selectedVisible.length === visible.length;
  const selectAllRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = selectedVisible.length > 0 && !allVisibleSelected;
  }, [selectedVisible.length, allVisibleSelected]);

  function toggleSort(next: typeof sortBy) {
    if (sortBy === next) setDirection((value) => value === 'asc' ? 'desc' : 'asc');
    else { setSortBy(next); setDirection(next === 'name' ? 'asc' : 'desc'); }
  }

  function toggleVisible(checked: boolean) {
    if (!onSelectionChange) return;
    const visibleIds = new Set(visible.map((repo) => repo.id));
    const retained = selectedIds.filter((id) => !visibleIds.has(id));
    const next = checked ? [...retained, ...visible.map((repo) => repo.id)] : retained;
    onSelectionChange(next.slice(0, selectionLimit));
  }

  function toggleOne(id: string | number, checked: boolean) {
    if (!onSelectionChange) return;
    if (checked && selectedIds.length >= selectionLimit) return;
    onSelectionChange(checked ? [...selectedIds, id] : selectedIds.filter((value) => value !== id));
  }

  return (
    <section className="repository-table-wrap" aria-label="Repositories">
      <div className="repository-table-toolbar">
        <label className="repository-search">
          <span aria-hidden="true">⌕</span>
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter by repository, description or language…" aria-label="Filter repositories" />
        </label>
        <span className="repository-count" aria-live="polite" aria-atomic="true">{visible.length} of {repositories.length} repositories</span>
      </div>
      <div className="repository-table-scroll">
        <table className="repository-table">
          <thead><tr>
            {onSelectionChange && <th className="selection-cell"><input ref={selectAllRef} type="checkbox" aria-label="Select all visible repositories" checked={allVisibleSelected} onChange={(event) => toggleVisible(event.target.checked)} /></th>}
            <th aria-sort={sortBy === 'name' ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}><button type="button" aria-label={"Sort repositories by name"} onClick={() => toggleSort('name')}>Repository {sortBy === 'name' ? (direction === 'asc' ? '↑' : '↓') : ''}</button></th>
            <th>Language</th>
            <th aria-sort={sortBy === 'stars' ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}><button type="button" aria-label={"Sort repositories by stars"} onClick={() => toggleSort('stars')}>Stars {sortBy === 'stars' ? (direction === 'asc' ? '↑' : '↓') : ''}</button></th>
            <th aria-sort={sortBy === 'forks' ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}><button type="button" aria-label={"Sort repositories by forks"} onClick={() => toggleSort('forks')}>Forks {sortBy === 'forks' ? (direction === 'asc' ? '↑' : '↓') : ''}</button></th>
          </tr></thead>
          <tbody>
            {visible.map((repo) => <tr key={repo.id}>
              {onSelectionChange && <td className="selection-cell"><input type="checkbox" aria-label={`Select ${repo.full_name}`} checked={selectedIds.includes(repo.id)} disabled={!selectedIds.includes(repo.id) && selectedIds.length >= selectionLimit} onChange={(event) => toggleOne(repo.id, event.target.checked)} /></td>}
              <td className="repository-name-cell"><a href={repo.html_url} target="_blank" rel="noreferrer">{repo.full_name}</a><small>{repo.description || repo.default_branch ? (repo.description || `Default branch: ${repo.default_branch}`) : 'No description provided.'}</small></td>
              <td>{repo.language || '—'}</td><td>{repo.stars.toLocaleString()}</td><td>{repo.forks.toLocaleString()}</td>
            </tr>)}
            {!visible.length && <tr><td colSpan={onSelectionChange ? 5 : 4} className="repository-empty">{emptyMessage}</td></tr>}
          </tbody>
        </table>
      </div>
      {onSelectionChange && <p className="repository-table-footnote" role="status" aria-live="polite">{selectedIds.length} selected · maximum {selectionLimit}. Select all applies to the filtered rows.{selectedIds.length >= selectionLimit ? ' Selection limit reached.' : ''}</p>}
    </section>
  );
}
