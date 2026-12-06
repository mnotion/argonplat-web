(() => {
  const overlay = document.getElementById("argon-sync-screen");
  const labelNode = document.getElementById("argon-sync-label");
  if (!overlay || !labelNode) return;

  let startupHold = true;
  let nextToken = 0;
  const activeLoads = new Map();
  const defaultLabel = overlay.dataset.defaultLabel || "Loading";

  function render() {
    const currentLabels = [...activeLoads.values()];
    const visible = startupHold || currentLabels.length > 0;
    overlay.hidden = !visible;
    overlay.setAttribute("aria-busy", visible ? "true" : "false");
    labelNode.textContent = currentLabels.length
      ? "Loading " + currentLabels[currentLabels.length - 1]
      : defaultLabel;
  }

  function begin(label = "page") {
    const token = ++nextToken;
    activeLoads.set(token, String(label || "page").replace(/^Loading\\s+/i, ""));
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
    activeLoads.set(token, String(label || "page").replace(/^Loading\\s+/i, ""));
    render();
  }

  window.CoolanasLoading = Object.freeze({begin, end, update});
  render();

  const releaseStartupHold = () => {
    window.setTimeout(() => {
      startupHold = false;
      render();
    }, 220);
  };
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", releaseStartupHold, {once: true});
  else
    releaseStartupHold();
})();
