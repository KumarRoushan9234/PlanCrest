import { useMemo, useState } from "react";
import { Pencil, Pin, PinOff, SquarePlus, Trash2 } from "lucide-react";
import { useAuth } from "../../../contexts/AuthContext";
import { formatMessageTime } from "../../../utils/dateFormatter";
import { formatFullMessage } from "../../../utils/messageFormatter";
import FilePreviewRenderer from "../../shared/FilePreviewRenderer";
import { Avatar, Button, cn } from "../../ui";
import EmojiPicker from "../input/EmojiPicker";

const EDIT_WINDOW_MS = 5 * 60 * 1000; // the server refuses later edits

function EditBox({ message, onSave, onClose }) {
  const [text, setText] = useState(message.content);
  const save = async () => {
    const next = text.trim();
    if (!next) return;
    if (next === message.content || (await onSave(message, next))) onClose();
  };
  const onKeyDown = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      save();
    }
  };
  return (
    <>
      <textarea className="pc-textarea" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKeyDown} aria-label="Edit message" autoFocus />
      <div className="pc-actions">
        <Button size="sm" variant="primary" disabled={!text.trim()} onClick={save}>Save</Button>
        <Button size="sm" variant="ghost" onClick={onClose}>Cancel</Button>
      </div>
    </>
  );
}

/** One message. Its actions appear on hover or keyboard focus. */
export default function MessageItem({ message, first, onEdit, onDelete, onReact, onPin, onMakeTask }) {
  const { user } = useAuth();
  const [editing, setEditing] = useState(false);
  const own = message.sender?._id === user?._id;
  const html = useMemo(() => formatFullMessage(message.content || "", message.contentFormat || "plain", message.mentions, message.taskMentions), [message]);
  const notes = [message.isEdited && "Edited", message.isPinned && "Pinned"].filter(Boolean).join(", ");

  return (
    <article className={cn("pc-message", first && "first", message.isPinned && "pinned")}>
      {first && <Avatar user={message.sender} name={message.sender ? undefined : "Former member"} />}
      <div className="body">
        {first && (
          <header>
            <b>{message.sender?.name || "Former member"}</b>
            <time dateTime={message.createdAt}>{formatMessageTime(message.createdAt)}</time>
          </header>
        )}
        {editing ? <EditBox message={message} onSave={onEdit} onClose={() => setEditing(false)} /> : html && <div className="text" dangerouslySetInnerHTML={{ __html: html }} />}
        {notes && <small className="pc-dim">{notes}</small>}
        {message.attachments?.map((file, i) => <FilePreviewRenderer key={file._id || i} file={file} variant="chat" />)}
        {message.reactions?.length > 0 && (
          <div className="reactions">
            {message.reactions.map((r) => (
              <button key={r.emoji} title={r.users?.map((u) => u.name).join(", ")} aria-pressed={Boolean(r.users?.some((u) => u._id === user?._id))} onClick={() => onReact(message, r.emoji)}>
                {r.emoji} {r.count}
              </button>
            ))}
          </div>
        )}
      </div>

      {!editing && (
        <div className="actions">
          <EmojiPicker label="React" align="right" onSelect={(emoji) => onReact(message, emoji)} />
          {onMakeTask && message.content && <button className="pc-iconbtn" onClick={() => onMakeTask(message)} aria-label="Make a task" title="Make a task"><SquarePlus size={16} /></button>}
          <button className="pc-iconbtn" onClick={() => onPin(message)} aria-label={message.isPinned ? "Unpin" : "Pin"}>{message.isPinned ? <PinOff size={16} /> : <Pin size={16} />}</button>
          {own && Date.now() - new Date(message.createdAt) < EDIT_WINDOW_MS && <button className="pc-iconbtn" onClick={() => setEditing(true)} aria-label="Edit"><Pencil size={16} /></button>}
          {own && <button className="pc-iconbtn" onClick={() => onDelete(message)} aria-label="Delete"><Trash2 size={16} /></button>}
        </div>
      )}
    </article>
  );
}
