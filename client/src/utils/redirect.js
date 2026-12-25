const KEY = "pc:next";

/** Remember where to send someone once they've signed in, such as an invite or a link from an email. */
export const rememberNext = (path) => sessionStorage.setItem(KEY, path);
export const forgetNext = () => sessionStorage.removeItem(KEY);

/** The remembered path (same-site only), or the dashboard. */
export const nextPath = () => {
  const next = sessionStorage.getItem(KEY);
  return next?.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
};
