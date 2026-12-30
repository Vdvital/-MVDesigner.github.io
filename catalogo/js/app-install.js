/* MV Catálogo — aplicativo para computador (PWA).
   Registra o service worker e cuida do botão "Instalar no computador". */
(function () {
  const standalone = () => matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: window-controls-overlay)").matches || navigator.standalone === true;
  let prompt = null;
  const els = () => document.querySelectorAll("[data-install]");
  const sync = () => {
    const app = standalone();
    document.documentElement.classList.toggle("is-app", app);
    els().forEach((el) => {
      el.hidden = app;
      el.classList.toggle("can-install", !!prompt);
    });
    document.querySelectorAll("[data-install-ready]").forEach((el) => (el.hidden = !prompt || app));
    document.querySelectorAll("[data-install-done]").forEach((el) => (el.hidden = !app));
  };
  const install = async () => {
    if (!prompt) return false;
    prompt.prompt();
    const r = await prompt.userChoice.catch(() => ({}));
    prompt = null; sync();
    return r && r.outcome === "accepted";
  };
  window.MVApp = { install, standalone, canInstall: () => !!prompt };
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); prompt = e; sync(); });
  addEventListener("appinstalled", () => { prompt = null; sync(); });
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-install]");
    if (!b || !prompt) return;          // sem o aviso do navegador, segue o link (página de instruções)
    e.preventDefault();
    await install();
  });
  if ("serviceWorker" in navigator && window.isSecureContext) navigator.serviceWorker.register("sw.js").catch(() => {});
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", sync); else sync();
})();
