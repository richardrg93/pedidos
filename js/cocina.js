/**
 * Módulo de Cocina (Comandas por tanda)
 * Arte-Sano — Pedidos y Comandas
 * Se carga antes de /app.js y se incluye en el caché offline de /sw.js.
 */
window.AS_COCINA = (() => {
  "use strict";

  const renderComandas = ({
    getKitchenTandas,
    fmtElapsed,
    fmtTime,
    ESTADO_LBL,
    ESTADO_PILL,
    TIPO_LBL,
    esc,
    getHoraBannerHtml,
    dirBannerHtml,
    buildTandaTimelineHtml,
    fullItemName,
    renderNotasHtml,
    comEstadoFilter,
    setComEstadoFilter,
  }) => {
    const container = document.getElementById("comandas-grid");
    if (!container) return;
    const allTandas = getKitchenTandas();
    const byEst = {
      pendiente: allTandas.filter((t) => t.estado === "pendiente"),
      en_cocina: allTandas.filter((t) => t.estado === "en_cocina"),
      listo: allTandas.filter((t) => t.estado === "listo" || t.estado === "entregado"),
    };
    const activos = [...byEst.pendiente, ...byEst.en_cocina];

    const setCnt = (id, n) => {
      const el = document.getElementById(id);
      if (el) el.textContent = n;
    };
    setCnt("cnt-activos", activos.length);
    setCnt("cnt-pendiente", byEst.pendiente.length);
    setCnt("cnt-en_cocina", byEst.en_cocina.length);
    setCnt("cnt-listo", byEst.listo.length);

    const alertEl = document.getElementById("kitchen-alert");
    if (alertEl) {
      alertEl.hidden = false;
      if (byEst.pendiente.length > 0) {
        alertEl.className = "kitchen-alert";
        alertEl.innerHTML = `<span>🔔 Tenés <strong>${byEst.pendiente.length}</strong> ${byEst.pendiente.length === 1 ? "pedido pendiente" : "pedidos pendientes"} en cocina</span>
          <button type="button" class="btn btn-sm btn-primary" data-jump-com="pendiente">Ver pendientes</button>`;
      } else if (byEst.en_cocina.length > 0) {
        alertEl.className = "kitchen-alert ok";
        alertEl.innerHTML = `<span>🔥 <strong>${byEst.en_cocina.length}</strong> en preparación · Sin pendientes nuevos</span>`;
      } else {
        alertEl.className = "kitchen-alert ok";
        alertEl.innerHTML = `<span>✓ Todo al día en cocina — sin pedidos pendientes</span>`;
      }
    }

    const renderCard = (t) => {
      const p = t.pedido;
      const nextBtn =
        t.estado === "pendiente"
          ? `<button type="button" class="btn btn-primary btn-sm" data-set-tanda-est="${esc(t.key)}" data-est="en_cocina">Empezar</button>`
          : t.estado === "en_cocina"
            ? `<button type="button" class="btn btn-ok btn-sm" data-set-tanda-est="${esc(t.key)}" data-est="listo">Listo ✓</button>`
            : "";
      const elapsedTxt = fmtElapsed(p.created_at) || ESTADO_LBL[t.estado] || t.estado;
      const minsElapsed = p.created_at ? Math.floor((Date.now() - new Date(p.created_at).getTime()) / 60000) : 0;
      const isLate = !t.isUrgente && (t.estado === "pendiente" || t.estado === "en_cocina") && minsElapsed >= 25;
      const lateStyle = isLate ? ` style="background:#DC2626 !important;color:#FFFFFF !important"` : "";
      const pillHtml = t.isUrgente
        ? `<span class="pill" style="background:#FFFFFF !important;color:#B91C1C !important">🚨 P1 · REHACER</span>`
        : `<span class="pill ${ESTADO_PILL[t.estado] || "neutral"}"${lateStyle}>${isLate ? `⏰ ${elapsedTxt}` : elapsedTxt}</span>`;
      return `<div class="comanda-card ${esc(t.estado)} ${t.isUrgente ? "urgente" : ""}">
        <div class="comanda-head">
          <div>
            <div class="comanda-num">${t.isUrgente ? "🚨 " : ""}#${p.numero}${t.tanda > 1 ? ` · Tanda ${t.tanda}` : ""} · ${esc(p.cliente || TIPO_LBL[p.tipo] || "Pedido")}</div>
            <div class="comanda-meta">${TIPO_LBL[p.tipo] || ""} · ${fmtTime(p.created_at)} hs${p.creado_por ? ` · Por ${esc(p.creado_por)}` : ""}${t.isUrgente ? " · URGENTE" : t.tanda > 1 ? " · Agregado" : ""}</div>
          </div>
          ${pillHtml}
        </div>
        ${getHoraBannerHtml(p, t.estado === "listo" || t.estado === "entregado")}
        ${dirBannerHtml(p)}
        ${buildTandaTimelineHtml(t.items)}
        <div class="comanda-items">
          ${t.items.map((it) => `<div class="comanda-item-line"><span><span class="qty">${it.cantidad}x</span>${esc(fullItemName(it))}${it.nota ? `<span class="item-subnota" style="color:#92400E">${esc(it.nota)}</span>` : ""}</span></div>`).join("")}
        </div>
        ${t.tanda === 1 ? renderNotasHtml(p.nota, "cocina") : ""}
        ${nextBtn ? `<div class="comanda-actions">${nextBtn}</div>` : ""}
      </div>`;
    };

    if (comEstadoFilter === "activos") {
      if (!activos.length) {
        container.innerHTML = `<div class="empty-state">No hay comandas activas en cocina ✓</div>`;
        return;
      }
      const sections = [
        ["pendiente", "Pendientes · sin leer", "warn", byEst.pendiente],
        ["en_cocina", "En preparación", "info", byEst.en_cocina],
      ].filter(([, , , arr]) => arr.length > 0);

      container.innerHTML = sections
        .map(([estKey, label, cls, arr]) => `<details class="com-group ${estKey}" open>
          <summary class="com-group-head">
            <span class="grp-head-left"><span>${label}</span><span class="pill ${cls}">${arr.length}</span></span>
          </summary>
          <div class="comandas-grid">${arr.map(renderCard).join("")}</div>
        </details>`)
        .join("");
      return;
    }

    let filter = comEstadoFilter;
    if (filter === "pendiente" && byEst.pendiente.length === 0 && byEst.en_cocina.length > 0) {
      filter = "en_cocina";
      setComEstadoFilter(filter);
      document.querySelectorAll("#com-estado-chips button").forEach((x) => x.classList.toggle("active", x.dataset.comFilter === filter));
    }
    const filtered = byEst[filter] || [];
    container.innerHTML = filtered.length
      ? `<div class="comandas-grid">${filtered.map(renderCard).join("")}</div>`
      : `<div class="empty-state">No hay comandas en esta pestaña.</div>`;
  };

  return { renderComandas };
})();
