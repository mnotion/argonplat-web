(() => {
  let overlay = null;
  let labelNode = null;
  let startupHold = true;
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
    window.setTimeout(() => {
      startupHold = false;
      render();
    }, 220);
  }

  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", releaseStartupHold, {once: true});
  else
    releaseStartupHold();
})();
