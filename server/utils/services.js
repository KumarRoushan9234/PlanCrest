import { sendSimpleEmail, isEmailConfigured, verifyEmailSettings } from "./mailService.js";
import { createCompletion, isAiEnabled } from "./ai/client.js";
import { checkStorage, storageName } from "./storage.js";

const secret = (key, label, placeholder) => ({ key, label, placeholder, secret: true });
const text = (key, label, placeholder) => ({ key, label, placeholder });

/**
 * Outside services an admin can connect from the Admin page. All are optional.
 * Each field is stored under the environment variable of the same name.
 */
export const SERVICES = [
  {
    key: "email",
    label: "Email",
    fields: [
      text("SMTP_HOST", "SMTP server", "smtp.example.com"),
      text("SMTP_PORT", "Port", "587"),
      text("SMTP_USER", "Username"),
      secret("SMTP_PASS", "Password"),
      text("EMAIL_FROM", "Send from", "plancrest@example.com"),
    ],
    isOn: isEmailConfigured,
    test: async (user) => {
      await verifyEmailSettings();
      const sent = await sendSimpleEmail({ to: user.email, subject: "PlanCrest can send email", text: "This is the test message you asked for." });
      if (!sent.success) throw new Error(sent.error);
      return `Sent a test message to ${user.email}`;
    },
  },
  {
    key: "ai",
    label: "AI",
    fields: [
      secret("OPENROUTER_API_KEY", "OpenRouter key"),
      text("OPENROUTER_MODELS", "OpenRouter models", "openai/gpt-oss-120b"),
      text("AI_BASE_URL", "Other server", "http://localhost:11434/v1"),
      secret("AI_API_KEY", "Other server key"),
      text("AI_MODELS", "Other server models", "llama3.1"),
    ],
    isOn: isAiEnabled,
    test: async () => {
      const { model } = await createCompletion({ messages: [{ role: "user", content: "Reply with the word ready." }], maxTokens: 200 });
      return `${model} answered`;
    },
  },
  {
    key: "files",
    label: "File storage",
    fields: [text("CLOUDINARY_CLOUD_NAME", "Cloudinary cloud name"), text("CLOUDINARY_API_KEY", "Cloudinary key"), secret("CLOUDINARY_API_SECRET", "Cloudinary secret")],
    isOn: () => true,
    note: storageName,
    test: checkStorage,
  },
  {
    key: "google",
    label: "Sign in with Google",
    fields: [
      text("FIREBASE_PROJECT_ID", "Firebase project ID"),
      text("FIREBASE_API_KEY", "Firebase web API key"),
      text("FIREBASE_AUTH_DOMAIN", "Firebase auth domain", "your-project.firebaseapp.com"),
      text("FIREBASE_APP_ID", "Firebase app ID"),
    ],
    isOn: () => Boolean(process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_API_KEY && process.env.FIREBASE_AUTH_DOMAIN),
  },
  {
    key: "googleApps",
    label: "Google Calendar, Drive, Meet and Gmail",
    fields: [text("GOOGLE_CLIENT_ID", "Client ID"), secret("GOOGLE_CLIENT_SECRET", "Client secret")],
    redirect: "google",
    isOn: () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
  },
  {
    key: "github",
    label: "GitHub",
    fields: [text("GITHUB_CLIENT_ID", "Client ID"), secret("GITHUB_CLIENT_SECRET", "Client secret")],
    redirect: "github",
    isOn: () => Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET),
  },
  {
    key: "slack",
    label: "Slack app",
    fields: [text("SLACK_CLIENT_ID", "Client ID"), secret("SLACK_CLIENT_SECRET", "Client secret")],
    redirect: "slack",
    isOn: () => Boolean(process.env.SLACK_CLIENT_ID && process.env.SLACK_CLIENT_SECRET),
  },
];

export const SERVICE_KEYS = SERVICES.flatMap((s) => s.fields.map((f) => f.key));
