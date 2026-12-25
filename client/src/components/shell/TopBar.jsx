import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronsUpDown, LogOut, Menu as MenuIcon, Plus, Search, Settings, SlidersHorizontal, UserPlus, Users } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { useWorkspace } from "../../contexts/WorkspaceContext";
import { useFeatures } from "../../hooks/useFeatures";
import { Avatar, Logo, Menu } from "../ui";
import NotificationsMenu from "./NotificationsMenu";
import ThemeToggle from "./ThemeToggle";
import TimerChip from "./TimerChip";

const Mark = ({ name }) => <span className="pc-ws-mark">{(name?.trim()[0] || "W").toUpperCase()}</span>;

export default function TopBar({ onToggleNav, onSearch, actions, onAction }) {
  const { user, logout } = useAuth();
  const { workspaces, currentWorkspace, switchWorkspace } = useWorkspace();
  const has = useFeatures();
  const [menu, setMenu] = useState(null); // workspace | new | account
  const toggle = (name) => () => setMenu((m) => (m === name ? null : name));
  const close = () => setMenu(null);
  const canManage = ["owner", "admin"].includes(currentWorkspace.role);

  return (
    <header className="pc-top">
      <div className="pc-brand">
        <button className="pc-iconbtn pc-burger" onClick={onToggleNav} aria-label="Toggle navigation"><MenuIcon size={16} /></button>
        <Link to="/dashboard" className="pc-logo"><Logo size={20} /><span>PlanCrest</span></Link>
        <span className="pc-sep" aria-hidden="true">/</span>
        <div className="pc-ws">
          <button onClick={toggle("workspace")} aria-label={`Workspace: ${currentWorkspace.name}`} aria-haspopup="menu" aria-expanded={menu === "workspace"}>
            <Mark name={currentWorkspace.name} />
            <span className="name">{currentWorkspace.name}</span>
            <ChevronsUpDown size={12} className="pc-dim" />
          </button>
          <Menu open={menu === "workspace"} onClose={close} label="Workspace">
            {workspaces.map((w) => (
              <button key={w._id} role="menuitemradio" aria-checked={w._id === currentWorkspace._id} onClick={() => switchWorkspace(w)}>
                <Mark name={w.name} />
                <span className="grow clip">{w.name}</span>
                {w._id === currentWorkspace._id && <Check size={14} className="pc-dim" />}
              </button>
            ))}
            <div className="sep" />
            <button role="menuitem" onClick={() => onAction("workspace")}><Plus size={14} /> New workspace</button>
            <Link role="menuitem" to="/dashboard/team"><Users size={14} /> People</Link>
            {canManage && <button role="menuitem" onClick={() => onAction("invite")}><UserPlus size={14} /> Invite people</button>}
            {canManage && <Link role="menuitem" to="/workspace-settings"><SlidersHorizontal size={14} /> Workspace settings</Link>}
          </Menu>
        </div>
      </div>

      <button className="pc-searchpill" onClick={onSearch} aria-label="Search">
        <Search size={14} />
        <span>Search</span>
        <kbd className="pc-kbd">Ctrl K</kbd>
      </button>

      <div className="pc-topright">
        {actions.length > 0 && (
          <div className="pc-menubtn">
            <button className="pc-btn sm" onClick={toggle("new")} aria-label="New" aria-haspopup="menu" aria-expanded={menu === "new"}><Plus size={14} /><span className="wide">New</span></button>
            <Menu open={menu === "new"} onClose={close} align="right" label="New">
              {actions.map(({ name, label, icon: Icon }) => <button key={name} role="menuitem" onClick={() => onAction(name)}><Icon size={14} /> {label}</button>)}
            </Menu>
          </div>
        )}
        {has("time") && <TimerChip />}
        <ThemeToggle />
        <NotificationsMenu />
        <div className="pc-menubtn">
          <button className="pc-iconbtn" onClick={toggle("account")} aria-label="Account" aria-haspopup="menu" aria-expanded={menu === "account"}><Avatar user={user} size="sm" /></button>
          <Menu open={menu === "account"} onClose={close} align="right" label="Account">
            <div className="who"><b>{user.name}</b><span>{user.email}</span></div>
            <div className="sep" />
            <Link role="menuitem" to="/profile-settings"><Settings size={14} /> Settings</Link>
            <button role="menuitem" onClick={logout}><LogOut size={14} /> Sign out</button>
          </Menu>
        </div>
      </div>
    </header>
  );
}
