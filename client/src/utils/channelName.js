/** What to call a channel: the person for a direct message, the project for its main channel. */
export const channelName = (channel, currentUserId) => {
  if (channel.category === "direct") {
    const other = channel.participants?.find((p) => String(p._id) !== String(currentUserId));
    return other?.name || channel.name;
  }
  if (channel.project?.name && channel.prefix === "general") return channel.project.name;
  return channel.name.replace(/^#/, "");
};
