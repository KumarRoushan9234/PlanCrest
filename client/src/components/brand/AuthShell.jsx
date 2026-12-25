import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Logo } from "../ui";

/** One centered card shared by every page before sign-in. */
export default function AuthShell({ title, back, home = true, children, footer }) {
  const brand = <><Logo size={28} /> PlanCrest</>;
  return (
    <div className="br br-auth">
      <a href="#main" className="br-skip">Skip to content</a>
      <main id="main" className="br-auth-main">
        <div className="br-auth-card">
          {home ? <Link to="/" className="br-logo">{brand}</Link> : <span className="br-logo">{brand}</span>}
          {back && <Link to={back.to} className="br-back"><ArrowLeft size={14} /> {back.label}</Link>}
          <h1>{title}</h1>
          {children}
          {footer && <div className="br-foot">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
