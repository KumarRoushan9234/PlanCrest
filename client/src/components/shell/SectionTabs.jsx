import { NavLink } from "react-router-dom";
import { useFeatures } from "../../hooks/useFeatures";

/** Links between the pages that share one sidebar item. Nothing to choose from means no tabs. */
export default function SectionTabs({ tabs, label }) {
  const has = useFeatures();
  const shown = tabs.filter((t) => has(t.feature));
  if (shown.length < 2) return null;
  return (
    <nav className="pc-tabs" aria-label={label}>
      {shown.map((t) => <NavLink key={t.to} to={t.to} end className={({ isActive }) => (isActive ? "on" : "")}>{t.label}</NavLink>)}
    </nav>
  );
}
