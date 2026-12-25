import { Switch } from "./ui";

/** Switches for what can be used. Turning one off hides it; nothing is deleted. */
export default function FeatureList({ features, onToggle, busy }) {
  const on = (key) => features.find((f) => f.key === key)?.on;
  return (
    <ul className="pc-list flush">
      {features.map((f) => {
        const blocked = Boolean(f.needs && !on(f.needs));
        return (
          <li key={f.key} className="pc-row still">
            <span className="grow"><b>{f.label}</b>{blocked && <small>Needs {features.find((x) => x.key === f.needs).label}</small>}</span>
            <Switch checked={f.on && !blocked} disabled={busy || blocked} onChange={(value) => onToggle(f.key, value)} label={f.label} />
          </li>
        );
      })}
    </ul>
  );
}
