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

  function revealPageElements() {
    const path = location.pathname.replace(/\\/$/, "");
    const selectors = path === "/dashboard"
      ? [
          'main[aria-label="Dashboard"] > .contribution-card',
          'main[aria-label="Dashboard"] > .study-stopwatch',
          'main[aria-label="Dashboard"] > .subject-selection-hint',
          'main[aria-label="Dashboard"] > .study-subjects',
          'main[aria-label="Dashboard"] > .task-list-card',
          '#study-subjects > button, #study-subjects > input',
          '.task-list-card > .task-list-head, .task-list-card > .task-add-row, .task-list-card > .task-items'
        ]
      : path === "/analytics"
      ? [
          '.layout > .sidebar > *',
          '.layout > .content > .section.active',
          '.layout > .content > .section.active > *',
          '.section.active .time-card > *',
          '.section.active .study-insights-row > *',
          '.section.active .monthly-overview-panel > *',
          '.section.active .period-summary > *',
          '.section.active .period-panel',
          '.section.active .bucket-summary > *',
          '.section.active > .tree-container, .section.active > .bucket-list',
          '.section.active .tree-container > *',
          '.section.active .bucket-list > *'
        ]
      : path === "/exhibitions"
      ? [
          'main[aria-label="Bucket"] > .exhibitions-header',
          'main[aria-label="Bucket"] > .files-toolbar:not([hidden])',
          'main[aria-label="Bucket"] > .files-list > *',
          'main[aria-label="Bucket"] > .shared-buckets:not([hidden])',
          '.shared-buckets-grid > *'
        ]
      : [];
    if (!selectors.length) return;
    const targets = [...new Set(selectors.flatMap(selector =>
      [...document.querySelectorAll(selector)]))]
      .filter(element => !element.hidden &&
        element.getAttribute("aria-hidden") !== "true" &&
        element.getClientRects().length > 0);
    if (!targets.length) return;

    targets.forEach((element, index) => {
      element.classList.add("coolanas-reveal-pending");
      element.style.setProperty("--coolanas-reveal-delay", Math.min(index * 65, 900) + "ms");
    });
    // Establish the hidden starting state before starting the staggered
    // animation, so no element flashes in fully rendered.
    void targets[0].offsetHeight;
    requestAnimationFrame(() => {
      targets.forEach(element => element.classList.add("coolanas-reveal-in"));
    });
    window.setTimeout(() => {
      targets.forEach(element => {
        element.classList.remove("coolanas-reveal-pending", "coolanas-reveal-in");
        element.style.removeProperty("--coolanas-reveal-delay");
      });
    }, 1550);
  }

  function end(token) {
    if (token == null) return;
    activeLoads.delete(token);
    if (activeLoads.size === 0) revealPageElements();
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
