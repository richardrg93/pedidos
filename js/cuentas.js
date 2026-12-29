/**
 * Módulo de Cuentas (Cobro, deudas, entregas y reservas vinculadas)
 * Arte-Sano — Pedidos y Comandas
 * Se carga antes de /app.js y se incluye en el caché offline de /sw.js.
 */
window.AS_CUENTAS = (() => {
  "use strict";

  const renderCuentas = ({
    state,
    isPedidoInCurrentTurno,
    ctaEstadoFilter,
    esc,
    fmtARS,
    fmtTime,
    TIPO_LBL,
    getPedidoProgressEst,
    rehacerModeCuentas,
    getAssignedStaffRole,
    expandedCuentas,
    getHoraBannerHtml,
    dirBannerHtml,
    buildAccountBodyHtml,
    renderNotasHtml,
    pmLabel,
  }) => {
    const grid = document.getElementById("cuentas-grid");
    if (!grid) return;
    const sortNewestFirst = (arr) =>
      arr
        .slice()
        .sort(
          (a, b) =>
            String(b.created_at || "").localeCompare(String(a.created_at || "")) ||
            Number(b.numero || 0) - Number(a.numero || 0)
        );
    const allValid = sortNewestFirst(state.pedidos.filter((p) => p.estado !== "cancelado"));
    const abiertas = allValid.filter((p) => !p.pagado);
    const cobradas = allValid.filter((p) => p.pagado && isPedidoInCurrentTurno(p));
    const valid = allValid.filter((p) => !p.pagado || isPedidoInCurrentTurno(p));

    const getPaidWaitingInfo = (p, items) => {
      if (!p.pagado) return null;
      const pendCnt = items.filter((i) => (i.estado_cocina || "pendiente") === "pendiente").length;
      const prepCnt = items.filter((i) => i.estado_cocina === "en_cocina").length;
      const entregaPend = p.estado !== "entregado";
      if (!pendCnt && !prepCnt && !entregaPend) return null;
      let msg;
      let pill;
      if (pendCnt && prepCnt) {
        msg = "Ojo: ya está cobrado, pero quedan productos en espera y en preparación.";
        pill = "Cobrada · En espera";
      } else if (pendCnt) {
        msg = "Ojo: ya está cobrado, pero hay productos en espera (sin preparar).";
        pill = "Cobrada · En espera";
      } else if (prepCnt) {
        msg = "Ojo: ya está cobrado, pero todavía está en preparación.";
        pill = "Cobrada · Preparando";
      } else if (p.tipo === "retiro") {
        msg = "Ojo: ya está cobrado y listo, falta que lo retiren.";
        pill = "Cobrada · Falta retirar";
      } else if (p.tipo === "envio") {
        msg = "Ojo: ya está cobrado, pero falta entregar el envío.";
        pill = "Cobrada · Falta entregar";
      } else {
        msg = "Ojo: ya está cobrado y listo, falta entregar en mesa.";
        pill = "Cobrada · Falta entregar";
      }
      return { msg, pill };
    };

    const alertEl = document.getElementById("cta-paid-waiting-alert");
    if (alertEl) {
      const waitAll = valid.filter((p) => {
        const pItems = state.items.filter((i) => i.pedido_id === p.id);
        const hasPend = pItems.some((i) => (i.estado_cocina || "pendiente") === "pendiente" || i.estado_cocina === "en_cocina");
        return hasPend || p.estado !== "entregado";
      });
      const waitBebidas = valid.filter((p) => {
        const pItems = state.items.filter((i) => i.pedido_id === p.id);
        return pItems.some((i) => (i.destino || "cocina") === "barra" && ((i.estado_cocina || "pendiente") === "pendiente" || i.estado_cocina === "en_cocina"));
      });
      const waitList = cobradas.filter((p) => getPaidWaitingInfo(p, state.items.filter((i) => i.pedido_id === p.id)));
      const lines = [];
      if (waitAll.length) {
        const bebTxt = waitBebidas.length ? ` · ${waitBebidas.length} con bebidas pendientes` : "";
        lines.push(`🕒 ${waitAll.length === 1 ? "1 pedido en espera" : `${waitAll.length} pedidos en espera`}${bebTxt}`);
      }
      if (waitList.length) {
        const nums = waitList.map((p) => `#${p.numero}`).join(", ");
        lines.push(`⚠️ ${waitList.length === 1 ? "1 ya cobrado sigue" : `${waitList.length} ya cobrados siguen`} en espera (${nums}).`);
      }
      if (lines.length) {
        alertEl.style.display = "block";
        alertEl.innerHTML = lines.map((l) => `<div>${esc(l)}</div>`).join("");
      } else {
        alertEl.style.display = "none";
      }
    }

    const setCnt = (id, n) => {
      const el = document.getElementById(id);
      if (el) el.textContent = n;
    };
    setCnt("cta-cnt-abiertas", abiertas.length);
    setCnt("cta-cnt-cobradas", cobradas.length);
    setCnt("cta-cnt-todas", valid.length);

    const sumEl = document.getElementById("cta-summary-bar");
    if (sumEl) {
      const pendTotal = abiertas.reduce((s, p) => s + Number(p.total || 0), 0);
      const cobTotal = cobradas.reduce((s, p) => s + Number(p.total || 0), 0);
      sumEl.innerHTML = `
        <div class="cta-sum-card warn">
          <span class="cta-sum-lbl">Falta cobrar</span>
          <strong class="cta-sum-val money">${fmtARS(pendTotal)}</strong>
          <span class="cta-sum-sub">${abiertas.length} ${abiertas.length === 1 ? "cuenta pendiente" : "cuentas pendientes"}</span>
        </div>
        <div class="cta-sum-card ok">
          <span class="cta-sum-lbl">Cobradas</span>
          <strong class="cta-sum-val money">${fmtARS(cobTotal)}</strong>
          <span class="cta-sum-sub">${cobradas.length} ${cobradas.length === 1 ? "cuenta cobrada" : "cuentas cobradas"}</span>
        </div>
      `;
    }

    const isPedidoFinished = (p) => {
      if (!p.pagado) return false;
      const pItems = state.items.filter((i) => i.pedido_id === p.id);
      const hasPending = pItems.some((i) => (i.estado_cocina || "pendiente") === "pendiente" || i.estado_cocina === "en_cocina");
      if (hasPending) return false;
      if (p.estado !== "entregado") return false;
      return true;
    };
    const rawList = ctaEstadoFilter === "abiertas" ? abiertas : ctaEstadoFilter === "cobradas" ? cobradas : valid;
    const list =
      ctaEstadoFilter === "todas"
        ? rawList.slice().sort((a, b) => {
            const fa = isPedidoFinished(a) ? 1 : 0;
            const fb = isPedidoFinished(b) ? 1 : 0;
            if (fa !== fb) return fa - fb;
            return String(b.created_at || "").localeCompare(String(a.created_at || "")) || Number(b.numero || 0) - Number(a.numero || 0);
          })
        : rawList;
    if (!list.length) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">${ctaEstadoFilter === "abiertas" ? "No hay cuentas sin cobrar." : ctaEstadoFilter === "cobradas" ? "Todavía no hay cuentas cobradas." : "Todavía no hay cuentas."}</div>`;
      return;
    }
    grid.innerHTML = list
      .map((p) => {
        const items = state.items.filter((i) => i.pedido_id === p.id);
        const onlyBarra = items.length > 0 && items.every((i) => (i.destino || "cocina") === "barra");
        const barEst = onlyBarra ? getPedidoProgressEst(items) : null;
        const barActionBtn =
          onlyBarra && new Set(items.map((i) => Number(i.tanda || 1))).size <= 1
            ? barEst === "pendiente" || barEst === "en_cocina"
              ? `<button type="button" class="btn btn-ok btn-sm" data-set-barra-est="${esc(p.id)}" data-est="listo">✓ Listo</button>`
              : ""
            : "";
        const isAllPending = !p.pagado && items.length > 0 && items.every((i) => (i.estado_cocina || "pendiente") === "pendiente");
        const isAllReady = items.length > 0 && items.every((i) => i.estado_cocina === "listo" || i.estado_cocina === "entregado");
        const envioBtn =
          isAllReady && p.estado !== "entregado"
            ? p.tipo === "envio"
              ? p.estado === "enviando"
                ? `<button type="button" class="btn btn-ok btn-sm" data-set-envio="${esc(p.id)}" data-est="entregado">✓ Entregado</button>`
                : `<button type="button" class="btn btn-primary btn-sm" data-set-envio="${esc(p.id)}" data-est="enviando">🚚 Enviar</button>`
              : `<button type="button" class="btn btn-ok btn-sm" data-set-envio="${esc(p.id)}" data-est="entregado">${p.tipo === "retiro" ? "✓ Retirado" : "✓ Entregado"}</button>`
            : "";
        const hasRehacerable = items.some((i) => (i.destino || "cocina") === "cocina" && Number(i.precio || 0) > 0 && !/\[URGENTE|REHACER\]/i.test(i.nota || "") && (i.estado_cocina || "pendiente") !== "pendiente");
        const isRehacerMode = rehacerModeCuentas.has(p.id);
        const rehacerToggleBtn = hasRehacerable
          ? `<button type="button" class="btn btn-sm" data-toggle-rehacer="${esc(p.id)}" style="${isRehacerMode ? "background:#DC2626;color:#FFFFFF;border-color:#DC2626" : "color:#B91C1C;border-color:#FCA5A5"}">${isRehacerMode ? "Cancelar rehacer" : "↩ Rehacer"}</button>`
          : "";
        const canEditFull = isAllPending;
        const canDeletePed = isAllPending && getAssignedStaffRole() === "admin";
        const paidWait = getPaidWaitingInfo(p, items);
        const isOpen = expandedCuentas.has(p.id);
        const chevSvg = `<svg class="cta-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`;
        const quickBtns = [];
        if (onlyBarra && (barEst === "pendiente" || barEst === "en_cocina")) {
          quickBtns.push(`<button type="button" class="btn btn-ok btn-sm" data-set-barra-est="${esc(p.id)}" data-est="listo">✓ Listo</button>`);
        } else if (isAllReady && p.estado !== "entregado") {
          quickBtns.push(envioBtn);
        }
        if (!p.pagado) {
          quickBtns.push(`<button type="button" class="btn btn-ok btn-sm" data-cobrar="${esc(p.id)}">Cobrar</button>`);
        }
        const progEst = getPedidoProgressEst(items);
        const allItemsReady = items.length > 0 && items.every((i) => i.estado_cocina === "listo" || i.estado_cocina === "entregado");
        const isDeliveredAll = p.estado === "entregado" && allItemsReady;
        const cardCls = isDeliveredAll && p.pagado
          ? "entregado"
          : p.estado === "enviando" && allItemsReady
            ? "en_cocina"
            : progEst || "en_cocina";
        const isEmptyRes = items.length === 0;
        const headPillCls = isEmptyRes
          ? "neutral"
          : p.estado === "enviando" && allItemsReady
            ? "info"
            : isDeliveredAll
              ? "ok"
              : progEst === "pendiente"
                ? "warn"
                : progEst === "en_cocina"
                  ? "info"
                  : "ok";
        const headPillTxt = isEmptyRes ? "Sin ítems" : paidWait ? paidWait.pill : p.estado === "enviando" && allItemsReady ? "Enviando" : isDeliveredAll ? "Entregado" : p.pagado ? "Cobrada" : progEst === "pendiente" ? "Pendiente" : progEst === "en_cocina" ? "Preparación" : "Abierta";
        return `<div class="comanda-card cta-collapsible ${isOpen ? "" : "is-collapsed"} ${cardCls}">
          <div class="comanda-head" data-toggle-cta="${esc(p.id)}" role="button" tabindex="0" aria-expanded="${isOpen ? "true" : "false"}">
            <div style="min-width:0;flex:1">
              <div class="comanda-num">#${p.numero} · ${esc(p.cliente || TIPO_LBL[p.tipo] || "Cuenta")}</div>
              <div class="comanda-meta">${TIPO_LBL[p.tipo] || ""} · ${fmtTime(p.created_at)} hs${p.creado_por ? ` · Por ${esc(p.creado_por)}` : ""}</div>
            </div>
            <div class="cta-head-right">
              <div class="cta-head-row">
                <span class="pill ${headPillCls}">${headPillTxt}</span>
                ${chevSvg}
              </div>
              <span class="cta-head-total money">${fmtARS(p.total)}</span>
            </div>
          </div>
          ${quickBtns.length ? `<div class="cta-quick-bar">${quickBtns.join("")}</div>` : ""}
          <div class="cta-card-body">
          ${paidWait ? `<div class="comanda-note" style="background:#FEF3C7;color:#92400E;border-left:4px solid #F59E0B;font-weight:700">⚠️ ${paidWait.msg}</div>` : ""}
          ${getHoraBannerHtml(p, p.pagado || p.estado === "entregado")}
          ${dirBannerHtml(p)}
          ${isEmptyRes ? `<div class="comanda-note" style="background:#F1F5F9;color:#334155;border-left:4px solid var(--teal);font-weight:700">🪑 Mesa reservada · Sin ítems todavía. Tocá <strong>+ Agregar</strong> para cargar el primer pedido.</div>` : buildAccountBodyHtml(items, { isGuest: false, pedId: p.id, tipo: p.tipo, pedEstado: p.estado })}
          ${!p.pagado && /esperando comprobante/i.test(p.nota || "") ? `<div class="comanda-note">⏳ Esperando comprobante · ${esc((p.nota || "").replace(/\s*\(esperando comprobante\)/i, ""))}</div>` : renderNotasHtml(p.nota, "all")}
          <div class="comanda-total-bar">
            <span class="pill ${p.pagado ? "ok" : "warn"}">${p.pagado ? `✓ Pagado (${pmLabel(p.medio_pago)})` : "⚠️ Falta cobrar"}</span>
            <strong class="comanda-total-val money">${fmtARS(p.total)}</strong>
          </div>
          <div class="comanda-actions">
            ${barActionBtn}
            ${envioBtn}
            ${canEditFull ? `<button type="button" class="btn btn-sm" data-edit-ped="${esc(p.id)}">✎ Editar</button>` : ""}
            ${!p.pagado && p.tipo !== "mesa" ? `<button type="button" class="btn btn-sm" data-edit-hora="${esc(p.id)}">✎ Hora</button>` : ""}
            ${!p.pagado && (isEmptyRes || !canEditFull) ? `<button type="button" class="btn btn-primary btn-sm" data-add-to-ped="${esc(p.id)}">+ Agregar</button>` : ""}
            ${!p.pagado ? `<button type="button" class="btn btn-ok btn-sm" data-cobrar="${esc(p.id)}">Cobrar</button>` : ""}
            ${rehacerToggleBtn}
            <button type="button" class="btn btn-sm" data-ver-comanda="${esc(p.id)}">Ticket</button>
            ${canDeletePed ? `<button type="button" class="act-btn danger" data-del-ped="${esc(p.id)}" title="Eliminar pedido pendiente">✕</button>` : ""}
          </div>
          </div>
        </div>`;
      })
      .join("");
  };

  return { renderCuentas };
})();
