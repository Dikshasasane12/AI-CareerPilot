import { Search, X } from "lucide-react";

export default function ApplicationFilters({
  query,
  onQueryChange,
  status,
  onStatusChange,
  statuses,
}) {
  return (
    <div className="table-toolbar">
      <label className="table-search">
        <Search size={16} />
        <input
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Search company, role, notes…"
          aria-label="Search applications"
        />
        {query && <button type="button" onClick={() => onQueryChange("")} aria-label="Clear search"><X size={14} /></button>}
      </label>
      <label className="status-filter">
        <span>Status</span>
        <select value={status} onChange={(event) => onStatusChange(event.target.value)}>
          <option>All statuses</option>
          {statuses.map((item) => <option key={item}>{item}</option>)}
        </select>
      </label>
    </div>
  );
}
