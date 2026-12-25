import { Hash, Lock } from "lucide-react";
import { channelName } from "../../../utils/channelName";
import { Avatar, cn } from "../../ui";

export default function ChannelList({ label, channels, selectedId, onSelect, currentUserId }) {
  return (
    <section>
      <h3 className="pc-navlabel">{label}</h3>
      <ul className="pc-channels">
        {channels.map((channel) => {
          const person = channel.category === "direct" && channel.participants?.find((p) => p._id !== currentUserId);
          const selected = selectedId === channel._id;
          const unread = channel.unreadCount;
          const Icon = channel.type === "private" ? Lock : Hash;
          return (
            <li key={channel._id}>
              <button className={cn("pc-navitem", selected && "active", unread > 0 && "unread")} aria-current={selected || undefined} onClick={() => onSelect(channel)}>
                {person ? <Avatar user={person} size="sm" /> : <Icon size={16} />}
                <span className="name">{channelName(channel, currentUserId)}</span>
                {unread > 0 && <span className="badge" aria-label={`${unread} unread`}>{unread > 99 ? "99+" : unread}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
