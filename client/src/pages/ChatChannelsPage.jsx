import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowLeft, MessageSquare, Plus, Search, Settings, UserPlus } from "lucide-react";
import ChannelList from "../components/chat/channels/ChannelList";
import TypingIndicator from "../components/chat/indicators/TypingIndicator";
import MessageInput from "../components/chat/input/MessageInput";
import MessageList from "../components/chat/messages/MessageList";
import { ChannelSettingsModal, CreateChannelModal, DirectMessageModal, SearchModal } from "../components/chat/modals";
import Layout from "../components/common-afterauth/Layout";
import { Button, EmptyState, SearchBox, Skeleton, cn } from "../components/ui";
import { useAuth } from "../contexts/AuthContext";
import { useChat } from "../contexts/ChatContext";
import { useWorkspace } from "../contexts/WorkspaceContext";
import { useLive } from "../hooks/useLive";
import { useMessages } from "../hooks/useMessages";
import { useFeatures } from "../hooks/useFeatures";
import chatService from "../services/chatService";
import { channelName } from "../utils/channelName";

const TYPING_SHOWN_MS = 3000;
const GROUPS = [
  { label: "Channels", has: (c) => c.category !== "direct" },
  { label: "People", has: (c) => c.category === "direct" },
];

/** Who is writing in this channel right now. */
const useTyping = (channelId, userId) => {
  const [people, setPeople] = useState([]);
  const timers = useRef(new Map());
  const stop = useCallback((id) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setPeople((list) => list.filter((p) => p.id !== id));
  }, []);

  useEffect(() => {
    const running = timers.current;
    return () => {
      running.forEach(clearTimeout);
      running.clear();
      setPeople([]);
    };
  }, [channelId]);

  useLive((event) => {
    if (event.channelId !== channelId) return;
    if (event.type === "new_message") stop(event.message.sender?._id);
    if (event.type !== "typing" || event.userId === userId) return;
    clearTimeout(timers.current.get(event.userId));
    timers.current.set(event.userId, setTimeout(() => stop(event.userId), TYPING_SHOWN_MS));
    setPeople((list) => (list.some((p) => p.id === event.userId) ? list : [...list, { id: event.userId, name: event.userName }]));
  });
  return people.map((p) => p.name);
};

function Conversation({ channel, onBack, onSearch, onSettings }) {
  const { user } = useAuth();
  const { markRead, reading } = useChat();
  const name = channelName(channel, user._id);
  const has = useFeatures();
  // The new task starts with the message's first line, in the channel's project if it has one
  const makeTask = (message) =>
    window.dispatchEvent(new CustomEvent("pc:modal", { detail: { name: "task", title: message.content.split("\n")[0], projectId: channel.project?._id ?? channel.project } }));
  const typing = useTyping(channel._id, user._id);
  const { messages, status, reload, send, actions } = useMessages({
    id: channel._id,
    fetchMessages: async () => (await chatService.getChannelMessages(channel._id)).data,
    post: (content, attachments) => chatService.sendMessage(channel._id, { content, attachments }),
    isHere: (event) => event.channelId === channel._id,
  });

  useEffect(() => {
    reading.current = channel._id;
    markRead(channel._id);
    chatService.updateLastSelectedChannel(channel._id).catch(() => {});
    const onVisible = () => document.visibilityState === "visible" && markRead(channel._id);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      reading.current = null;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [channel._id, markRead, reading]);

  return (
    <section className="pc-chat-main" aria-label={name}>
      <header>
        <button className="pc-iconbtn back" onClick={onBack} aria-label="All channels"><ArrowLeft size={16} /></button>
        <h2>{name}</h2>
        {channel.topic && <span className="topic">{channel.topic}</span>}
        <span className="grow" />
        <button className="pc-iconbtn" onClick={onSearch} aria-label="Search messages"><Search size={16} /></button>
        <button className="pc-iconbtn" onClick={onSettings} aria-label={channel.category === "direct" ? "Conversation details" : "Channel settings"}><Settings size={16} /></button>
      </header>
      <MessageList key={channel._id} messages={messages} status={status} onRetry={reload} currentUserId={user._id} actions={{ ...actions, onMakeTask: has("projects") ? makeTask : undefined }} />
      <TypingIndicator users={typing} />
      <MessageInput key={`input-${channel._id}`} onSend={send} placeholder={`Message ${name}`} channelId={channel._id} channelMembers={channel.members} />
    </section>
  );
}

export default function ChatChannelsPage() {
  const { currentWorkspace } = useWorkspace();
  const { user } = useAuth();
  const { channels, failed, reload, setChannels, change } = useChat();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState(null); // create | search | direct | settings
  const [listOpen, setListOpen] = useState(false); // phones show the list or the conversation
  const close = () => setModal(null);

  // The open channel lives in the address, so Back, reload and links work
  const lastId = String(user.lastSelected?.channel?.id ?? "");
  const wanted = params.get("channel");
  const selected = channels?.find((c) => c._id === wanted) || channels?.find((c) => c._id === lastId) || channels?.[0];
  const open = (channel) => {
    setListOpen(false);
    setParams({ channel: channel._id });
  };
  const add = (channel) => {
    setChannels((list) => (list?.some((c) => c._id === channel._id) ? list : [channel, ...(list || [])]));
    open(channel);
  };

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (channels || []).filter((c) => !q || channelName(c, user._id).toLowerCase().includes(q));
  }, [channels, query, user._id]);

  return (
    <Layout fill>
      <div className={cn("pc-chat", listOpen && "list-open")}>
        <aside className="pc-chat-side" aria-label="Channels">
          <header>
            <h1>Chat</h1>
            <span className="grow" />
            <button className="pc-iconbtn" onClick={() => setModal("direct")} aria-label="Message someone"><UserPlus size={16} /></button>
            {currentWorkspace.role !== "client" && <button className="pc-iconbtn" onClick={() => setModal("create")} aria-label="New channel"><Plus size={16} /></button>}
          </header>
          <SearchBox value={query} onChange={setQuery} placeholder="Filter" />
          <div className="scroll">
            {!channels && !failed && <div style={{ display: "grid", gap: 8, padding: "12px 8px" }}><Skeleton h={24} /><Skeleton h={24} /><Skeleton h={24} /></div>}
            {GROUPS.map((group) => {
              const list = visible.filter(group.has);
              return list.length > 0 && <ChannelList key={group.label} label={group.label} channels={list} selectedId={selected?._id} onSelect={open} currentUserId={user._id} />;
            })}
          </div>
        </aside>

        {selected ? (
          <Conversation channel={selected} onBack={() => setListOpen(true)} onSearch={() => setModal("search")} onSettings={() => setModal("settings")} />
        ) : (
          <section className="pc-chat-main center">
            {failed ? <EmptyState title="Couldn't load chat" action={<Button onClick={reload}>Try again</Button>} /> : channels && <EmptyState icon={MessageSquare} title="No channels yet" action={currentWorkspace.role !== "client" && <Button variant="primary" onClick={() => setModal("create")}>New channel</Button>} />}
          </section>
        )}
      </div>

      <CreateChannelModal isOpen={modal === "create"} onClose={close} onSuccess={add} />
      <SearchModal isOpen={modal === "search"} onClose={close} channels={channels || []} onOpen={open} />
      <DirectMessageModal isOpen={modal === "direct"} onClose={close} onSuccess={add} />
      <ChannelSettingsModal isOpen={modal === "settings"} onClose={close} channel={selected} onUpdated={(updated) => change(updated._id, () => updated)} onGone={reload} />
    </Layout>
  );
}
