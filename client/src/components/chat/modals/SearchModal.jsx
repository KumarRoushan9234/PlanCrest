import { useEffect, useState } from "react";
import { useAuth } from "../../../contexts/AuthContext";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import chatService from "../../../services/chatService";
import { channelName } from "../../../utils/channelName";
import { formatMessageTime } from "../../../utils/dateFormatter";
import { Avatar, Modal, SearchBox, Spinner } from "../../ui";

/** Finds messages in every channel this person can open. Choosing one opens its channel. */
export default function SearchModal({ isOpen, onClose, channels, onOpen }) {
  const { currentWorkspace } = useWorkspace();
  const { user } = useAuth();
  const [query, setQuery] = useState("");
  const [filesOnly, setFilesOnly] = useState(false);
  const [results, setResults] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setQuery("");
    setFilesOnly(false);
  }, [isOpen]);

  const q = query.trim();
  const workspaceId = currentWorkspace?._id;
  useEffect(() => {
    setFailed(false);
    if (!q && !filesOnly) return setResults(null);
    let live = true;
    const timer = setTimeout(() => {
      chatService
        .searchMessages(workspaceId, { query: q || undefined, hasFiles: filesOnly || undefined })
        .then((r) => live && setResults(r.data || []))
        .catch(() => live && setFailed(true));
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q, filesOnly, workspaceId]);

  const searching = (q || filesOnly) && results === null && !failed;

  return (
    <Modal open={isOpen} onClose={onClose} title="Search messages">
      <SearchBox value={query} onChange={setQuery} placeholder="Search messages" autoFocus />
      <label className="pc-check"><input type="checkbox" checked={filesOnly} onChange={(e) => setFilesOnly(e.target.checked)} /> With files</label>
      {searching && <div className="pc-empty"><Spinner /></div>}
      {failed && <div className="pc-empty">Couldn't search. Try again.</div>}
      {results && (
        <ul className="pc-list flush tall">
          {results.map((m) => {
            const channel = channels.find((c) => c._id === String(m.channel?._id ?? m.channel));
            return (
              <li key={m._id}>
                <button type="button" className="pc-row top" onClick={() => { onOpen(channel ?? m.channel); onClose(); }}>
                  <Avatar user={m.sender} size="sm" />
                  <span className="grow">
                    <small>{m.sender?.name || "Former member"} in {channel ? channelName(channel, user?._id) : m.channel?.name}, {formatMessageTime(m.createdAt)}</small>
                    <span className="clamp">{m.content || m.attachments?.map((a) => a.originalName || a.filename).join(", ")}</span>
                  </span>
                </button>
              </li>
            );
          })}
          {results.length === 0 && <li className="pc-empty">No messages found</li>}
        </ul>
      )}
    </Modal>
  );
}
