// Apply the saved theme before first paint. A separate file because the CSP blocks inline scripts.
(function () {
  var saved = "system";
  try {
    saved = localStorage.getItem("pc:theme") || "system";
  } catch {
    // storage is blocked: follow the system
  }
  document.documentElement.dataset.theme = saved === "system" ? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark") : saved;
})();
