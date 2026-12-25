import { useAuth } from "../../contexts/AuthContext";
import { useMessages } from "../../hooks/useMessages";
import chatService from "../../services/chatService";
import MessageInput from "../chat/input/MessageInput";
import MessageList from "../chat/messages/MessageList";
import { Drawer } from "../ui";

function Discussion({ task }) {
  const { user } = useAuth();
  const { messages, status, reload, send, actions } = useMessages({
    id: task._id,
    fetchMessages: async () => (await chatService.getTaskThread(task._id)).data.messages,
    post: (content) => chatService.sendThreadMessage(task._id, { content }),
    isHere: (event) => event.taskId === task._id,
  });
  return (
    <>
      <MessageList messages={messages} status={status} onRetry={reload} currentUserId={user._id} actions={actions} />
      <MessageInput onSend={send} placeholder="Message" files={false} />
    </>
  );
}

/** A task's own conversation, beside the task. */
export default function TaskChatSidebar({ isOpen, onClose, task }) {
  return <Drawer open={isOpen} onClose={onClose} title={task?.title}>{isOpen && <Discussion task={task} />}</Drawer>;
}
