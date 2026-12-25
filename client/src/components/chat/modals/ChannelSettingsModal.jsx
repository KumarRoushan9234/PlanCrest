import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { LogOut, Trash2, UserMinus } from "lucide-react";
import { useAuth } from "../../../contexts/AuthContext";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import chatService from "../../../services/chatService";
import { channelName } from "../../../utils/channelName";
import { Avatar, Badge, Button, Field, Modal, confirm } from "../../ui";

const reason = (error, fallback) => error.response?.data?.message || fallback;

/** Rename a channel, change its topic, manage who is in it, leave or delete it. */
export default function ChannelSettingsModal({ isOpen, onClose, channel, onUpdated, onGone }) {
  const { user } = useAuth();
  const { currentWorkspace, workspaceMembers } = useWorkspace();
  const [form, setForm] = useState({ name: "", topic: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isOpen || !channel) return;
    setForm({ name: channel.name, topic: channel.topic || "" });
    setError("");
    // Only when it opens or another channel is chosen: a live update must not undo typing
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, channel?._id]);

  if (!channel) return null;

  const direct = channel.category === "direct";
  const members = direct ? channel.participants : channel.members;
  const ids = new Set(members.map((m) => m._id));
  const candidates = workspaceMembers.map((m) => m.user).filter((u) => u && !ids.has(u._id));
  const canManage = channel.createdBy?._id === user._id || ["owner", "admin"].includes(currentWorkspace.role);
  const joined = ids.has(user._id);
  const canEdit = !direct && (joined || canManage);
  // The project's own channel is shown under the project's name, and everyone's channel includes everyone
  const named = !(channel.isDefault && channel.project);

  const save = async () => {
    if (!form.name.trim()) return setError("A channel needs a name");
    setBusy(true);
    try {
      const { data } = await chatService.updateChannel(channel._id, form);
      onUpdated(data);
      onClose();
    } catch (err) {
      setError(reason(err, "Couldn't save the channel"));
    } finally {
      setBusy(false);
    }
  };

  const changeMembers = async (request, message) => {
    try {
      onUpdated((await request).data);
    } catch (err) {
      toast.error(reason(err, message));
    }
  };

  const leave = async () => {
    if (!(await confirm({ title: `Leave ${channelName(channel, user._id)}?`, action: "Leave" }))) return;
    try {
      await chatService.removeMember(channel._id, user._id);
      onClose();
      onGone();
    } catch (err) {
      toast.error(reason(err, "Couldn't leave the channel"));
    }
  };

  const remove = async () => {
    if (!(await confirm({ title: `Delete ${channelName(channel, user._id)}?`, body: "Nobody will be able to open its messages.", action: "Delete channel" }))) return;
    try {
      await chatService.deleteChannel(channel._id);
      onClose();
      onGone();
    } catch (err) {
      toast.error(reason(err, "Couldn't delete the channel"));
    }
  };

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      onSubmit={canEdit ? save : undefined}
      title={channelName(channel, user._id)}
      footer={
        canEdit && (
          <>
            {canManage && !channel.isDefault && <Button type="button" variant="danger" icon={Trash2} onClick={remove}>Delete</Button>}
            {joined && !channel.isDefault && !canManage && <Button type="button" icon={LogOut} onClick={leave}>Leave</Button>}
            <span className="grow" />
            <Button type="button" onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary" loading={busy}>Save</Button>
          </>
        )
      }
    >
      {canEdit && (
        <>
          {named && <Field label="Name" error={error}><input className="pc-input" value={form.name} onChange={(e) => { setForm((f) => ({ ...f, name: e.target.value })); setError(""); }} maxLength={80} /></Field>}
          <Field label="Topic"><input className="pc-input" value={form.topic} onChange={(e) => setForm((f) => ({ ...f, topic: e.target.value }))} maxLength={200} /></Field>
        </>
      )}
      <Field label={`${members.length} ${members.length === 1 ? "person" : "people"}`}>
        <ul className="pc-list flush short">
          {members.map((m) => (
            <li key={m._id} className="pc-row still">
              <Avatar user={m} size="sm" />
              <span className="grow"><b>{m.name}</b></span>
              {!direct && channel.createdBy?._id === m._id && <Badge>Creator</Badge>}
              {canEdit && canManage && m._id !== user._id && <button type="button" className="pc-iconbtn" onClick={() => changeMembers(chatService.removeMember(channel._id, m._id), "Couldn't remove them")} aria-label={`Remove ${m.name}`}><UserMinus size={14} /></button>}
            </li>
          ))}
        </ul>
        {canEdit && candidates.length > 0 && (
          <select className="pc-select" value="" onChange={(e) => changeMembers(chatService.addMember(channel._id, e.target.value), "Couldn't add them")} aria-label="Add someone">
            <option value="">Add someone</option>
            {candidates.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
          </select>
        )}
      </Field>
    </Modal>
  );
}
