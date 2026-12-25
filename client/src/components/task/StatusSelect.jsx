import { STATUS_META, cn } from "../ui";

/** Status as a coloured dot and its name; a native select, so it works with keyboard and touch. */
export default function StatusSelect({ task, onChange, className = "" }) {
  return (
    <label className={cn("pc-pick", className)} onClick={(e) => e.stopPropagation()}>
      <span className="pc-dot" style={{ background: STATUS_META[task.status]?.color }} />
      <select value={task.status} disabled={!onChange} onChange={(e) => onChange(e.target.value)} aria-label={`Status of ${task.title}`}>
        {Object.entries(STATUS_META).map(([value, meta]) => <option key={value} value={value}>{meta.label}</option>)}
      </select>
    </label>
  );
}
