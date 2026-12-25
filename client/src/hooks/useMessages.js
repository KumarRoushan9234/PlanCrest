import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { confirm } from "../components/ui";
import chatService from "../services/chatService";
import { useLive } from "./useLive";

const reason = (error, fallback) => error.response?.data?.message || fallback;

/**
 * One conversation, kept live. `fetchMessages` and `post` say where it lives: a
 * channel or a task's discussion. `isHere(event)` picks its events from the stream.
 */
export const useMessages = ({ id, fetchMessages, post, isHere }) => {
  const [messages, setMessages] = useState([]);
  const [status, setStatus] = useState("loading"); // loading | ready | failed
  const how = useRef({});
  useEffect(() => {
    // Keeps `id`, which the loading below compares against
    Object.assign(how.current, { fetchMessages, post, isHere });
  });

  const reload = useCallback(async () => {
    if (!id) return;
    const current = how.current.fetchMessages;
    try {
      const list = await current();
      // The person may have opened another conversation meanwhile
      if (how.current.id === id) {
        setMessages(list);
        setStatus("ready");
      }
    } catch {
      if (how.current.id === id) setStatus((s) => (s === "ready" ? s : "failed"));
    }
  }, [id]);

  useEffect(() => {
    how.current.id = id;
    setMessages([]);
    setStatus("loading");
    reload();
    return () => {
      how.current.id = null;
    };
  }, [id, reload]);

  // Your own changes arrive twice, in the reply and over the live stream
  const put = useCallback((message) => {
    setMessages((list) => {
      if (message.isDeleted) return list.filter((m) => m._id !== message._id);
      return list.some((m) => m._id === message._id) ? list.map((m) => (m._id === message._id ? message : m)) : [...list, message];
    });
  }, []);
  const replace = useCallback((message) => setMessages((list) => (message.isDeleted ? list.filter((m) => m._id !== message._id) : list.map((m) => (m._id === message._id ? message : m)))), []);

  useLive((event) => {
    if (event.type === "reconnected") reload();
    else if (event.type === "new_message" && isHere(event)) put(event.message);
    else if (event.type === "message_updated" && isHere(event)) replace(event.message);
  });

  const attempt = async (request, apply, message) => {
    try {
      apply((await request).data);
      return true;
    } catch (error) {
      toast.error(reason(error, message));
      return false;
    }
  };

  return {
    messages,
    status,
    reload,
    send: (content, attachments) => attempt(how.current.post(content, attachments), put, "Couldn't send the message"),
    actions: {
      onEdit: (message, content) => attempt(chatService.updateMessage(message._id, content), replace, "Couldn't save the change"),
      onReact: (message, emoji) => attempt(chatService.addReaction(message._id, emoji), replace, "Couldn't add the reaction"),
      onPin: (message) => attempt(chatService.pinMessage(message._id), replace, "Couldn't pin the message"),
      onDelete: async (message) => {
        if (await confirm({ title: "Delete this message?", action: "Delete" })) attempt(chatService.deleteMessage(message._id), replace, "Couldn't delete the message");
      },
    },
  };
};
