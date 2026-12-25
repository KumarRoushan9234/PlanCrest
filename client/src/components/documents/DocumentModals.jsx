import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Download, ExternalLink, FileText, Mail, Share2 } from "lucide-react";
import { chatService } from "../../services/chatService";
import { useAuth } from "../../contexts/AuthContext";
import { useChat } from "../../contexts/ChatContext";
import { useFeatures } from "../../hooks/useFeatures";
import { channelName } from "../../utils/channelName";
import { buildDownloadUrl } from "../../utils/fileUtils";
import { Button, CodeBox, EmptyState, Field, Modal } from "../ui";

const isImage = (d) => d?.mimeType?.startsWith("image/");
const isPdf = (d) => d?.mimeType?.includes("pdf") && d?.provider !== "google_drive";

export function DocumentPreviewModal({ document: doc, isOpen, onClose, onShare }) {
  if (!doc) return null;
  const external = doc.provider === "google_drive";
  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      title={doc.originalName || doc.filename}
      size="wide"
      footer={
        <>
          <Button icon={Share2} onClick={() => onShare(doc)}>Share</Button>
          <a className="pc-btn" href={external ? doc.url : buildDownloadUrl(doc.url, doc.originalName)} target="_blank" rel="noreferrer">{external ? <ExternalLink size={14} /> : <Download size={14} />}{external ? "Open in Drive" : "Download"}</a>
        </>
      }
    >
      {isImage(doc) ? (
        <img src={doc.url} alt={doc.originalName} style={{ maxWidth: "100%", maxHeight: "65vh", margin: "0 auto", borderRadius: 8, objectFit: "contain" }} />
      ) : isPdf(doc) ? (
        <iframe title={doc.originalName} src={doc.url} style={{ width: "100%", height: "65vh", border: 0, borderRadius: 8, background: "#fff" }} />
      ) : (
        <EmptyState icon={FileText} title="No preview" />
      )}
    </Modal>
  );
}

export function DocumentRenameModal({ document: doc, isOpen, onClose, onSubmit, loading = false }) {
  const [name, setName] = useState("");
  useEffect(() => {
    if (doc) setName(doc.originalName || doc.filename || "");
  }, [doc]);
  if (!doc) return null;
  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      onSubmit={() => name.trim() && onSubmit({ name })}
      title="Rename"
      size="small"
      footer={
        <>
          <Button type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={loading} disabled={!name.trim()}>Save</Button>
        </>
      }
    >
      <Field label="Name"><input className="pc-input" autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={200} /></Field>
    </Modal>
  );
}

export function DocumentShareModal({ document: doc, isOpen, onClose }) {
  const { user } = useAuth();
  const { channels } = useChat();
  const has = useFeatures();
  const [channel, setChannel] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setChannel("");
    setError("");
  }, [doc]);
  if (!doc) return null;

  const link = new URL(doc.url, window.location.href).href;
  const name = doc.originalName || doc.filename;
  const email = `mailto:?subject=${encodeURIComponent(name)}&body=${encodeURIComponent(link)}`;

  const send = async () => {
    if (!channel) return setError("Choose a channel");
    setBusy(true);
    try {
      const { mimeType, size, bytes, publicId, resourceType, folder } = doc;
      await chatService.sendMessage(channel, { content: "", attachments: [{ url: doc.url, filename: name, originalName: name, mimeType, size, bytes, publicId, resourceType, folder, thumbnailUrl: doc.thumbnailUrl || doc.url }] });
      toast.success("Sent");
      onClose();
    } catch (e) {
      setError(e?.response?.data?.error || e?.error || "Couldn't send it");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={isOpen} onClose={onClose} title={`Share ${name}`}>
      <Field label="Link"><CodeBox text={link} /></Field>
      <div><a className="pc-btn" href={email}><Mail size={14} /> Email</a></div>
      {has("chat") && channels?.length > 0 && (
        <Field label="Send in chat" error={error}>
          <div className="pc-codebox">
            <select className="pc-select" aria-label="Channel" value={channel} onChange={(e) => { setChannel(e.target.value); setError(""); }}>
              <option value="">Choose a channel</option>
              {channels.map((c) => <option key={c._id} value={c._id}>{c.type === "direct" ? "" : "# "}{channelName(c, user._id)}</option>)}
            </select>
            <Button variant="primary" loading={busy} onClick={send}>Send</Button>
          </div>
        </Field>
      )}
    </Modal>
  );
}
