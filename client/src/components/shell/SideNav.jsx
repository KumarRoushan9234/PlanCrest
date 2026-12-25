import { Link, useLocation } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { useChat } from "../../contexts/ChatContext";
import { useFeatures } from "../../hooks/useFeatures";
import { cn } from "../ui";
import { NAV, isActive } from "./navConfig";

const ADMIN = { label: "Admin", to: "/admin", icon: ShieldCheck, match: ["/admin"] };

export default function SideNav({ open, onNavigate }) {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { unread } = useChat();
  const has = useFeatures();

  const link = (item, className) => {
    const active = isActive(item, pathname);
    const Icon = item.icon;
    return (
      <Link key={item.to} to={item.to} className={cn("pc-navitem", active && "active", className)} aria-current={active ? "page" : undefined} onClick={onNavigate}>
        <Icon size={16} />
        {item.label}
        {item.badge === "chat" && unread > 0 && <span className="badge" aria-label={`${unread} unread`}>{unread > 99 ? "99+" : unread}</span>}
      </Link>
    );
  };

  return (
    <nav className={cn("pc-side", open && "open")} aria-label="Main">
      {NAV.filter((item) => has(item.feature)).map((item) => link(item))}
      {user.role === "admin" && link(ADMIN, "last")}
    </nav>
  );
}
