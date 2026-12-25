import { useState } from "react";
import { Smile } from "lucide-react";
import { EMOJI } from "../../../utils/emojiUtils";
import { Menu } from "../../ui";

export default function EmojiPicker({ onSelect, label = "Add an emoji", align = "right", direction = "up" }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="pc-menubtn">
      <button type="button" className="pc-iconbtn" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}><Smile size={16} /></button>
      <Menu open={open} onClose={() => setOpen(false)} align={align} direction={direction} label={label} className="fit">
        <div className="pc-emoji">
          {EMOJI.map(({ emoji, name }) => <button key={name} type="button" role="menuitem" aria-label={name} onClick={() => onSelect(emoji)}>{emoji}</button>)}
        </div>
      </Menu>
    </div>
  );
}
