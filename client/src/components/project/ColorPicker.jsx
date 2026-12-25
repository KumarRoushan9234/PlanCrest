import { Check } from "lucide-react";
import { PROJECT_COLORS } from "./projectLook";

export default function ColorPicker({ value, onChange }) {
  return (
    <div className="pc-swatches">
      {PROJECT_COLORS.map((color) => (
        <button key={color.value} type="button" style={{ background: color.value }} aria-label={color.label} aria-pressed={value === color.value} onClick={() => onChange(color.value)}>
          {value === color.value && <Check size={14} />}
        </button>
      ))}
    </div>
  );
}
