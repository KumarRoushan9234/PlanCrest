import { useRef, useState } from "react";
import { Avatar, Button } from "../ui";

const MENTION = /(^|\s)@([\p{L}\p{N}. '-]{0,40})$/u;

/** Comment field with @name suggestions. The server reads the names from the text. */
export default function CommentBox({ people, onSend }) {
  const [text, setText] = useState("");
  const [query, setQuery] = useState(null);
  const ref = useRef(null);

  const matches = query === null ? [] : people.filter((p) => p.name.toLowerCase().startsWith(query.toLowerCase())).slice(0, 5);

  const change = (e) => {
    setText(e.target.value);
    const found = MENTION.exec(e.target.value.slice(0, e.target.selectionStart));
    setQuery(found ? found[2] : null);
  };

  const pick = (person) => {
    const caret = ref.current.selectionStart;
    const start = caret - query.length;
    setText(`${text.slice(0, start)}${person.name} ${text.slice(caret)}`);
    setQuery(null);
    ref.current.focus();
  };

  const send = async () => {
    const content = text.trim();
    if (!content) return;
    setText("");
    if (!(await onSend(content))) setText(content);
  };

  const onKeyDown = (e) => {
    if (matches.length && (e.key === "Enter" || e.key === "Tab")) {
      e.preventDefault();
      pick(matches[0]);
    } else if (e.key === "Escape") setQuery(null);
    else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) send();
  };

  return (
    <div className="pc-comment-box">
      <textarea ref={ref} className="pc-textarea" value={text} onChange={change} onKeyDown={onKeyDown} placeholder="Comment, or @ to mention" aria-label="Comment" />
      {matches.length > 0 && (
        <div className="pc-menu up">
          {matches.map((p) => (
            <button key={p._id} type="button" onMouseDown={(e) => { e.preventDefault(); pick(p); }}>
              <Avatar user={p} size="sm" /> {p.name}
            </button>
          ))}
        </div>
      )}
      {text.trim() && <Button size="sm" variant="primary" onClick={send}>Comment</Button>}
    </div>
  );
}
