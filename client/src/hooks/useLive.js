import axios from "axios";
import { useEffect, useRef } from "react";
import { API_BASE_URL } from "../config/api";

const EVENT = "pc:live";

/** Sent with every request, so this tab can tell its own changes from other people's. */
export const TAB_ID = Math.random().toString(36).slice(2);
axios.defaults.headers.common["X-Tab"] = TAB_ID;

/** Opened once per tab. The browser reconnects by itself; "reconnected" says to fetch what was missed. */
export const useLiveStream = (workspaceId) => {
  useEffect(() => {
    if (!workspaceId) return undefined;
    let dropped = false;
    const send = (detail) => window.dispatchEvent(new CustomEvent(EVENT, { detail }));
    const source = new EventSource(`${API_BASE_URL}/workspaces/${workspaceId}/events`, { withCredentials: true });
    source.onopen = () => {
      if (dropped) send({ type: "reconnected" });
      dropped = false;
    };
    source.onerror = () => {
      dropped = true;
    };
    source.onmessage = (event) => send(JSON.parse(event.data));
    return () => source.close();
  }, [workspaceId]);
};

/** Runs `handler` for every live event: new_message, message_updated, channels_changed, typing, project_changed, reconnected. */
export const useLive = (handler) => {
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });
  useEffect(() => {
    const onEvent = (e) => latest.current(e.detail);
    window.addEventListener(EVENT, onEvent);
    return () => window.removeEventListener(EVENT, onEvent);
  }, []);
};
