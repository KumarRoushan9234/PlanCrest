import { Fragment, useLayoutEffect, useRef } from "react";
import { formatDateSeparator, isSameDay } from "../../../utils/dateFormatter";
import { Button, EmptyState, Skeleton } from "../../ui";
import MessageItem from "./MessageItem";

const GROUP_MS = 5 * 60 * 1000;
const NEAR_END_PX = 160;

const Loading = () => (
  <div style={{ display: "grid", gap: 24, padding: 8 }} role="status" aria-label="Loading messages">
    {[60, 40, 70, 50].map((width) => <div key={width} style={{ display: "grid", gap: 8 }}><Skeleton h={12} w={120} /><Skeleton h={12} w={`${width}%`} /></div>)}
  </div>
);

/** The scrolling conversation. Follows new messages only when already reading the latest ones. */
export default function MessageList({ messages, status, onRetry, currentUserId, actions }) {
  const scroller = useRef(null);
  const atEnd = useRef(true);
  const last = messages.at(-1);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && (atEnd.current || last?.sender?._id === currentUserId)) el.scrollTop = el.scrollHeight;
  }, [last?._id, last?.sender?._id, last?.reactions?.length, currentUserId]);

  if (messages.length === 0) {
    return (
      <div className="pc-messages">
        {status === "loading" ? <Loading /> : status === "failed" ? <EmptyState title="Couldn't load messages" action={<Button onClick={onRetry}>Try again</Button>} /> : <EmptyState title="No messages yet" />}
      </div>
    );
  }

  return (
    <div
      className="pc-messages"
      ref={scroller}
      tabIndex={0}
      role="log"
      aria-label="Messages"
      onScroll={(e) => {
        const { scrollHeight, scrollTop, clientHeight } = e.currentTarget;
        atEnd.current = scrollHeight - scrollTop - clientHeight < NEAR_END_PX;
      }}
    >
      {messages.map((message, i) => {
        const previous = messages[i - 1];
        const newDay = !previous || !isSameDay(message.createdAt, previous.createdAt);
        const first = newDay || !message.sender || previous.sender?._id !== message.sender._id || new Date(message.createdAt) - new Date(previous.createdAt) > GROUP_MS;
        return (
          <Fragment key={message._id}>
            {newDay && <div className="day">{formatDateSeparator(message.createdAt)}</div>}
            <MessageItem message={message} first={first} {...actions} />
          </Fragment>
        );
      })}
    </div>
  );
}
