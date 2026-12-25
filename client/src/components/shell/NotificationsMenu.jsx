import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell } from "lucide-react";
import { notificationService } from "../../services";
import { useLive } from "../../hooks/useLive";
import { Avatar, Menu, Skeleton, cn, timeAgo } from "../ui";

const POLL_MS = 60_000;

export default function NotificationsMenu() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(null);
  const [failed, setFailed] = useState(false);
  const [unread, setUnread] = useState(0);

  const loadCount = useCallback(async () => {
    try {
      const res = await notificationService.getUnreadCount();
      setUnread(res?.data?.count ?? res?.count ?? 0);
    } catch {
      /* the bell stays quiet when the API is unreachable */
    }
  }, []);

  useEffect(() => {
    loadCount();
    const id = setInterval(() => document.visibilityState === "visible" && loadCount(), POLL_MS);
    return () => clearInterval(id);
  }, [loadCount]);
  useLive((event) => ["notification", "reconnected"].includes(event.type) && loadCount());

  useEffect(() => {
    if (!open) return;
    setFailed(false);
    notificationService.getNotifications({ limit: 20 }).then((res) => setItems(res?.data || [])).catch(() => setFailed(true));
  }, [open]);

  const openItem = (n) => {
    setOpen(false);
    if (!n.isRead) {
      setItems((list) => list.map((x) => (x._id === n._id ? { ...x, isRead: true } : x)));
      setUnread((c) => Math.max(0, c - 1));
      notificationService.markAsRead(n._id).catch(loadCount);
    }
    if (n.link?.startsWith("/")) navigate(n.link);
  };

  const markAll = () => {
    setItems((list) => list?.map((x) => ({ ...x, isRead: true })));
    setUnread(0);
    notificationService.markAllAsRead().catch(loadCount);
  };

  return (
    <div className="pc-menubtn">
      <button className="pc-iconbtn" onClick={() => setOpen((o) => !o)} aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} aria-haspopup="dialog" aria-expanded={open}>
        <Bell size={16} />
        {unread > 0 && <span className="count">{unread > 9 ? "9+" : unread}</span>}
      </button>
      <Menu open={open} onClose={() => setOpen(false)} align="right" role="dialog" label="Notifications" className="pc-notes">
        <header>
          <b>Notifications</b>
          {unread > 0 && <button className="pc-link" onClick={markAll}>Mark all read</button>}
        </header>
        <ul>
          {items === null && !failed && <li><Skeleton h={48} /></li>}
          {failed && <li className="pc-empty">Couldn't load notifications</li>}
          {items?.length === 0 && <li className="pc-empty">Nothing new</li>}
          {items?.map((n) => (
            <li key={n._id}>
              <button className={cn("item", !n.isRead && "new")} onClick={() => openItem(n)}>
                <Avatar user={n.sender} name={n.sender?.name ?? "PlanCrest"} size="sm" />
                <span className="grow"><span className="clamp">{n.title || n.message}</span>{n.title && n.message && n.message !== n.title && <span className="clamp pc-dim">{n.message}</span>}<small>{timeAgo(n.createdAt)}</small></span>
              </button>
            </li>
          ))}
        </ul>
      </Menu>
    </div>
  );
}
