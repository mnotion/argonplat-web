(() => {
  let overlay = null;
  let labelNode = null;
  let startupHold = true;
  let startupFallbackTimer = null;
  let nextToken = 0;
  const activeLoads = new Map();

  function getElements() {
    if (!overlay) overlay = document.getElementById("argon-sync-screen");
    if (!labelNode) labelNode = document.getElementById("argon-sync-label");
    return Boolean(overlay && labelNode);
  }

  function render() {
    if (!getElements()) return;
    const currentLabels = [...activeLoads.values()];
    const visible = startupHold || currentLabels.length > 0;
    overlay.hidden = !visible;
    overlay.setAttribute("aria-busy", visible ? "true" : "false");
    labelNode.textContent = currentLabels.length
      ? "Loading " + currentLabels[currentLabels.length - 1]
      : overlay.dataset.defaultLabel || "Loading";
  }

  function begin(label = "page") {
    startupHold = false;
    if (startupFallbackTimer !== null) {
      window.clearTimeout(startupFallbackTimer);
      startupFallbackTimer = null;
    }
    const token = ++nextToken;
    activeLoads.set(token, String(label || "page").replace(/^Loading\s+/i, ""));
    render();
    return token;
  }

  function end(token) {
    if (token == null) return;
    activeLoads.delete(token);
    render();
  }

  function update(token, label) {
    if (!activeLoads.has(token)) return;
    activeLoads.set(token, String(label || "page").replace(/^Loading\s+/i, ""));
    render();
  }

  window.CoolanasLoading = Object.freeze({begin, end, update});

  function releaseStartupHold() {
    render();
    // Keep the transition screen up until the destination page explicitly
    // starts its initial sync. This prevents a blank/cache-first flash while
    // module scripts and their authentication checks are still starting.
    startupFallbackTimer = window.setTimeout(() => {
      startupHold = false;
      startupFallbackTimer = null;
      render();
    }, 20000);
  }

  document.addEventListener("click", event => {
    const link = event.target.closest?.("a[href]");
    if (!link || event.defaultPrevented || link.target === "_blank" ||
        event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    let destination;
    try { destination = new URL(link.href, location.href); } catch { return; }
    if (destination.origin !== location.origin ||
        !/^\/(dashboard|analytics|exhibitions)\/?$/.test(destination.pathname) ||
        destination.pathname.replace(/\/$/, "") === location.pathname.replace(/\/$/, ""))
      return;
    begin(destination.pathname.includes("analytics") ? "analytics" :
          destination.pathname.includes("exhibitions") ? "buckets" : "dashboard");
  }, true);

  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", releaseStartupHold, {once: true});
  else
    releaseStartupHold();
})();
