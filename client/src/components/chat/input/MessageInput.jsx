import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { FileText, Paperclip, Send, X } from "lucide-react";
import { useAuth } from "../../../contexts/AuthContext";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import { uploadService } from "../../../services";
import chatService from "../../../services/chatService";
import { Avatar, Spinner, cn } from "../../ui";
import EmojiPicker from "./EmojiPicker";

const TYPING_EVERY_MS = 2000;
const MAX_HEIGHT = 160;

/** onSend returns false when the message didn't go out, and the text is put back. */
export default function MessageInput({ onSend, placeholder, channelId, channelMembers = [], files: allowFiles = true }) {
  const { user } = useAuth();
  const { currentWorkspace, workspaceMembers } = useWorkspace();
  const [text, setText] = useState("");
  const [files, setFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [mention, setMention] = useState(null); // what follows the @ being typed
  const [cursor, setCursor] = useState(0);
  const box = useRef(null);
  const fileInput = useRef(null);
  const typingSent = useRef(0);

  useEffect(() => {
    box.current.style.height = "auto";
    box.current.style.height = `${Math.min(box.current.scrollHeight + 2, MAX_HEIGHT)}px`;
  }, [text]);

  const inChannel = new Set(channelMembers.map((m) => m._id));
  const people =
    mention === null
      ? []
      : workspaceMembers
          .map((m) => m.user)
          .filter((u) => u && u._id !== user?._id && u.name.toLowerCase().includes(mention.toLowerCase()))
          .sort((a, b) => inChannel.has(b._id) - inChannel.has(a._id))
          .slice(0, 6);

  const send = async () => {
    const content = text.trim();
    if ((!content && !files.length) || uploading) return;
    const [sentText, sentFiles] = [text, files];
    setText("");
    setFiles([]);
    setMention(null);
    if ((await onSend(content, files)) === false) {
      setText((now) => now || sentText);
      setFiles((now) => (now.length ? now : sentFiles));
    }
  };

  const onChange = (e) => {
    const { value, selectionStart } = e.target;
    setText(value);
    setMention(value.slice(0, selectionStart).match(/(?:^|\s)@([\p{L}\p{N}_.-]*)$/u)?.[1] ?? null);
    setCursor(0);
    if (channelId && value.trim() && Date.now() - typingSent.current > TYPING_EVERY_MS) {
      typingSent.current = Date.now();
      chatService.sendTypingIndicator(channelId).catch(() => {});
    }
  };

  const insert = (value, from = box.current.selectionStart) => {
    const at = from + value.length;
    setText(text.slice(0, from) + value + text.slice(box.current.selectionStart));
    requestAnimationFrame(() => {
      box.current?.focus();
      box.current?.setSelectionRange(at, at);
    });
  };

  const pick = (person) => {
    insert(`@${person.name} `, box.current.selectionStart - mention.length - 1);
    setMention(null);
  };

  const onKeyDown = (e) => {
    if (people.length) {
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (step) {
        e.preventDefault();
        return setCursor((c) => (c + step + people.length) % people.length);
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        return pick(people[cursor]);
      }
      if (e.key === "Escape") {
        e.preventDefault();
        return setMention(null);
      }
    }
    // Enter while an input method is composing picks a character, it doesn't send
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  const upload = async (list) => {
    if (!list.length) return;
    setUploading(true);
    const results = await Promise.allSettled(list.map((file) => uploadService.uploadChatAttachment({ file, workspaceId: currentWorkspace._id })));
    setFiles((now) => [...now, ...results.filter((r) => r.status === "fulfilled").map((r) => r.value.data)]);
    const failed = results.find((r) => r.status === "rejected");
    if (failed) toast.error(failed.reason?.response?.data?.message || "Couldn't upload the file");
    setUploading(false);
  };

  return (
    <form
      className="pc-composer"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      {(files.length > 0 || uploading) && (
        <div className="files">
          {files.map((file, i) => (
            <span key={file.url} className="pc-badge">
              <FileText size={12} /> {file.originalName || file.filename}
              <button type="button" aria-label={`Remove ${file.originalName || file.filename}`} onClick={() => setFiles(files.filter((_, at) => at !== i))}><X size={12} /></button>
            </span>
          ))}
          {uploading && <Spinner />}
        </div>
      )}
      {people.length > 0 && (
        <ul className="pc-menu up" role="listbox" aria-label="People">
          {people.map((p, i) => (
            <li key={p._id} role="option" aria-selected={i === cursor}>
              <button type="button" tabIndex={-1} className={cn(i === cursor && "on")} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(p)}><Avatar user={p} size="sm" /> {p.name}</button>
            </li>
          ))}
        </ul>
      )}
      <textarea
        ref={box}
        className="pc-textarea"
        rows={1}
        value={text}
        onChange={onChange}
        onKeyDown={onKeyDown}
        onBlur={() => setMention(null)}
        onPaste={(e) => {
          const pasted = [...e.clipboardData.files];
          if (allowFiles && pasted.length) {
            e.preventDefault();
            upload(pasted);
          }
        }}
        placeholder={placeholder}
        aria-label={placeholder}
      />
      <div className="tools">
        {allowFiles && <button type="button" className="pc-iconbtn" aria-label="Attach a file" disabled={uploading} onClick={() => fileInput.current.click()}><Paperclip size={16} /></button>}
        <EmojiPicker onSelect={(emoji) => insert(emoji)} />
        <button type="submit" className="pc-btn primary icon" aria-label="Send" disabled={uploading || (!text.trim() && !files.length)}><Send size={16} /></button>
      </div>
      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          upload([...e.target.files]);
          e.target.value = "";
        }}
      />
    </form>
  );
}
