/**
 * Módulo de Carta ABM (Productos, Categorías, Stock y Sabores de helado)
 * Arte-Sano — Pedidos y Comandas
 * Se carga antes de /app.js y se incluye en el caché offline de /sw.js.
 */
window.AS_CARTA_ABM = (() => {
  "use strict";

  const renderStockPanel = ({ state, stockFilter, isStockOut, catNameOf, getTopCats, getSubCats, esc }) => {
    const stockEl = document.getElementById("carta-stock-list");
    const cntEl = document.getElementById("carta-cnt-stock");
    const grpsAll = state.stockGrupos || [];
    const grpsLim = grpsAll.filter((g) => g.stock_ilimitado === false);
    const grpsOut = grpsLim.filter((g) => Number(g.stock || 0) <= 0);
    const activeProds = state.productos.filter((p) => p.disponible && Number(p.precio || 0) > 0 && !p.stock_grupo_id);
    const limitedProds = activeProds.filter((p) => p.stock_ilimitado === false);
    const agotadosProds = limitedProds.filter((p) => Number(p.stock || 0) <= 0);
    const totalOut = agotadosProds.length + grpsOut.length;
    if (cntEl) {
      cntEl.textContent = String(totalOut);
      cntEl.hidden = totalOut === 0;
    }
    if (!stockEl) return;
    const grpList = stockFilter === "limitados" ? grpsLim : stockFilter === "agotados" ? grpsOut : grpsAll;
    const grpHtml = grpList.length
      ? `<div class="grp-block" style="border:1px solid var(--border);border-radius:14px;overflow:hidden;background:#FFFFFF;margin-bottom:12px">
      <div class="grp-head" style="background:#111827;color:#FFFFFF;padding:10px 14px;font-weight:800;display:flex;justify-content:space-between;align-items:center">
        <span>Insumos compartidos (Pizzas, Hamb. y Milas)</span>
        <span class="pill" style="background:rgba(255,255,255,0.2);color:#FFFFFF">${grpList.length}</span>
      </div>
      <div class="stock-list" style="padding:10px">${grpList.map((g) => {
        const isLim = g.stock_ilimitado === false;
        const stk = Number(g.stock || 0);
        const isOut = isLim && stk <= 0;
        const linked = state.productos.filter((p) => p.stock_grupo_id === g.id && p.disponible).map((p) => p.nombre).join(", ");
        const badge = isOut ? `<span class="pill danger">Agotado</span>` : isLim && stk <= 5 ? `<span class="pill warn">Quedan ${stk}</span>` : "";
        return `<div class="stock-row ${isOut ? "is-empty" : ""}">
          <div class="stock-row-info">
            <div class="stock-row-name">${esc(g.nombre)}</div>
            <div class="stock-row-meta"><span>${esc(linked || "Sin productos")}</span>${badge}</div>
          </div>
          <div class="stock-row-acts">
            <button type="button" class="stock-mode-btn ${isLim ? "limited" : ""}" data-sgrp-toggle="${esc(g.id)}">${isLim ? "Limitado" : "Libre"}</button>
            ${isLim ? `<div class="stock-qty-ctrl">
              <button type="button" data-sgrp-dec="${esc(g.id)}">−</button>
              <input type="number" min="0" class="stock-qty-inp" data-sgrp-inp="${esc(g.id)}" value="${stk}" inputmode="numeric" />
              <button type="button" data-sgrp-inc="${esc(g.id)}">+</button>
            </div>` : ""}
          </div>
        </div>`;
      }).join("")}</div>
    </div>`
      : "";
    let list = stockFilter === "limitados" ? limitedProds : stockFilter === "agotados" ? agotadosProds : activeProds;
    list = list.slice().sort((a, b) => {
      const aOut = isStockOut(a) ? 0 : a.stock_ilimitado === false ? 1 : 2;
      const bOut = isStockOut(b) ? 0 : b.stock_ilimitado === false ? 1 : 2;
      if (aOut !== bOut) return aOut - bOut;
      return String(a.nombre || "").localeCompare(String(b.nombre || ""));
    });
    if (!list.length && !grpList.length) {
      stockEl.innerHTML = `<div class="empty-state">${stockFilter === "agotados" ? "No hay productos agotados ✓" : stockFilter === "limitados" ? "No hay productos con stock limitado." : "No hay productos activos."}</div>`;
      return;
    }
    const renderStockRow = (p) => {
      const isLim = p.stock_ilimitado === false;
      const stk = Number(p.stock || 0);
      const isOut = isLim && stk <= 0;
      const badge = isOut ? `<span class="pill danger">Agotado</span>` : isLim && stk <= 5 ? `<span class="pill warn">Quedan ${stk}</span>` : "";
      return `<div class="stock-row ${isOut ? "is-empty" : ""}">
        <div class="stock-row-info">
          <div class="stock-row-name">${esc(p.nombre)}</div>
          <div class="stock-row-meta"><span>${esc(catNameOf(p.categoria_id))}</span>${badge}</div>
        </div>
        <div class="stock-row-acts">
          <button type="button" class="stock-mode-btn ${isLim ? "limited" : ""}" data-stock-toggle="${esc(p.id)}">${isLim ? "Limitado" : "Libre"}</button>
          ${isLim ? `<div class="stock-qty-ctrl">
            <button type="button" data-stock-dec="${esc(p.id)}">−</button>
            <input type="number" min="0" class="stock-qty-inp" data-stock-inp="${esc(p.id)}" value="${stk}" inputmode="numeric" />
            <button type="button" data-stock-inc="${esc(p.id)}">+</button>
          </div>` : ""}
        </div>
      </div>`;
    };
    const topCats = getTopCats();
    const catRank = (c) => {
      const n = (c.nombre || "").toLowerCase();
      if (n.includes("pizza")) return 1;
      if (n.includes("bebida")) return 2;
      return 0;
    };
    const orderedTops = topCats.slice().sort((a, b) => catRank(a) - catRank(b));
    const blocks = [];
    orderedTops.forEach((c) => {
      const subIds = new Set([c.id, ...getSubCats(c.id).map((s) => s.id)]);
      const cItems = list.filter((p) => subIds.has(p.categoria_id));
      if (!cItems.length) return;
      const outCnt = cItems.filter(isStockOut).length;
      const openByDefault = outCnt > 0 || stockFilter !== "todos";
      blocks.push(`<details class="grp-block" ${openByDefault ? "open" : ""}>
        <summary class="grp-head">
          <span class="grp-head-left"><span>${esc(c.nombre)}</span><span class="pill">${cItems.length}</span>${outCnt ? `<span class="pill" style="background:#DC2626 !important;color:#FFFFFF !important">${outCnt} agot.</span>` : ""}</span>
        </summary>
        <div class="stock-list" style="padding:10px">${cItems.map(renderStockRow).join("")}</div>
      </details>`);
    });
    stockEl.innerHTML = grpHtml + (blocks.length ? `<div class="carta-cats-spaced">${blocks.join("")}</div>` : "");
  };

  const buildSaboresBlockHtml = ({ state, cartaQ = "", filterMode = "todos", esc }) => {
    const allSabores = state.heladoSabores || [];
    const filteredSabores = allSabores.filter((s) => {
      const disp = s.disponible !== false;
      if (filterMode === "activos" && !disp) return false;
      if (filterMode === "inactivos" && disp) return false;
      if (cartaQ && !String(s.nombre || "").toLowerCase().includes(cartaQ)) return false;
      return true;
    });
    const eyeOpenSvg = `<svg class="ico-sm" style="width:15px;height:15px" viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
    const eyeOffSvg = `<svg class="ico-sm" style="width:15px;height:15px" viewBox="0 0 24 24"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;
    const rows = filteredSabores.length
      ? filteredSabores.map((s) => {
          const disp = s.disponible !== false;
          return `<div class="grp-row ${disp ? "" : "unavailable"}">
          <div class="grp-row-main">
            <div class="grp-row-title">
              <span>${esc(s.nombre)}</span>
              ${disp ? "" : `<span class="pill danger">No disponible</span>`}
            </div>
          </div>
          <div class="grp-row-right">
            <button type="button" class="act-btn ${disp ? "eye-on" : "eye-off"}" data-sabor-toggle="${esc(s.id)}" title="${disp ? "Marcar no disponible" : "Marcar disponible"}" aria-label="${disp ? "Marcar no disponible" : "Marcar disponible"}">${disp ? eyeOpenSvg : eyeOffSvg}</button>
            <button type="button" class="act-btn" data-sabor-edit="${esc(s.id)}" title="Editar">✎</button>
            <button type="button" class="act-btn danger" data-sabor-del="${esc(s.id)}" title="Eliminar">✕</button>
          </div>
        </div>`;
        }).join("")
      : `<div class="empty-state" style="padding:10px 12px;font-size:0.85rem">Sin sabores en esta vista.</div>`;
    return `<div class="grp-subhead" style="justify-content:space-between;align-items:center">
      <span style="display:flex;align-items:center;gap:6px"><span>Sabores</span><span class="pill neutral">${filteredSabores.length}</span></span>
      <button type="button" class="btn btn-primary btn-sm" id="btn-new-sabor" style="padding:4px 10px;font-size:0.78rem">+ Sabor</button>
    </div>${rows}`;
  };

  const renderCarta = ({
    state,
    stockFilter,
    isStockOut,
    catNameOf,
    getTopCats,
    getSubCats,
    cartaCatFilter,
    setCartaCatFilter,
    catTileImgFor,
    prodsFilter,
    getStockGrupo,
    fmtARS,
    editingCatId,
    esc,
  }) => {
    const cntProds = document.getElementById("carta-cnt-prods");
    const cntCats = document.getElementById("carta-cnt-cats");
    if (cntProds) cntProds.textContent = state.productos.length;
    if (cntCats) cntCats.textContent = state.categorias.length;
    renderStockPanel({ state, stockFilter, isStockOut, catNameOf, getTopCats, getSubCats, esc });
    const topCats = getTopCats();
    let catFilter = cartaCatFilter;
    if (catFilter && !topCats.some((c) => c.id === catFilter)) {
      catFilter = "";
      setCartaCatFilter(catFilter);
    }
    const cartaTilesEl = document.getElementById("carta-cat-tiles");
    if (cartaTilesEl) {
      cartaTilesEl.innerHTML =
        `<button type="button" class="staff-cat-tile is-all ${catFilter === "" ? "active" : ""}" data-carta-cat-pick=""><span>Todas</span></button>` +
        topCats
          .map((c) => {
            const img = catTileImgFor(c.nombre);
            return `<button type="button" class="staff-cat-tile ${catFilter === c.id ? "active" : ""}" data-carta-cat-pick="${esc(c.id)}" aria-label="${esc(c.nombre)}">
              ${img ? `<img src="${esc(img)}" alt="${esc(c.nombre)}" loading="lazy" />` : ""}
              <span>${esc(c.nombre)}</span>
            </button>`;
          })
          .join("");
    }
    const detActsEl = document.getElementById("carta-prods-det-acts");
    if (detActsEl) detActsEl.hidden = Boolean(catFilter);
    const stWrapCarta = document.querySelector(".sticky-top-wrap");
    if (stWrapCarta) document.documentElement.style.setProperty("--sticky-top-h", `${Math.ceil(stWrapCarta.getBoundingClientRect().height)}px`);
    const catsEl = document.getElementById("carta-cats-list");
    const renderCatRow = (c, isSub = false) => {
      const subs = isSub ? [] : getSubCats(c.id);
      const directCnt = state.productos.filter((p) => p.categoria_id === c.id).length;
      const totalCnt = directCnt + subs.reduce((s, sub) => s + state.productos.filter((p) => p.categoria_id === sub.id).length, 0);
      return `<div class="grp-row ${isSub ? "subcat" : ""}">
        <div class="grp-row-main">
          <div class="grp-row-title">
            <span>${isSub ? "↳ " : ""}${esc(c.nombre)}</span>
            <span class="pill neutral">${totalCnt} ${totalCnt === 1 ? "producto" : "productos"}</span>
            <span class="pill ${c.destino === "barra" ? "info" : "ok"}">${c.destino === "barra" ? "Bebida/Barra" : "Cocina"}</span>
          </div>
        </div>
        <div class="grp-row-right">
          <button type="button" class="act-btn" data-edit-cat="${esc(c.id)}" title="Editar">✎</button>
          <button type="button" class="act-btn danger" data-del-cat="${esc(c.id)}" title="Eliminar">✕</button>
        </div>
      </div>`;
    };
    catsEl.innerHTML = topCats.length
      ? topCats.map((c) => renderCatRow(c, false) + getSubCats(c.id).map((s) => renderCatRow(s, true)).join("")).join("")
      : `<div class="empty-state">No hay categorías cargadas.</div>`;

    const prodsEl = document.getElementById("carta-prods-list");
    const cartaQ = (document.getElementById("carta-search")?.value || "").trim().toLowerCase();
    const catFilterIds = catFilter ? new Set([catFilter, ...getSubCats(catFilter).map((s) => s.id)]) : null;
    const baseProds = state.productos.filter((p) => {
      if (catFilterIds && !catFilterIds.has(p.categoria_id)) return false;
      if (cartaQ && !`${p.nombre} ${catNameOf(p.categoria_id)}`.toLowerCase().includes(cartaQ)) return false;
      return true;
    });
    const actProds = baseProds.filter((p) => p.disponible);
    const inactProds = baseProds.filter((p) => !p.disponible);
    const pfAct = document.getElementById("pf-cnt-act");
    const pfInact = document.getElementById("pf-cnt-inact");
    const pfAll = document.getElementById("pf-cnt-all");
    if (pfAct) pfAct.textContent = actProds.length;
    if (pfInact) pfInact.textContent = inactProds.length;
    if (pfAll) pfAll.textContent = baseProds.length;
    const filteredProds = prodsFilter === "activos" ? actProds : prodsFilter === "inactivos" ? inactProds : baseProds;
    if (!filteredProds.length) {
      prodsEl.innerHTML = `<div class="empty-state">${cartaQ ? "Sin resultados para tu búsqueda." : prodsFilter === "inactivos" ? "No hay productos inactivos." : prodsFilter === "activos" ? "No hay productos activos." : "No hay productos cargados."}</div>`;
    } else {
      const eyeOpenSvg = `<svg class="ico-sm" style="width:15px;height:15px" viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
      const eyeOffSvg = `<svg class="ico-sm" style="width:15px;height:15px" viewBox="0 0 24 24"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;
      const renderProdRow = (p) => {
        const stkSrc = p.stock_grupo_id ? getStockGrupo(p.stock_grupo_id) : p;
        const stkBadge =
          stkSrc && stkSrc.stock_ilimitado === false
            ? Number(stkSrc.stock || 0) <= 0
              ? `<span class="pill danger">Agotado</span>`
              : `<span class="pill warn">Stock: ${Number(stkSrc.stock)}</span>`
            : "";
        return `<div class="grp-row ${p.disponible ? "" : "unavailable"}">
        <div class="grp-row-main">
          <div class="grp-row-title">
            <span>${esc(p.nombre)}</span>
            ${p.disponible ? stkBadge : `<span class="pill danger">No disponible</span>`}
          </div>
        </div>
        <div class="grp-row-right">
          <strong class="money" style="font-size:14px">${fmtARS(p.precio)}</strong>
          <button type="button" class="act-btn ${p.disponible ? "eye-on" : "eye-off"}" data-toggle-disp="${esc(p.id)}" title="${p.disponible ? "Ocultar (marcar no disponible)" : "Mostrar (marcar disponible)"}" aria-label="${p.disponible ? "Marcar no disponible" : "Marcar disponible"}">${p.disponible ? eyeOpenSvg : eyeOffSvg}</button>
          <button type="button" class="act-btn" data-edit-prod="${esc(p.id)}" title="Editar">✎</button>
        </div>
      </div>`;
      };

      const existingDetails = [...prodsEl.querySelectorAll("details[data-cat-id]")];
      const hasExisting = existingDetails.length > 0;
      const openIds = new Set(existingDetails.filter((d) => d.open).map((d) => d.dataset.catId));
      const prevScrollY = window.scrollY;
      const blocks = [];
      const renderCatsList = catFilter ? topCats.filter((c) => c.id === catFilter) : topCats;
      renderCatsList.forEach((c, idx) => {
        const direct = filteredProds.filter((p) => p.categoria_id === c.id);
        const subsAll = getSubCats(c.id);
        const subs = subsAll.map((s) => ({ sub: s, items: filteredProds.filter((p) => p.categoria_id === s.id) })).filter((x) => x.items.length);
        const total = direct.length + subs.reduce((s, x) => s + x.items.length, 0);
        const isHeladoCat = /helado/i.test(c.nombre);
        if (!total && !isHeladoCat) return;
        let inner = direct.map(renderProdRow).join("");
        if (isHeladoCat) inner += buildSaboresBlockHtml({ state, cartaQ, filterMode: prodsFilter, esc });
        subs.forEach((x) => {
          inner += `<div class="grp-subhead"><span>${esc(x.sub.nombre)}</span><span class="pill neutral">${x.items.length}</span></div>` + x.items.map(renderProdRow).join("");
          if (/helado/i.test(x.sub.nombre)) inner += buildSaboresBlockHtml({ state, cartaQ, filterMode: prodsFilter, esc });
        });
        const isOpen = cartaQ || catFilter ? true : hasExisting ? openIds.has(String(c.id)) : idx < 2;
        blocks.push(`<details class="grp-block" data-cat-id="${esc(c.id)}" ${isOpen ? "open" : ""}>
          <summary class="grp-head">
            <span class="grp-head-left"><span>${esc(c.nombre)}</span><span class="pill neutral">${total}</span></span>
          </summary>
          <div class="grp-rows">${inner}</div>
        </details>`);
      });

      const uncat = catFilter ? [] : filteredProds.filter((p) => !state.categorias.some((c) => c.id === p.categoria_id));
      if (uncat.length) {
        const isOpenUnc = hasExisting ? openIds.has("__uncat__") : false;
        blocks.push(`<details class="grp-block" data-cat-id="__uncat__" ${isOpenUnc ? "open" : ""}>
          <summary class="grp-head">
            <span class="grp-head-left"><span>Sin categoría</span><span class="pill neutral">${uncat.length}</span></span>
          </summary>
          <div class="grp-rows">${uncat.map(renderProdRow).join("")}</div>
        </details>`);
      }
      prodsEl.innerHTML = blocks.join("");
      if (hasExisting && Math.abs(window.scrollY - prevScrollY) > 4) {
        window.scrollTo(0, prevScrollY);
      }
    }

    const prodCatOpts = [];
    topCats.forEach((c) => {
      prodCatOpts.push(`<option value="${esc(c.id)}">${esc(c.nombre)}</option>`);
      getSubCats(c.id).forEach((s) => {
        prodCatOpts.push(`<option value="${esc(s.id)}">${esc(c.nombre)} › ${esc(s.nombre)}</option>`);
      });
    });
    document.getElementById("prod-cat").innerHTML = prodCatOpts.join("");

    const parentEl = document.getElementById("cat-parent");
    if (parentEl) {
      parentEl.innerHTML =
        `<option value="">— Categoría principal —</option>` +
        topCats
          .filter((c) => c.id !== editingCatId)
          .map((c) => `<option value="${esc(c.id)}">${esc(c.nombre)}</option>`)
          .join("");
    }
  };

  return { renderStockPanel, buildSaboresBlockHtml, renderCarta };
})();
