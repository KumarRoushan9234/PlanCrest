import { Link } from "react-router-dom";
import { Logo } from "../ui";
import { REPO_URL } from "../../config/site";

export function BrandNav() {
  return (
    <>
      <a href="#main" className="br-skip">Skip to content</a>
      <header className="br-nav br-wrap">
        <Link to="/" className="br-logo"><Logo size={28} /> PlanCrest</Link>
        <nav aria-label="Primary">
          <a href={REPO_URL}>GitHub</a>
          <Link to="/login">Sign in</Link>
        </nav>
      </header>
    </>
  );
}

export function BrandFooter() {
  return (
    <footer className="br-footer br-wrap">
      <span>MIT licensed</span>
      <nav aria-label="Footer">
        <Link to="/privacy">Privacy</Link>
        <Link to="/terms">Terms</Link>
        <a href={`${REPO_URL}/issues`}>Issues</a>
      </nav>
    </footer>
  );
}
