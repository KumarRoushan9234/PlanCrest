import { Logo } from "./ui";

/** Appears only if loading takes a moment, so quick loads don't flash. */
export default function FullPageLoader() {
  return <div className="pc-loader" role="status" aria-label="Loading"><Logo size={40} /></div>;
}
