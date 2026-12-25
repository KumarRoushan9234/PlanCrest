/** A case-insensitive "contains" match that treats what was typed as plain text. */
export const contains = (text) => new RegExp(String(text ?? "").slice(0, 200).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
