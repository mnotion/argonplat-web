(() => {
  let overlay = null;
  let labelNode = null;
  let startupHold = true;
  let startupFallbackTimer = null;
  let nextToken = 0;
  const activeLoads = new Map();
  const activeLoadTimers = new Map();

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
    // A stalled module import or auth request must not trap navigation forever.
    const timer = window.setTimeout(() => {
      activeLoads.delete(token);
      activeLoadTimers.delete(token);
      render();
      if (activeLoads.size === 0) revealPageElements();
    }, 12000);
    activeLoadTimers.set(token, timer);
    render();
    return token;
  }

  function revealPageElements() {
    const path = location.pathname.endsWith("/") ? location.pathname.slice(0, -1) : location.pathname;
    const selectors = path === "/dashboard"
      ? [
          ".contribution-card",
          ".study-stopwatch",
          ".study-subjects",
          ".study-subjects > *",
          ".task-list-card",
          ".task-list-card > *",
          ".task-list-card .task-items > *"
        ]
      : path === "/analytics"
      ? [
          ".layout > .sidebar > *",
          ".layout > .content > .section.active > *",
          ".section.active .time-card > *",
          ".section.active .study-insights-row > *",
          ".section.active .monthly-overview-panel > *",
          ".section.active .period-summary > *",
          ".section.active .period-panel",
          ".section.active .bucket-summary > *",
          ".section.active .tree-container > *",
          ".section.active .bucket-list > *"
        ]
      : path === "/exhibitions"
      ? [
          ".exhibitions-header",
          ".exhibitions-header > *",
          ".files-toolbar:not([hidden]) > *",
          ".files-list",
          ".files-list > .file-card",
          ".shared-buckets:not([hidden]) > *",
          ".shared-buckets-grid > *"
        ]
      : [];
    if (!selectors.length) return;

    const targets = [...new Set(selectors.flatMap(selector =>
      [...document.querySelectorAll(selector)]))]
      .filter(element => !element.hidden &&
        element.getAttribute("aria-hidden") !== "true" &&
        element.getClientRects().length > 0 &&
        getComputedStyle(element).visibility !== "hidden" &&
        Number(getComputedStyle(element).opacity) > 0);
    if (!targets.length || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    // Animate after the loading overlay has been removed. Keep each element's
    // animation independent so cards and controls enter one after another.
    requestAnimationFrame(() => {
      targets.forEach((element, index) => {
        if (element.dataset.coolanasRevealRunning === "1") return;
        element.dataset.coolanasRevealRunning = "1";
        const animation = element.animate(
          [
            { opacity: 0, filter: "blur(4px)" },
            { opacity: 1, filter: "blur(0px)" }
          ],
          {
            duration: 520,
            delay: Math.min(index * 85, 1400),
            easing: "cubic-bezier(.2,.72,.25,1)",
            fill: "both"
          }
        );
        animation.onfinish = () => {
          delete element.dataset.coolanasRevealRunning;
          animation.cancel();
        };
      });
    });
  }

  function end(token) {
    if (token == null) return;
    activeLoads.delete(token);
    const timer = activeLoadTimers.get(token);
    if (timer !== undefined) window.clearTimeout(timer);
    activeLoadTimers.delete(token);
    render();
    if (activeLoads.size === 0) revealPageElements();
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
    }, 9000);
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
