import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { FileText, Paperclip, X } from "lucide-react";
import { projectService, uploadService } from "../../services";
import { Button, Card, CardHead, confirm } from "../ui";

export default function Attachments({ taskId, workspaceId }) {
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const input = useRef(null);

  const load = useCallback(() => projectService.getTaskAttachments(taskId).then((r) => setFiles(r.data || [])).catch(() => {}), [taskId]);
  useEffect(() => {
    load();
  }, [load]);

  const add = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      const uploaded = await uploadService.uploadChatAttachment({ file, workspaceId });
      await projectService.createTaskAttachment(taskId, uploaded.data);
      load();
    } catch (error) {
      toast.error(error?.response?.data?.error || error?.error || "Couldn't upload the file");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (file) => {
    if (!(await confirm({ title: `Delete ${file.originalName}?` }))) return;
    try {
      await projectService.deleteTaskAttachment(file._id);
      load();
    } catch (error) {
      toast.error(error?.error || "Couldn't delete the file");
    }
  };

  return (
    <Card>
      <CardHead title="Files">
        <Button size="sm" variant="ghost" icon={Paperclip} loading={busy} onClick={() => input.current.click()}>Add</Button>
      </CardHead>
      <input ref={input} type="file" hidden onChange={add} />
      <ul className="pc-list flush">
        {files.map((f) => (
          <li key={f._id} className="pc-row still">
            <FileText size={16} className="pc-dim" />
            <a className="grow" href={f.url} target="_blank" rel="noreferrer"><b>{f.originalName}</b></a>
            <button className="pc-iconbtn" onClick={() => remove(f)} aria-label={`Delete ${f.originalName}`}><X size={14} /></button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
