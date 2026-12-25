import { Download, FileText } from "lucide-react";
import { buildDownloadUrl, fileSize, getMimeGroup } from "../../utils/fileUtils";

/** A file sent in a chat: pictures and videos show themselves, the rest is a row to download. */
export default function FilePreviewRenderer({ file }) {
  const name = file.originalName || file.filename || "File";
  const kind = getMimeGroup(file.mimeType, name);
  if (kind === "image") return <a className="pc-shot" href={file.url} target="_blank" rel="noreferrer"><img src={file.thumbnailUrl || file.url} alt={name} loading="lazy" /></a>;
  if (kind === "video") return <video className="pc-shot" src={file.url} controls preload="metadata" aria-label={name} />;
  const opens = kind === "pdf";
  return (
    <a className="pc-file" href={opens ? file.url : buildDownloadUrl(file.url, name)} target="_blank" rel="noreferrer">
      <FileText size={16} />
      <span className="grow"><b>{name}</b>{file.size > 0 && <small>{fileSize(file.size)}</small>}</span>
      {!opens && <Download size={14} />}
    </a>
  );
}
