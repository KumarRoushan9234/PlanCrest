import nodemailer from "nodemailer";

const TIMEOUT_MS = 15_000;

// Shortcuts for EMAIL_SERVICE. Anything else is reached with SMTP_HOST.
const KNOWN_HOSTS = {
  gmail: { host: "smtp.gmail.com", port: 465 },
  outlook: { host: "smtp-mail.outlook.com", port: 587 },
  yahoo: { host: "smtp.mail.yahoo.com", port: 465 },
  zoho: { host: "smtp.zoho.com", port: 587 },
};

/** Email settings from SMTP_* (any provider), or the older EMAIL_SERVICE / EMAIL_USER / EMAIL_PASS. */
const settings = () => {
  const env = process.env;
  if (env.SMTP_HOST) {
    return { host: env.SMTP_HOST, port: Number(env.SMTP_PORT) || 587, user: env.SMTP_USER, pass: env.SMTP_PASS, from: env.EMAIL_FROM || env.SMTP_USER };
  }
  if (env.EMAIL_USER && env.EMAIL_PASS) {
    const known = KNOWN_HOSTS[(env.EMAIL_SERVICE || "gmail").toLowerCase()] || KNOWN_HOSTS.gmail;
    return { ...known, user: env.EMAIL_USER, pass: env.EMAIL_PASS, from: env.EMAIL_FROM || env.EMAIL_USER };
  }
  return null;
};

export const isEmailConfigured = () => Boolean(settings()?.from);

let transport = null;
let transportKey = "";

/** One connection pool, rebuilt when an admin changes the settings. */
const getTransport = (s) => {
  const key = JSON.stringify(s);
  if (transport && key === transportKey) return transport;
  transport?.close();
  transportKey = key;
  transport = nodemailer.createTransport({
    host: s.host,
    port: s.port,
    secure: s.port === 465,
    auth: s.user ? { user: s.user, pass: s.pass } : undefined,
    pool: true,
    maxConnections: 3,
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS * 2,
  });
  return transport;
};

/** Sends one message. Never throws: email is a courtesy, so callers carry on without it. */
export async function sendSimpleEmail({ to, subject, html, text, attachments = [] }) {
  const s = settings();
  if (!s?.from) return { success: false, error: "Email isn't set up" };
  try {
    const info = await getTransport(s).sendMail({
      from: { name: process.env.EMAIL_SENDER_NAME || "PlanCrest", address: s.from },
      to,
      subject,
      html,
      text,
      attachments,
    });
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error("Email could not be sent:", error.message);
    return { success: false, error: error.message };
  }
}

/** Throws with the mail server's own reason when the settings don't work. */
export const verifyEmailSettings = async () => {
  const s = settings();
  if (!s?.from) throw new Error("Fill in the server and the address to send from");
  await getTransport(s).verify();
};

export const escapeHtml = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** The plain PlanCrest email: a heading, a few lines, and one code or button. Text is escaped here. */
export const messageEmail = ({ heading, lines = [], code, button }) => `
<div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 32px 24px; color: #16171a;">
  <h1 style="font-size: 20px; margin: 0 0 16px;">${escapeHtml(heading)}</h1>
  ${lines.map((line) => `<p style="font-size: 16px; line-height: 1.5; margin: 0 0 16px; color: #55585f;">${escapeHtml(line)}</p>`).join("")}
  ${code ? `<p style="font-size: 32px; font-weight: bold; letter-spacing: 6px; margin: 24px 0;">${escapeHtml(code)}</p>` : ""}
  ${button ? `<p style="margin: 24px 0;"><a href="${escapeHtml(button.url)}" style="display: inline-block; background: #2563eb; color: #ffffff; padding: 12px 20px; border-radius: 6px; text-decoration: none; font-weight: bold;">${escapeHtml(button.label)}</a></p><p style="font-size: 12px; color: #6b6e78; word-break: break-all;">${escapeHtml(button.url)}</p>` : ""}
</div>`;
