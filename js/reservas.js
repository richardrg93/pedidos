/**
 * Módulo de reservas de mesas (Local)
 * Arte-Sano — Pedidos y Comandas
 * Se carga antes de /app.js y se incluye en el caché offline de /sw.js.
 */
window.AS_RESERVAS = (() => {
  "use strict";

  const renderReservas = ({ reservasList, state, todayIso, esc }) => {
    const today = todayIso();
    const todayActive = reservasList.filter((r) => r.fecha === today && r.estado !== "cancelada");
    const todayPers = todayActive.reduce((s, r) => s + Number(r.personas || 0), 0);
    const badge = document.getElementById("res-today-badge");
    if (badge) {
      badge.textContent = todayActive.length ? `${todayActive.length} res. · ${todayPers} pers.` : "0 pers.";
      badge.className = `pill ${todayActive.length ? "ok" : "neutral"}`;
    }
    const fEl = document.getElementById("res-fecha-filter");
    const selDate = fEl?.value || today;
    if (fEl && !fEl.value) fEl.value = today;
    const dayAll = reservasList
      .filter((r) => r.fecha === selDate)
      .slice()
      .sort((a, b) => String(a.hora || "").localeCompare(String(b.hora || "")));
    const dayAct = dayAll.filter((r) => r.estado !== "cancelada");
    const dayPers = dayAct.reduce((s, r) => s + Number(r.personas || 0), 0);
    const kpiEl = document.getElementById("res-kpi-bar");
    if (kpiEl) {
      kpiEl.innerHTML = `
        <div class="split-box" style="text-align:center;background:#F0FDFA;border:1px solid #99F6E4">
          <div class="split-box-lbl">Total personas</div>
          <div class="split-box-val" style="color:#0F766E;font-size:1.45rem">${dayPers}</div>
        </div>
        <div class="split-box" style="text-align:center;background:#F8FAFC;border:1px solid var(--border)">
          <div class="split-box-lbl">Reservas activas</div>
          <div class="split-box-val" style="font-size:1.45rem">${dayAct.length}</div>
        </div>`;
    }
    const listEl = document.getElementById("reservas-list");
    if (!listEl) return;
    if (!dayAll.length) {
      listEl.innerHTML = `<div class="empty-state" style="padding:14px 0">No hay reservas cargadas para este día.</div>`;
      return;
    }
    listEl.innerHTML = dayAll.map((r) => {
      const isCanc = r.estado === "cancelada";
      const isSent = r.estado === "sentada";
      const pillCls = isCanc ? "danger" : isSent ? "ok" : "warn";
      const pillTxt = isCanc ? "Cancelada" : isSent ? "Sentada" : "Confirmada";
      const waDigits = String(r.telefono || "").replace(/\D/g, "");
      const linkedPed = r.pedido_id ? state.pedidos.find((p) => p.id === r.pedido_id && p.estado !== "cancelado") : null;
      const linkedHasItems = Boolean(linkedPed && (Number(linkedPed.total || 0) > 0 || state.items.some((i) => i.pedido_id === linkedPed.id)));
      const disAttr = linkedHasItems ? `disabled title="Ya tiene pedidos cargados"` : "";
      const disStyle = linkedHasItems ? ";opacity:0.42;cursor:not-allowed" : "";
      return `<div style="border:1px solid var(--border);border-radius:12px;padding:11px 12px;background:${isCanc ? "#F8FAFC" : "#FFFFFF"};opacity:${isCanc ? "0.65" : "1"}">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
          <div style="min-width:0">
            <div style="font-weight:800;font-size:0.96rem;color:#111827${isCanc ? ";text-decoration:line-through" : ""}">${esc(r.hora)} hs · ${esc(r.nombre)}</div>
            <div style="font-size:0.82rem;color:var(--muted);margin-top:2px"><strong>${Number(r.personas)} pers.</strong>${r.mesa ? ` · ${esc(r.mesa)}` : ""}${r.telefono ? ` · ${esc(r.telefono)}` : ""}</div>
            ${linkedPed ? `<div style="font-size:0.76rem;font-weight:700;color:${linkedHasItems ? "#0F766E" : "#64748B"};margin-top:3px">🧾 Cuenta #${linkedPed.numero} · ${linkedHasItems ? "con pedido" : "sin ítems aún"}</div>` : ""}
            ${r.nota ? `<div style="font-size:0.79rem;color:#475569;margin-top:3px">📝 ${esc(r.nota)}</div>` : ""}
          </div>
          <span class="pill ${pillCls}">${pillTxt}</span>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:9px">
          ${!isCanc && !isSent ? `<button type="button" class="btn btn-ok btn-sm" data-res-est="${esc(r.id)}" data-est="sentada" style="padding:4px 9px;font-size:0.76rem">✓ Llegaron</button>` : ""}
          ${isSent ? `<button type="button" class="btn btn-ghost btn-sm" data-res-est="${esc(r.id)}" data-est="confirmada" ${disAttr} style="padding:4px 9px;font-size:0.76rem${disStyle}">↩ Deshacer</button>` : ""}
          ${waDigits ? `<a href="https://wa.me/${waDigits}" target="_blank" rel="noopener" class="btn btn-ghost btn-sm" style="padding:4px 9px;font-size:0.76rem;text-decoration:none">WhatsApp</a>` : ""}
          ${!isCanc ? `<button type="button" class="btn btn-ghost btn-sm" data-res-est="${esc(r.id)}" data-est="cancelada" ${disAttr} style="padding:4px 9px;font-size:0.76rem;color:#B45309${disStyle}">Cancelar</button>` : ""}
          <button type="button" class="btn btn-ghost btn-sm" data-res-del="${esc(r.id)}" style="padding:4px 9px;font-size:0.76rem;color:#DC2626;margin-left:auto">Eliminar</button>
        </div>
      </div>`;
    }).join("");
  };

  return { renderReservas };
})();
