/**
 * Módulo de Resumen, Cajas y Balance Helados vs Bodegón
 * Arte-Sano — Pedidos y Comandas
 * Se carga antes de /app.js y se incluye en el caché offline de /sw.js.
 */
window.AS_RESUMEN = (() => {
  "use strict";

  const computeSectorBalance = ({ state, peds, isHeladoProd, fullItemName }) => {
    const isReh = (it) => /\[URGENTE|REHACER\]/i.test(it.nota || "");
    const res = {
      helVendido: 0,
      helCobrado: 0,
      helPend: 0,
      helQty: 0,
      bodVendido: 0,
      bodCobrado: 0,
      bodPend: 0,
      helMedios: { efectivo: 0, transferencia: 0, mp: 0, tarjeta: 0 },
      bySize: new Map(),
    };
    const pedMap = new Map(peds.map((p) => [p.id, p]));
    state.items.forEach((it) => {
      const p = pedMap.get(it.pedido_id);
      if (!p || isReh(it)) return;
      const lineTotal = Number(it.precio || 0) * Number(it.cantidad || 0);
      if (lineTotal <= 0) return;
      const prodObj = state.productos.find((x) => x.id === it.producto_id);
      const isHel = prodObj ? isHeladoProd(prodObj) : /helado/i.test(it.nombre || "");
      if (isHel) {
        res.helVendido += lineTotal;
        res.helQty += Number(it.cantidad || 0);
        if (p.pagado) {
          res.helCobrado += lineTotal;
          if (res.helMedios[p.medio_pago] !== undefined) res.helMedios[p.medio_pago] += lineTotal;
        } else {
          res.helPend += lineTotal;
        }
        const lbl = fullItemName(it);
        const cur = res.bySize.get(lbl) || { nombre: lbl, qty: 0, total: 0 };
        cur.qty += Number(it.cantidad || 0);
        cur.total += lineTotal;
        res.bySize.set(lbl, cur);
      } else {
        res.bodVendido += lineTotal;
        if (p.pagado) res.bodCobrado += lineTotal;
        else res.bodPend += lineTotal;
      }
    });
    return res;
  };

  const renderHeladosBalanceHtml = ({ state, peds, isHeladoProd, fullItemName, fmtARS, esc }) => {
    const b = computeSectorBalance({ state, peds, isHeladoProd, fullItemName });
    const sizesArr = [...b.bySize.values()].sort((a, x) => x.qty - a.qty || x.total - a.total);
    const mediosLbls = [
      ["efectivo", "Efectivo"],
      ["transferencia", "Transferencia"],
      ["mp", "Cta Dni"],
      ["tarjeta", "Tarjeta"],
    ];
    const mediosHtml = mediosLbls
      .filter(([k]) => b.helMedios[k] > 0)
      .map(([k, lbl]) => `<div class="cjd-row"><span>${lbl}</span><strong class="money">${fmtARS(b.helMedios[k])}</strong></div>`)
      .join("");
    return `<div class="card-head" style="flex-wrap:wrap;gap:8px">
        <div>
          <h2>Balance por sector · Helados vs Bodegón</h2>
          <span class="card-desc">Separado automático dentro de la misma caja</span>
        </div>
      </div>
      <div style="padding:12px 16px;display:flex;flex-direction:column;gap:12px">
        <div class="split-grid" style="grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">
          <div class="split-box">
            <div class="split-box-lbl">🍦 Helados (${b.helQty} u.)</div>
            <div class="split-box-val money">${fmtARS(b.helVendido)}</div>
            <div style="font-size:0.76rem;color:var(--muted);margin-top:4px">Cobrado: <strong class="money">${fmtARS(b.helCobrado)}</strong>${b.helPend > 0 ? ` · Debe: <strong class="money" style="color:var(--amber)">${fmtARS(b.helPend)}</strong>` : ""}</div>
          </div>
          <div class="split-box">
            <div class="split-box-lbl">🍽 Bodegón (Comida + Bebida)</div>
            <div class="split-box-val money">${fmtARS(b.bodVendido)}</div>
            <div style="font-size:0.76rem;color:var(--muted);margin-top:4px">Cobrado: <strong class="money">${fmtARS(b.bodCobrado)}</strong>${b.bodPend > 0 ? ` · Debe: <strong class="money" style="color:var(--amber)">${fmtARS(b.bodPend)}</strong>` : ""}</div>
          </div>
        </div>
        ${mediosHtml ? `<div class="cjd-box"><div style="font-size:0.78rem;font-weight:800;color:var(--muted);margin-bottom:4px">Cobrado de Helados por medio</div>${mediosHtml}</div>` : ""}
        ${sizesArr.length ? `<div class="cjd-box"><div style="font-size:0.78rem;font-weight:800;color:var(--muted);margin-bottom:4px">Detalle Helados vendidos</div>${sizesArr.map((x) => `<div class="cjd-row"><span><strong>${x.qty}x</strong> ${esc(x.nombre)}</span><strong class="money">${fmtARS(x.total)}</strong></div>`).join("")}</div>` : `<div style="font-size:0.84rem;color:var(--muted)">Sin ventas de helados en este turno todavía.</div>`}
      </div>`;
  };

  const renderResumen = ({
    state,
    getOpenCaja,
    isBodegonOpenNow,
    isHeladosOpenNow,
    syncLocalConfigUI,
    fmtDmy,
    fmtTime,
    todayIso,
    visitasDiarias,
    isAdminUser,
    fmtARS,
    esc,
    isHeladoProd,
    fullItemName,
  }) => {
    if (!state.cajas) state.cajas = [];
    const openC = getOpenCaja();
    const resQuickLocal = document.getElementById("res-quick-local");
    if (resQuickLocal) {
      const showQuick = isBodegonOpenNow() || isHeladosOpenNow() || Boolean(openC);
      resQuickLocal.hidden = !showQuick;
      resQuickLocal.style.display = showQuick ? "flex" : "none";
    }
    syncLocalConfigUI();
    const btnOpen = document.getElementById("btn-abrir-caja");
    const btnClose = document.getElementById("btn-cerrar-caja");
    const headTitle = document.getElementById("caja-head-title");
    const headSub = document.getElementById("caja-head-sub");
    const mediosSub = document.getElementById("res-medios-sub");

    let turnoPeds = [];
    if (openC) {
      btnOpen.hidden = true;
      btnClose.hidden = false;
      headTitle.textContent = `Caja abierta · ${fmtDmy(openC.fecha_caja)}`;
      headSub.textContent = `Abierta ${fmtTime(openC.abierta_at)} hs`;
      mediosSub.textContent = `Turno del ${fmtDmy(openC.fecha_caja)} (abierta ${fmtTime(openC.abierta_at)} hs)`;
      turnoPeds = state.pedidos.filter((p) => p.estado !== "cancelado" && (p.caja_id === openC.id || (!p.caja_id && p.created_at >= openC.abierta_at)));
    } else {
      btnOpen.hidden = false;
      btnClose.hidden = true;
      headTitle.textContent = "Sin caja abierta";
      headSub.textContent = "Tocá Abrir caja para iniciar el turno";
      const today = todayIso();
      mediosSub.textContent = "Pedidos de hoy (sin turno abierto)";
      turnoPeds = state.pedidos.filter((p) => p.estado !== "cancelado" && !p.caja_id && String(p.created_at || "").slice(0, 10) === today);
    }

    const turnoPedsNonEmpty = turnoPeds.filter((p) => Number(p.total || 0) > 0 || state.items.some((i) => i.pedido_id === p.id));
    const totalVendido = turnoPedsNonEmpty.reduce((s, p) => s + Number(p.total || 0), 0);
    const cobrados = turnoPedsNonEmpty.filter((p) => p.pagado);
    const totalCobrado = cobrados.reduce((s, p) => s + Number(p.total || 0), 0);
    const totalPend = totalVendido - totalCobrado;

    const visHoy = (() => {
      const todayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
      const row = visitasDiarias.find((v) => String(v.fecha || "").slice(0, 10) === todayKey);
      return Number(row?.visitas || 0);
    })();
    const vis7d = (() => {
      const cutoff = new Date(Date.now() - 6 * 86400000);
      const cutKey = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(cutoff);
      return visitasDiarias.filter((v) => String(v.fecha || "").slice(0, 10) >= cutKey).reduce((s, v) => s + Number(v.visitas || 0), 0);
    })();
    const visTotal = visitasDiarias.reduce((s, v) => s + Number(v.visitas || 0), 0);
    const visKpiHtml = isAdminUser()
      ? `<div class="kpi"><div class="kpi-lbl">Visitas hoy</div><div class="kpi-val">${visHoy}</div><div class="kpi-sub">7 días: ${vis7d} · Total: ${visTotal}</div></div>`
      : "";

    document.getElementById("res-kpis").innerHTML = `
      <div class="kpi mint"><div class="kpi-lbl">${openC ? "Vendido en turno" : "Total vendido"}</div><div class="kpi-val money">${fmtARS(totalVendido)}</div><div class="kpi-sub">${turnoPedsNonEmpty.length} pedido(s)</div></div>
      <div class="kpi navy"><div class="kpi-lbl">Cobrado</div><div class="kpi-val money">${fmtARS(totalCobrado)}</div><div class="kpi-sub">${cobrados.length} pagado(s)</div></div>
      <div class="kpi amber"><div class="kpi-lbl">Sin cobrar</div><div class="kpi-val money">${fmtARS(totalPend)}</div><div class="kpi-sub">${turnoPedsNonEmpty.length - cobrados.length} pendiente(s)</div></div>
      <div class="kpi"><div class="kpi-lbl">Ticket promedio</div><div class="kpi-val money">${fmtARS(turnoPedsNonEmpty.length ? totalVendido / turnoPedsNonEmpty.length : 0)}</div><div class="kpi-sub">Promedio por orden</div></div>
      ${visKpiHtml}
    `;

    const medios = [
      ["efectivo", "Efectivo"],
      ["transferencia", "Transferencia"],
      ["mp", "Cta Dni"],
      ["tarjeta", "Tarjeta"],
    ];
    document.getElementById("res-medios").innerHTML = medios
      .map(([k, lbl]) => {
        const sum = cobrados.filter((p) => p.medio_pago === k).reduce((s, p) => s + Number(p.total || 0), 0);
        return `<div class="split-box"><div class="split-box-lbl">${lbl}</div><div class="split-box-val money">${fmtARS(sum)}</div></div>`;
      })
      .join("");
    const helCard = document.getElementById("res-helados-card");
    if (helCard) helCard.innerHTML = renderHeladosBalanceHtml({ state, peds: turnoPeds, isHeladoProd, fullItemName, fmtARS, esc });

    const cerradas = state.cajas.filter((c) => c.estado === "cerrada").sort((a, b) => String(b.abierta_at || "").localeCompare(String(a.abierta_at || "")));
    document.getElementById("cajas-hist-list").innerHTML = cerradas.length
      ? cerradas.map((c) => {
          const cPeds = state.pedidos.filter((p) =>
            p.estado !== "cancelado" && (
              p.caja_id === c.id ||
              (!p.caja_id && p.created_at >= c.abierta_at && (!c.cerrada_at || p.created_at <= c.cerrada_at))
            )
          );
          const liveVendido = cPeds.length ? cPeds.reduce((s, p) => s + Number(p.total || 0), 0) : Number(c.total_vendido || 0);
          const liveCobrado = cPeds.length ? cPeds.filter((p) => p.pagado).reduce((s, p) => s + Number(p.total || 0), 0) : Number(c.total_cobrado || 0);
          const liveCnt = cPeds.length || Number(c.cant_pedidos || 0);
          const pend = Math.max(0, liveVendido - liveCobrado);
          return `
          <div class="grp-row clickable" data-open-caja="${esc(c.id)}" title="Ver qué se consumió y pendientes">
            <div class="grp-row-main">
              <div class="grp-row-title">
                <span>Caja ${fmtDmy(c.fecha_caja)}</span>
                <span class="pill ok">Cerrada</span>
                ${pend > 0 ? `<span class="pill warn">Falta cobrar ${fmtARS(pend)}</span>` : ""}
              </div>
              <div class="grp-row-meta">${fmtTime(c.abierta_at)} → ${fmtTime(c.cerrada_at)} hs · ${liveCnt} pedido(s) · Cobrado ${fmtARS(liveCobrado)} · Tocá para ver detalle</div>
            </div>
            <div class="grp-row-right"><strong class="money" style="font-size:15px">${fmtARS(liveVendido)}</strong></div>
          </div>`;
        }).join("")
      : `<div class="empty-state">Todavía no hay cajas cerradas.</div>`;
  };

  const renderCajaDetalle = ({
    state,
    currentCajaId,
    cajaDetTab,
    expandedCajaPeds,
    getOpenCaja,
    fullItemName,
    fmtARS,
    fmtDmy,
    fmtTime,
    TIPO_LBL,
    pmLabel,
    esc,
    isHeladoProd,
  }) => {
    const viewEl = document.getElementById("view-caja-detalle");
    const c = (state.cajas || []).find((x) => x.id === currentCajaId);
    if (!viewEl || !c) return;

    const peds = state.pedidos
      .filter((p) =>
        p.estado !== "cancelado" && (
          p.caja_id === c.id ||
          (!p.caja_id && p.created_at >= c.abierta_at && (!c.cerrada_at || p.created_at <= c.cerrada_at))
        )
      )
      .slice()
      .sort((a, b) => Number(a.numero || 0) - Number(b.numero || 0));
    const pedIds = new Set(peds.map((p) => p.id));
    const allItems = state.items.filter((i) => pedIds.has(i.pedido_id));
    const isRehacerFn = (it) => /\[URGENTE|REHACER\]/i.test(it.nota || "");
    const soldItems = allItems.filter((i) => !isRehacerFn(i));
    const rehacerItems = allItems.filter(isRehacerFn);
    const pendPeds = peds.filter((p) => !p.pagado);
    const openC = getOpenCaja();
    const deudaTotal = pendPeds.reduce((s, p) => s + Number(p.total || 0), 0);

    const byProd = new Map();
    soldItems.forEach((it) => {
      const k = fullItemName(it);
      const cur = byProd.get(k) || { nombre: k, qty: 0, total: 0 };
      cur.qty += Number(it.cantidad || 0);
      cur.total += Number(it.precio || 0) * Number(it.cantidad || 0);
      byProd.set(k, cur);
    });
    const prodList = [...byProd.values()].sort((a, b) => b.qty - a.qty || b.total - a.total);
    const totalSoldUnits = prodList.reduce((s, x) => s + x.qty, 0);

    const mediosActive = [
      ["efectivo", "Efectivo"],
      ["transferencia", "Transferencia"],
      ["mp", "Cta Dni"],
      ["tarjeta", "Tarjeta"],
    ]
      .map(([k, lbl]) => ({
        lbl,
        sum: peds.filter((p) => p.pagado && p.medio_pago === k).reduce((s, p) => s + Number(p.total || 0), 0),
      }))
      .filter((m) => m.sum > 0);

    const liveVendidoDet = peds.length ? peds.reduce((s, p) => s + Number(p.total || 0), 0) : Number(c.total_vendido || 0);
    const liveCobradoDet = peds.length ? peds.filter((p) => p.pagado).reduce((s, p) => s + Number(p.total || 0), 0) : Number(c.total_cobrado || 0);

    const resumenPanel = `
      <div class="cjd-kpis">
        <div class="cjd-kpi"><span>Vendido (${peds.length})</span><strong class="money">${fmtARS(liveVendidoDet)}</strong></div>
        <div class="cjd-kpi ok"><span>Cobrado</span><strong class="money">${fmtARS(liveCobradoDet)}</strong></div>
        <div class="cjd-kpi warn"><span>Debe (${pendPeds.length})</span><strong class="money">${fmtARS(deudaTotal)}</strong></div>
      </div>
      <div>
        <div class="cjd-sec-title">Medios de pago</div>
        <div class="cjd-box">
          ${mediosActive.length
            ? mediosActive.map((m) => `<div class="cjd-row"><span>${m.lbl}</span><strong class="money">${fmtARS(m.sum)}</strong></div>`).join("")
            : `<div style="font-size:0.84rem;color:var(--muted)">Sin cobros registrados.</div>`}
        </div>
      </div>
      <div class="card" style="margin-top:12px;border:1px solid var(--border)">
        ${renderHeladosBalanceHtml({ state, peds, isHeladoProd, fullItemName, fmtARS, esc })}
      </div>
      ${pendPeds.length ? `<div style="margin-top:12px">
        <div class="cjd-sec-title">Deudas / Sin cobrar (${pendPeds.length})</div>
        <div class="cjd-box">
          ${pendPeds.map((p) => `<div class="cjd-row">
            <span><strong>#${p.numero}</strong> · ${esc(p.cliente || TIPO_LBL[p.tipo] || "Cuenta")} (<span class="money">${fmtARS(p.total)}</span>)</span>
            ${openC ? `<button type="button" class="btn btn-sm btn-primary" data-move-caja="${esc(p.id)}">Pasar a hoy</button>` : `<span class="pill warn">Debe</span>`}
          </div>`).join("")}
        </div>
      </div>` : ""}
    `;

    const productosPanel = `
      <div class="cjd-box">
        ${prodList.length
          ? prodList.map((pr) => `<div class="cjd-row"><span><strong>${pr.qty}x</strong> ${esc(pr.nombre)}</span><strong class="money">${fmtARS(pr.total)}</strong></div>`).join("")
          : `<div style="font-size:0.84rem;color:var(--muted)">Sin productos vendidos.</div>`}
      </div>
      ${rehacerItems.length ? `<div style="margin-top:12px">
        <div class="cjd-sec-title">Rehacer sin cargo (${rehacerItems.length})</div>
        <div class="cjd-box">
          ${rehacerItems.map((it) => `<div class="cjd-row"><span>1x ${esc(fullItemName(it))}</span><span class="pill danger">Sin cargo</span></div>`).join("")}
        </div>
      </div>` : ""}
    `;

    const pedidosPanel = `
      <div class="cjd-ped-list">
        ${peds.length ? peds.map((p) => {
          const pIts = allItems.filter((i) => i.pedido_id === p.id && !isRehacerFn(i));
          const isOpen = expandedCajaPeds.has(p.id);
          const pBadge = p.pagado
            ? `<span class="pill ok" style="font-size:0.68rem;padding:2px 7px">${pmLabel(p.medio_pago)}</span>`
            : `<span class="pill warn" style="font-size:0.68rem;padding:2px 7px">Debe</span>`;
          return `<div class="cjd-ped-card ${p.pagado ? "is-paid" : "is-debt"}">
            <div class="cjd-ped-head" data-cjd-ped-toggle="${esc(p.id)}">
              <div style="min-width:0;flex:1">
                <div style="font-weight:800;color:#FFFFFF;font-size:0.95rem">#${p.numero} · ${esc(p.cliente || TIPO_LBL[p.tipo] || "Cuenta")}</div>
                <div style="font-size:0.75rem;color:rgba(255,255,255,0.8);margin-top:2px">${TIPO_LBL[p.tipo] || ""} · ${fmtTime(p.created_at)} hs${p.creado_por ? ` · Por ${esc(p.creado_por)}` : ""}</div>
              </div>
              <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex-shrink:0">
                <div style="display:flex;align-items:center;gap:6px">${pBadge}<span style="font-size:0.8rem;color:rgba(255,255,255,0.85)">${isOpen ? "▾" : "▸"}</span></div>
                <strong class="money" style="font-size:0.92rem;color:#FFFFFF">${fmtARS(p.total)}</strong>
              </div>
            </div>
            <div class="cjd-ped-body" ${isOpen ? "" : "hidden"}>
              ${pIts.map((i) => `<div class="cjd-ped-item"><span><strong>${i.cantidad}x</strong> ${esc(fullItemName(i))}${i.nota ? `<div style="font-size:0.72rem;color:var(--muted)">${esc(i.nota)}</div>` : ""}</span><span class="money">${fmtARS(Number(i.precio) * Number(i.cantidad))}</span></div>`).join("")}
            </div>
          </div>`;
        }).join("") : `<div class="empty-state">Sin pedidos en esta caja.</div>`}
      </div>
    `;

    viewEl.innerHTML = `
      <div class="cjd-head-bar">
        <button type="button" class="btn btn-sm" data-cjd-back="1">← Volver a Resumen</button>
        <div style="text-align:right">
          <div style="font-weight:800;color:var(--navy);font-size:0.98rem">Caja ${fmtDmy(c.fecha_caja)}</div>
          <div style="font-size:0.76rem;color:var(--muted)">${fmtTime(c.abierta_at)} → ${fmtTime(c.cerrada_at)} hs</div>
        </div>
      </div>
      <div class="com-tabs" style="margin-bottom:12px">
        <button type="button" class="com-tab ${cajaDetTab === "resumen" ? "active" : ""}" data-cjd-tab="resumen"><span>Resumen</span></button>
        <button type="button" class="com-tab ${cajaDetTab === "productos" ? "active" : ""}" data-cjd-tab="productos"><span>Productos</span><span class="tab-cnt">${totalSoldUnits}</span></button>
        <button type="button" class="com-tab ${cajaDetTab === "pedidos" ? "active" : ""}" data-cjd-tab="pedidos"><span>Pedidos</span><span class="tab-cnt">${peds.length}</span></button>
      </div>
      ${cajaDetTab === "resumen" ? resumenPanel : cajaDetTab === "productos" ? productosPanel : pedidosPanel}
    `;
  };

  return { computeSectorBalance, renderHeladosBalanceHtml, renderResumen, renderCajaDetalle };
})();
