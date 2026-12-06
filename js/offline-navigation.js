(() => {
  const links = [...document.querySelectorAll(
    '.site-navigation a[data-nav="bucket"], .site-navigation a[data-nav="analytics"]'
  )];
  function applyNetworkState() {
    const offline = !navigator.onLine;
    document.documentElement.classList.toggle("offline-mode", offline);
    for (const link of links) {
      link.hidden = offline;
      link.style.display = offline ? "none" : "";
      link.setAttribute("aria-hidden", String(offline));
      if (offline) link.setAttribute("tabindex", "-1");
      else link.removeAttribute("tabindex");
    }
  }
  applyNetworkState();
  window.addEventListener("online", applyNetworkState);
  window.addEventListener("offline", applyNetworkState);
})();
