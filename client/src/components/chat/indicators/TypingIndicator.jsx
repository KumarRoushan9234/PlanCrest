const phrase = ([first, second, ...rest]) => (rest.length ? `${first}, ${second} and ${rest.length} more are typing…` : second ? `${first} and ${second} are typing…` : `${first} is typing…`);

/** Always takes its line, so the conversation doesn't jump when someone starts typing. */
export default function TypingIndicator({ users = [] }) {
  return <p className="pc-typing" role="status">{users.length > 0 && phrase(users)}</p>;
}
