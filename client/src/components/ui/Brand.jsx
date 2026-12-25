/** The mark: a check whose long stroke climbs to a crest. Same shape as public/logo.svg. */
export function Logo({ size = 28, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={className} role="img" aria-label="PlanCrest">
      <rect width="48" height="48" rx="11" fill="#2563eb" />
      <path d="M8.5 26.5 16 34 28 13.5 39.5 34" stroke="#fff" strokeWidth="5.5" strokeLinejoin="miter" />
    </svg>
  );
}
