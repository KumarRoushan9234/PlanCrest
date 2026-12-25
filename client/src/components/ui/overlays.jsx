// Dialogs, drawers, menus and the confirm prompt. They share one set of rules:
// focus moves in and is kept in, Escape closes only the one on top, and focus goes back where it was.
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { Button } from "./primitives";
import { cn } from "./utils";

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), iframe, [tabindex="0"]';
const stack = [];

const focusable = (root) => [...root.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null && !el.hidden);

/** Everything a dialog needs from the keyboard. Attach the returned ref to its box. */
// eslint-disable-next-line react-refresh/only-export-components
export function useDialog(open, onClose) {
  const ref = useRef(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useLayoutEffect(() => {
    if (!open || !ref.current) return undefined;
    const box = ref.current;
    const id = {};
    const before = document.activeElement;
    stack.push(id);
    // autoFocus has already run; otherwise start on the first field, or the box itself
    if (!box.contains(before)) (box.querySelector("input:not([type=hidden]):not([type=checkbox]):not(:disabled), textarea:not(:disabled), [data-autofocus]") || box).focus();

    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKey = (e) => {
      if (stack.at(-1) !== id) return;
      if (e.key === "Escape" && !e.defaultPrevented) {
        e.preventDefault();
        close.current?.();
      } else if (e.key === "Tab") {
        const items = focusable(box);
        const [first, last] = [items[0], items.at(-1)];
        const at = document.activeElement;
        if (!first) e.preventDefault();
        else if (e.shiftKey ? at === first || !box.contains(at) || at === box : at === last || !box.contains(at)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      stack.splice(stack.indexOf(id), 1);
      document.body.style.overflow = overflow;
      if (before instanceof HTMLElement && before.isConnected) before.focus();
    };
  }, [open]);

  return ref;
}

function DialogHead({ id, title, onClose }) {
  return (
    <header className="pc-modal-head">
      <h2 id={id}>{title}</h2>
      {onClose && (
        <button type="button" className="pc-iconbtn" onClick={onClose} aria-label="Close">
          <X size={16} />
        </button>
      )}
    </header>
  );
}

/** Pass onSubmit to make the whole dialog a form, so Enter and the footer's submit button both work. */
export function Modal({ open, onClose, title, size = "", footer, children, onSubmit, role = "dialog" }) {
  const ref = useDialog(open, onClose);
  const titleId = useId();
  if (!open) return null;
  const Box = onSubmit ? "form" : "div";
  return createPortal(
    <div className="pc-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <Box
        className={cn("pc-modal", size)}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        ref={ref}
        noValidate={onSubmit ? true : undefined}
        onSubmit={
          onSubmit &&
          ((e) => {
            e.preventDefault();
            e.stopPropagation(); // React bubbles through portals; a form behind this one must not submit
            onSubmit(e);
          })
        }
      >
        <DialogHead id={titleId} title={title} onClose={onClose} />
        {children && <div className="pc-modal-body">{children}</div>}
        {footer && <footer className="pc-modal-foot">{footer}</footer>}
      </Box>
    </div>,
    document.body
  );
}

export function Drawer({ open, onClose, title, children, className = "" }) {
  const ref = useDialog(open, onClose);
  const titleId = useId();
  if (!open) return null;
  return createPortal(
    <div className="pc-overlay side" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <aside className={cn("pc-drawer", className)} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} ref={ref}>
        <DialogHead id={titleId} title={title} onClose={onClose} />
        {children}
      </aside>
    </div>,
    document.body
  );
}

/**
 * Closes when clicking outside, pressing Escape or tabbing away. Arrow keys move
 * through it. The parent owns `open`; put it next to its button in a .pc-menubtn.
 */
export function Menu({ open, onClose, className = "", align = "left", direction = "down", role = "menu", label, children }) {
  const ref = useRef(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useLayoutEffect(() => {
    if (!open || !ref.current) return undefined;
    const box = ref.current;
    const before = document.activeElement;
    const items = () => focusable(box);
    items()[0]?.focus({ preventScroll: true });

    // Keep it on screen, whichever side it opens from
    const { left, right } = box.getBoundingClientRect();
    const margin = 8;
    if (left < margin) box.style.translate = `${margin - left}px 0`;
    else if (right > window.innerWidth - margin) box.style.translate = `${window.innerWidth - margin - right}px 0`;

    const onDown = (e) => {
      // The button that opened it closes it itself
      if (!box.contains(e.target) && !box.parentElement?.contains(e.target)) close.current?.();
    };
    const onKey = (e) => {
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      const list = items();
      const at = list.indexOf(document.activeElement);
      if (e.key === "Escape") {
        e.preventDefault();
        before?.focus?.();
        close.current?.();
      } else if (e.key === "Tab" && role === "menu") {
        close.current?.();
      } else if (step && !e.target.matches?.("textarea, select")) {
        e.preventDefault();
        list[(at + step + list.length) % list.length]?.focus();
      } else if ((e.key === "Home" || e.key === "End") && !e.target.matches?.("input, textarea")) {
        e.preventDefault();
        list.at(e.key === "Home" ? 0 : -1)?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey, true);
      // Closed by choosing something: the focused item is gone, so go back to the button
      if (document.activeElement === document.body && before?.isConnected) before.focus?.();
    };
  }, [open, role]);

  if (!open) return null;
  return (
    <div ref={ref} className={cn("pc-menu", align === "right" && "right", direction, className)} role={role} aria-label={label} onClick={(e) => role === "menu" && e.target.closest("button, a") && onClose?.()}>
      {children}
    </div>
  );
}

let ask;

/** `if (!(await confirm({ title: "Delete this event?", action: "Delete" }))) return;` */
// eslint-disable-next-line react-refresh/only-export-components
export const confirm = (options) => (ask ? ask(options) : Promise.resolve(false));

/** Mounted once, next to the router. */
export function ConfirmHost() {
  const [request, setRequest] = useState(null);
  useEffect(() => {
    ask = (options) =>
      new Promise((resolve) => {
        setRequest((previous) => {
          previous?.resolve(false);
          return { ...options, resolve };
        });
      });
    return () => {
      ask = undefined;
    };
  }, []);

  const answer = (value) => {
    request?.resolve(value);
    setRequest(null);
  };

  return (
    <Modal
      open={Boolean(request)}
      onClose={() => answer(false)}
      title={request?.title}
      size="small"
      role="alertdialog"
      footer={
        <>
          <Button type="button" onClick={() => answer(false)}>Cancel</Button>
          <Button type="button" variant={request?.safe ? "primary" : "destroy"} data-autofocus onClick={() => answer(true)}>{request?.action || "Delete"}</Button>
        </>
      }
    >
      {request?.body && <p className="pc-muted" style={{ margin: 0 }}>{request.body}</p>}
    </Modal>
  );
}
