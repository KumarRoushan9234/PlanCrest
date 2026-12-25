import { Link } from "react-router-dom";
import AuthShell from "../components/brand/AuthShell";

export default function NotFoundPage() {
  return (
    <AuthShell title="This page doesn't exist">
      <Link to="/" className="br-btn primary block">Go home</Link>
    </AuthShell>
  );
}
