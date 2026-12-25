/** Steps shown to an admin while a service has no keys yet. Keys match server/utils/services.js. */
export const SETUP_GUIDES = {
  googleApps: {
    steps: [
      "In Google Cloud Console, open APIs & Services and create a project.",
      "Enable the Google Calendar, Google Drive and Gmail APIs.",
      "Set up the OAuth consent screen, then create an OAuth client ID of type Web application.",
      "Add the redirect address below to its authorised redirect URIs.",
      "Paste the client ID and secret here.",
    ],
  },
  github: {
    steps: [
      "On GitHub, open Settings, Developer settings, OAuth Apps, New OAuth App.",
      "Use the redirect address below as the callback URL.",
      "Create a client secret, then paste both values here.",
    ],
  },
  slack: {
    steps: [
      "Create an app at api.slack.com/apps.",
      "Add the bot scopes chat:write, chat:write.public, channels:read and groups:read.",
      "Add the redirect address below under OAuth & Permissions.",
      "Paste the client ID and secret here.",
    ],
  },
};

/** Which service each integration needs before anyone can connect it. */
export const SERVICE_FOR = { google_calendar: "googleApps", google_drive: "googleApps", google_meet: "googleApps", gmail: "googleApps", github: "github", slack: "slack" };
