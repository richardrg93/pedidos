/**
 * Módulo de instalación PWA (banner, prompt nativo y manifest dinámico)
 * Arte-Sano — Pedidos y Comandas
 * Se carga antes de /app.js y se incluye en el caché offline de /sw.js.
 */
window.AS_PWA = (() => {
  "use strict";

  const PWA_DISMISS_KEY = "synaux_pwa_dismiss_v1";

  const initPWA = ({ isStaffRoute, toast }) => {
    if (isStaffRoute) {
      document.querySelector('link[rel="manifest"]')?.setAttribute("href", "/manifest-admin.json?v=78");
      document.querySelector('link[rel="icon"]')?.setAttribute("href", "/icon-admin.svg?v=78");
      document.querySelector('link[rel="apple-touch-icon"]')?.setAttribute("href", "/icon-admin.svg?v=78");
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", "#2496A7");
      document.querySelectorAll(".brand-logo, .topbar-brand-logo, .pwa-ib-icon").forEach((img) => {
        img.src = "/icon-admin.svg?v=78";
      });
      const ibTitle = document.querySelector(".pwa-ib-text strong");
      if (ibTitle) ibTitle.textContent = "Instalá Arte-Sano Local";
    }
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});

    let deferredInstallPrompt = null;
    const isStandalone = () =>
      window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
    const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent || "") && !window.MSStream;
    const wasDismissedRecently = () => {
      try {
        const ts = Number(localStorage.getItem(PWA_DISMISS_KEY) || "0");
        return ts > 0 && Date.now() - ts < 3 * 24 * 60 * 60 * 1000;
      } catch (_) {
        return false;
      }
    };
    const showInstallBanner = (iosMode = false) => {
      if (isStandalone()) return;
      const banner = document.getElementById("pwa-install-banner");
      const sub = document.getElementById("pwa-ib-sub");
      const btn = document.getElementById("btn-pwa-install");
      const sideBtn = document.getElementById("btn-install-side");
      if (sideBtn) sideBtn.hidden = false;
      if (wasDismissedRecently() || !banner) return;
      if (iosMode) {
        if (sub) sub.textContent = "Tocá Compartir (↑) y elegí «Agregar a inicio»";
        if (btn) btn.hidden = true;
      } else {
        if (sub) sub.textContent = "Accedé más rápido como app desde tu celular";
        if (btn) btn.hidden = false;
      }
      banner.hidden = false;
    };
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      showInstallBanner(false);
    });
    window.addEventListener("appinstalled", () => {
      deferredInstallPrompt = null;
      const banner = document.getElementById("pwa-install-banner");
      const sideBtn = document.getElementById("btn-install-side");
      if (banner) banner.hidden = true;
      if (sideBtn) sideBtn.hidden = true;
      toast("¡App instalada! ✓");
    });
    const triggerInstallPrompt = async () => {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        const { outcome } = await deferredInstallPrompt.userChoice.catch(() => ({ outcome: "dismissed" }));
        if (outcome === "accepted") {
          document.getElementById("pwa-install-banner").hidden = true;
          document.getElementById("btn-install-side").hidden = true;
        }
        deferredInstallPrompt = null;
      } else if (isIOS()) {
        toast("Tocá Compartir (↑) → Agregar a inicio");
      } else {
        toast("Usá el menú del navegador → Instalar aplicación");
      }
    };
    document.getElementById("btn-pwa-install")?.addEventListener("click", triggerInstallPrompt);
    document.getElementById("btn-install-side")?.addEventListener("click", triggerInstallPrompt);
    document.getElementById("btn-pwa-dismiss")?.addEventListener("click", () => {
      try {
        localStorage.setItem(PWA_DISMISS_KEY, String(Date.now()));
      } catch (_) {}
      document.getElementById("pwa-install-banner").hidden = true;
    });
    if (isIOS() && !isStandalone()) showInstallBanner(true);
  };

  return { initPWA };
})();
