// Ported from Monokumakuki/Antigravity-Star-Suite@90c27e9e (Antigravity-Dream-Skin/src/host/file-links.cjs) under MIT License.
// Runs in the Antigravity page. File contents stay in the companion preview window.
function installFileLinks(binding = "__agyToolsSend", owner = "") {
  if (window.__starSuiteFileLinks) {
    if (window.__starSuiteFileLinks.owner === owner) return;
    window.__starSuiteFileLinks();
  }
  const events = new AbortController();
  let menu;
  const close = () => { menu?.remove(); menu = null; };
  const options = { capture: true, signal: events.signal };
  const fileLink = event => {
    const el = event.target?.nodeType === 3 ? event.target.parentElement : event.target;
    const link = el?.closest?.("button[data-uri][data-quotable-inline], a[href^='file:///']");
    const uri = link?.getAttribute("data-uri") || link?.getAttribute("href");
    return uri?.startsWith("file:///") ? { link, uri } : null;
  };
  const send = (action, uri) => {
    const payload = owner ? { owner, type: "file-preview-action", action, uri } : { action, uri };
    window[binding]?.(JSON.stringify(payload));
  };
  const isHtml = uri => /\.html?(?:[?#]|$)/i.test(uri);
  document.addEventListener("click", event => {
    const file = fileLink(event);
    if (!event.isTrusted || event.button !== 0 || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || !file || !isHtml(file.uri)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    send("preview", file.uri);
  }, options);
  document.addEventListener("contextmenu", event => {
    const file = fileLink(event);
    if (!event.isTrusted || !file) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    close();
    menu = document.createElement("div");
    menu.setAttribute("data-agy-tools-ui", "1");
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", "文件操作");
    Object.assign(menu.style, {
      position: "fixed", zIndex: "2147483647", padding: "4px", borderRadius: "8px",
      border: "1px solid #82758c", background: "#24202b", color: "#faf4ff",
      boxShadow: "0 5px 18px #0005", font: "13px system-ui", minWidth: "144px"
    });
    function option(label, action) {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("role", "menuitem");
      button.textContent = label;
      Object.assign(button.style, { display: "block", padding: "7px 10px", width: "100%", textAlign: "left", color: "inherit", cursor: "pointer", background: "transparent", border: "none", borderRadius: "5px" });
      button.onclick = e => { if (e.isTrusted) { close(); action(); } };
      menu.append(button);
    }
    if (isHtml(file.uri)) {
      option("网页预览", () => send("preview", file.uri));
      option("查看源代码", () => file.link.click());
    }
    option("显示文件位置", () => send("reveal", file.uri));
    option("复制文件路径", () => navigator.clipboard.writeText(file.link.title || decodeURI(file.uri)).catch(() => {}));
    document.body.append(menu);
    const x = event.clientX || file.link.getBoundingClientRect().left;
    const y = event.clientY || file.link.getBoundingClientRect().bottom;
    menu.style.left = Math.max(0, Math.min(x, innerWidth - menu.offsetWidth - 4)) + "px";
    menu.style.top = Math.max(0, Math.min(y, innerHeight - menu.offsetHeight - 4)) + "px";
    menu.firstElementChild?.focus({ preventScroll: true });
  }, options);
  document.addEventListener("pointerdown", event => { if (menu && !menu.contains(event.target)) close(); }, options);
  document.addEventListener("keydown", event => { if (event.key === "Escape") close(); }, options);
  const destroy = () => { close(); events.abort(); delete window.__starSuiteFileLinks; };
  destroy.owner = owner;
  destroy.destroy = destroy;
  window.__starSuiteFileLinks = destroy;
}

function buildHostFileLinksBootstrapScript({ owner = "", binding = "__agyToolsSend", enabled = true } = {}) {
  const own = JSON.stringify(String(owner || ""));
  if (!enabled) {
    return `(window.__starSuiteFileLinks?.owner===${own}?window.__starSuiteFileLinks():null)`;
  }
  return `(${installFileLinks.toString()})(${JSON.stringify(String(binding || "__agyToolsSend"))},${own})`;
}

module.exports = { installFileLinks, buildHostFileLinksBootstrapScript };
