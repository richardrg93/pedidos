/**
 * Módulo de API pública de Cliente (carta, contador de visitas y seguimiento en vivo)
 * Arte-Sano — Pedidos y Comandas
 * Se carga antes de /app.js y se incluye en el caché offline de /sw.js.
 */
window.AS_CLIENTE = (() => {
  "use strict";

  const loadGuestMenu = async ({
    sbClient,
    isGuestMode,
    isHeladosRoute,
    LOCAL_WA,
    makeDefaultHorarios,
    state,
    setLocalCfg,
    isBodegonOpenNow,
    isHeladosOpenNow,
    setActiveCatFilter,
    syncLocalConfigUI,
    renderPos,
    renderInicio,
    goView,
  }) => {
    if (!sbClient) return;
    if (isGuestMode) {
      try {
        if (!sessionStorage.getItem("as_visita_ok")) {
          sessionStorage.setItem("as_visita_ok", "1");
          sbClient.rpc("registrar_visita_cliente").then(() => {}, () => {});
        }
      } catch (_) {}
    }
    const { data, error } = await sbClient.rpc("cliente_obtener_carta");
    if (error || !data) return;
    if (data.config_local) {
      setLocalCfg({
        envios_activos: data.config_local.envios_activos !== false,
        retiros_activos: data.config_local.retiros_activos !== false,
        bodegon_abierto: data.config_local.bodegon_abierto !== false,
        helados_abierto: data.config_local.helados_abierto !== false,
        bebidas_abierto: data.config_local.bebidas_abierto !== false,
        mostrar_btns_inicio: data.config_local.mostrar_btns_inicio === true,
        mostrar_combos_inicio: data.config_local.mostrar_combos_inicio === true,
        mostrar_mas_pedidos_inicio: data.config_local.mostrar_mas_pedidos_inicio === true,
        ocultar_precios: data.config_local.ocultar_precios === true,
        mostrar_seguimiento: data.config_local.mostrar_seguimiento !== false,
        whatsapp_local: data.config_local.whatsapp_local || LOCAL_WA,
        alias_transferencia: data.config_local.alias_transferencia || "Artesano2000",
        modo_horario: data.config_local.modo_horario || "auto",
        horarios:
          data.config_local.horarios && Object.keys(data.config_local.horarios).length
            ? data.config_local.horarios
            : makeDefaultHorarios(),
        caja_abierta: data.config_local.caja_abierta === true,
        loaded: true,
      });
    } else {
      setLocalCfg({ loaded: true }, true);
    }
    state.categorias = data.categorias || [];
    state.productos = data.productos || [];
    state.stockGrupos = data.stock_grupos || [];
    state.heladoSabores = data.helado_sabores || [];
    if (isGuestMode && (isHeladosRoute || (!isBodegonOpenNow() && isHeladosOpenNow()))) {
      setActiveCatFilter("__postres__");
    }
    syncLocalConfigUI();
    renderPos();
    if (isGuestMode) {
      renderInicio();
      if (isHeladosRoute && !window.__heladosRouteApplied) {
        window.__heladosRouteApplied = true;
        goView("pos");
      }
    }
  };

  const loadMyGuestOrders = async ({
    sbClient,
    isGuestMode,
    myGuestOrders,
    myGuestHoras,
    saveMyHoras,
    setMyGuestData,
    toast,
    fmtARS,
    fmtTime,
    esc,
    dirBannerHtml,
    buildAccountBodyHtml,
    pmLabel,
    isAnySectorOpenNow,
  }) => {
    if (!sbClient || !isGuestMode) return;
    const listEl = document.getElementById("micuenta-list");
    const badge = document.getElementById("nav-badge-my");
    if (badge) badge.textContent = myGuestOrders.length;
    if (!myGuestOrders.length) {
      if (listEl) listEl.innerHTML = `<div class="empty-state">Todavía no hiciste pedidos desde este teléfono.</div>`;
      return;
    }
    const results = await Promise.all(
      myGuestOrders
        .slice(0, 10)
        .map((o) => sbClient.rpc("cliente_estado_pedido", { p_id: o.id, p_token: o.token }).then((r) => r.data).catch(() => null))
    );
    const dataArr = results.filter(Boolean);
    setMyGuestData(dataArr);
    if (!listEl) return;
    if (!dataArr.length) {
      listEl.innerHTML = `<div class="empty-state">No se encontraron pedidos activos.</div>`;
      return;
    }
    let horasDirty = false;
    dataArr.forEach((p) => {
      if (p.tipo === "mesa" || !p.hora_entrega) return;
      const rec = myGuestHoras[p.id];
      if (!rec) {
        myGuestHoras[p.id] = { initial: p.hora_entrega, last: p.hora_entrega, changed: false };
        horasDirty = true;
        return;
      }
      if (rec.last !== p.hora_entrega) {
        rec.last = p.hora_entrega;
        rec.changed = rec.initial !== p.hora_entrega;
        horasDirty = true;
        const notifMsg =
          p.tipo === "envio"
            ? `Tu pedido #${p.numero} está en proceso de entrega. Nuevo horario: ${p.hora_entrega} hs.`
            : `Horario actualizado para retirar tu pedido #${p.numero}: ${p.hora_entrega} hs.`;
        toast(`🔔 ${notifMsg}`);
        try {
          if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
        } catch (_) {}
        try {
          if ("Notification" in window && Notification.permission === "granted") {
            new Notification("Arte-Sano", { body: notifMsg, icon: "/icon.svg" });
          }
        } catch (_) {}
      }
    });
    if (horasDirty) saveMyHoras(myGuestHoras);

    const totalPendGuest = dataArr.filter((p) => !p.pagado).reduce((s, p) => s + Number(p.total || 0), 0);
    const pendCountGuest = dataArr.filter((p) => !p.pagado).length;
    const headerSummary =
      pendCountGuest > 1
        ? `<div class="summary-bar" style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;background:var(--surface-2);border-radius:10px;margin-bottom:12px;font-weight:800;color:var(--navy)">
           <span>Total pendiente (${pendCountGuest} cuentas)</span>
           <span class="money" style="font-size:16px">${fmtARS(totalPendGuest)}</span>
         </div>`
        : "";
    listEl.innerHTML =
      headerSummary +
      dataArr
        .map((p) => {
          const allItems = p.items || [];
          const isEnviando = p.tipo === "envio" && p.estado === "enviando";
          const isEntregado = p.tipo === "envio" && p.estado === "entregado";
          const est = isEntregado
            ? "listo"
            : isEnviando
              ? "en_cocina"
              : allItems.some((i) => (i.estado_cocina || "pendiente") === "pendiente")
                ? "pendiente"
                : allItems.some((i) => i.estado_cocina === "en_cocina")
                  ? "en_cocina"
                  : "listo";
          const estLbl = isEntregado ? "Entregado" : isEnviando ? "Enviando" : est === "pendiente" ? "Pendiente" : est === "en_cocina" ? "En preparación" : "Listo";
          const estCls = isEntregado ? "ok" : isEnviando ? "info" : est === "pendiente" ? "warn" : est === "en_cocina" ? "info" : "ok";
          const envioBanner = isEnviando ? `<div class="hora-changed-alert">🚚 ¡Tu pedido está en camino!</div>` : "";
          const hRec = myGuestHoras[p.id];
          const changedBanner =
            p.tipo !== "mesa" && p.hora_entrega && hRec?.changed && !p.pagado
              ? `<div class="hora-changed-alert">${
                  p.tipo === "envio"
                    ? `🚚 Tu pedido está en proceso de entrega · Nuevo horario: ${esc(p.hora_entrega)} hs (pediste ${esc(hRec.initial)} hs)`
                    : `🔔 Horario actualizado para retirar: ${esc(p.hora_entrega)} hs (pediste ${esc(hRec.initial)} hs)`
                }</div>`
              : "";
          return `<div class="comanda-card ${est}" style="margin-bottom:12px">
          <div class="comanda-head">
            <div>
              <div class="comanda-num">Pedido #${p.numero}${p.cliente ? ` · ${esc(p.cliente)}` : ""}</div>
              <div class="comanda-meta">${fmtTime(p.created_at)} hs</div>
            </div>
            <span class="pill ${estCls}">${estLbl}</span>
          </div>
          ${envioBanner}
          ${changedBanner}
          ${p.tipo !== "mesa" && p.hora_entrega ? `<div class="hora-banner"><span>⏰ ${p.tipo === "envio" ? "Envío" : "Retiro"} pactado: ${esc(p.hora_entrega)} hs</span></div>` : ""}
          ${dirBannerHtml(p)}
          ${buildAccountBodyHtml(p.items || [], { isGuest: true, pedId: p.id, tipo: p.tipo, pedEstado: p.estado })}
          <div class="comanda-total-bar">
            <span class="pill ${p.pagado ? "ok" : "warn"}">${p.pagado ? `✓ Pagado (${pmLabel(p.medio_pago)})` : "⚠️ Falta cobrar"}</span>
            <strong class="comanda-total-val money">${fmtARS(p.total)}</strong>
          </div>
          ${
            !p.pagado
              ? (() => {
                  const canGuestAdd =
                    (typeof isAnySectorOpenNow !== "function" || isAnySectorOpenNow()) &&
                    est === "pendiente" &&
                    (p.estado || "pendiente") === "pendiente" &&
                    (p.items || []).every((i) => (i.estado_cocina || "pendiente") === "pendiente");
                  return `<div class="comanda-actions"><button type="button" class="btn btn-ok btn-sm" data-guest-wa="${esc(p.id)}">WhatsApp</button>${canGuestAdd ? `<button type="button" class="btn btn-primary btn-sm" data-guest-add="${esc(p.id)}">+ Sumar productos</button>` : ""}</div>`;
                })()
              : est === "listo" && (p.tipo !== "envio" || isEntregado)
                ? `<div class="comanda-actions"><button type="button" class="btn btn-sm" data-guest-archive="${esc(p.id)}" data-num="${esc(p.numero)}">Quitar de mi lista</button></div>`
                : ""
          }
        </div>`;
        })
        .join("");
  };

  return { loadGuestMenu, loadMyGuestOrders };
})();
