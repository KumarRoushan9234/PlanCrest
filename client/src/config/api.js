/**
 * The API is at the same address as the web app. Set VITE_API_URL when building
 * only if they are hosted separately.
 */
export const API_BASE_URL = (import.meta.env.VITE_API_URL || "/api").replace(/\/$/, "");
