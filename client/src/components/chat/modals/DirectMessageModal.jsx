import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useAuth } from "../../../contexts/AuthContext";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import chatService from "../../../services/chatService";
import { Avatar, Modal, SearchBox } from "../../ui";

export default function DirectMessageModal({ isOpen, onClose, onSuccess }) {
  const { currentWorkspace, workspaceMembers } = useWorkspace();
  const { user } = useAuth();
  const [query, setQuery] = useState("");
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    if (isOpen) setQuery("");
  }, [isOpen]);

  const q = query.trim().toLowerCase();
  const people = workspaceMembers.map((m) => m.user).filter((u) => u && u._id !== user?._id && `${u.name} ${u.email}`.toLowerCase().includes(q));

  const open = async (person) => {
    setOpening(true);
    try {
      const { data } = await chatService.getOrCreateDirectMessage(currentWorkspace._id, person._id);
      onSuccess(data);
      onClose();
    } catch (error) {
      toast.error(error.response?.data?.message || "Couldn't open the conversation");
    } finally {
      setOpening(false);
    }
  };

  return (
    <Modal open={isOpen} onClose={onClose} title="Message someone" size="small">
      <SearchBox value={query} onChange={setQuery} placeholder="Search people" autoFocus />
      <ul className="pc-list flush tall">
        {people.map((p) => (
          <li key={p._id}>
            <button type="button" className="pc-row" disabled={opening} onClick={() => open(p)}>
              <Avatar user={p} />
              <span className="grow"><b>{p.name}</b><small>{p.email}</small></span>
            </button>
          </li>
        ))}
        {people.length === 0 && <li className="pc-empty">No one found</li>}
      </ul>
    </Modal>
  );
}
