/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useFeatures } from "../hooks/useFeatures";
import { useLive } from "../hooks/useLive";
import chatService from "../services/chatService";
import { useAuth } from "./AuthContext";
import { useWorkspace } from "./WorkspaceContext";

const ChatContext = createContext(null);

/** The workspace's channels, kept current for the sidebar's unread badge and the chat page. */
export const useChat = () => useContext(ChatContext);

export function ChatProvider({ children }) {
  const { user } = useAuth();
  const { currentWorkspace } = useWorkspace();
  const has = useFeatures();
  const workspaceId = user && has("chat") ? currentWorkspace?._id : undefined;
  const [channels, setChannels] = useState(null); // null while loading
  const [failed, setFailed] = useState(false);
  const reading = useRef(null); // the channel on screen

  const reload = useCallback(async () => {
    if (!workspaceId) return;
    try {
      const { data } = await chatService.getWorkspaceChannels(workspaceId);
      setChannels(data);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [workspaceId]);

  useEffect(() => {
    setChannels(null);
    reload();
  }, [reload]);

  const change = useCallback((id, patch) => setChannels((list) => list?.map((c) => (c._id === id ? { ...c, ...patch(c) } : c))), []);
  const markRead = useCallback(
    (id) => {
      change(id, () => ({ unreadCount: 0 }));
      chatService.markAsRead(id).catch(() => {});
    },
    [change]
  );

  useLive((event) => {
    if (event.type === "channels_changed" || event.type === "reconnected") reload();
    if (event.type !== "new_message" || !event.channelId) return;
    if (!channels?.some((c) => c._id === event.channelId)) return void reload();
    const mine = event.message.sender?._id === user?._id;
    const seen = reading.current === event.channelId && document.visibilityState === "visible";
    if (seen && !mine) markRead(event.channelId);
    else if (!seen && !mine) change(event.channelId, (c) => ({ unreadCount: c.unreadCount + 1 }));
  });

  const value = useMemo(
    () => ({ channels, failed, reload, change, markRead, setChannels, reading, unread: channels?.reduce((sum, c) => sum + c.unreadCount, 0) || 0 }),
    [channels, failed, reload, change, markRead]
  );
  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}
