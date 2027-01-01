/**
 * Módulo de POS / Carta (Cliente y Local: tiles, filtros, agrupación y fotos)
 * Arte-Sano — Pedidos y Comandas
 * Se carga antes de /app.js y se incluye en el caché offline de /sw.js.
 */
window.AS_POS = (() => {
  "use strict";

  const renderPos = ({
    state,
    getTopCats,
    getSubCats,
    isHeladosOpenNow,
    isBodegonOpenNow,
    isAnySectorOpenNow,
    canGuestOrderProd,
    isGuestMode,
    activeCatFilter,
    setActiveCatFilter,
    activeSubCatFilter,
    setActiveSubCatFilter,
    catTileImgFor,
    isStockOut,
    catNameOf,
    catDestinoOf,
    itemNotaBucket,
    isHeladoProd,
    getStockGrupo,
    cart,
    localCfg,
    HELADO_SABORES,
    fmtARS,
    esc,
    renderCart,
  }) => {
    const q = (document.getElementById("pos-search").value || "").trim().toLowerCase();
    const cntProds = document.getElementById("carta-cnt-prods");
    const cntCats = document.getElementById("carta-cnt-cats");
    if (cntProds) cntProds.textContent = state.productos.length;
    if (cntCats) cntCats.textContent = state.categorias.length;
    const topCats = getTopCats();
    const isPostreTopCat = (c) => {
      const n = (c?.nombre || "").toLowerCase();
      return n.includes("postre") || n.includes("helado");
    };
    const isBebidaTopCat = (c) => !isPostreTopCat(c) && ((c?.nombre || "").toLowerCase().includes("bebida") || c?.destino === "barra");
    const drinkTopCats = topCats.filter(isBebidaTopCat);
    const postreTopCats = topCats.filter(isPostreTopCat);
    const otherTopCats = topCats.filter((c) => !isBebidaTopCat(c) && !isPostreTopCat(c));
    const bebPostresOnlyMode = isHeladosOpenNow() && !isBodegonOpenNow() && localCfg.bebidas_abierto !== false;
    const heladosOnlyMode = isHeladosOpenNow() && !isBodegonOpenNow() && localCfg.bebidas_abierto === false;
    const soloBodegonMode = isBodegonOpenNow() && !isHeladosOpenNow();
    const chipsEl = document.getElementById("pos-cat-chips");
    let catFilter = activeCatFilter;
    let subFilter = activeSubCatFilter;

    if (isGuestMode) {
      if (heladosOnlyMode) {
        catFilter = "__postres__";
        setActiveCatFilter(catFilter);
      } else if (bebPostresOnlyMode && catFilter !== "__postres__" && catFilter !== "__bebidas__") {
        catFilter = "__postres__";
        setActiveCatFilter(catFilter);
      } else if (soloBodegonMode && catFilter !== "__comidas__" && catFilter !== "__bebidas__") {
        catFilter = "__comidas__";
        setActiveCatFilter(catFilter);
      } else if (catFilter !== "__comidas__" && catFilter !== "__postres__" && catFilter !== "__bebidas__") {
        catFilter = "__comidas__";
        setActiveCatFilter(catFilter);
      }
      const mkTab = (val, label, img) =>
        `<button type="button" class="py-cat-tile ${catFilter === val ? "active" : ""}" data-cat-pick="${esc(val)}" aria-label="Ver ${esc(label)}">
          <img src="${esc(img)}" alt="${esc(label)}" />
          <span>${esc(label)}</span>
        </button>`;
      chipsEl.className = "py-cat-tiles";
      chipsEl.style.gridTemplateColumns = heladosOnlyMode ? "minmax(0, 1fr)" : (bebPostresOnlyMode || soloBodegonMode) ? "repeat(2, minmax(0, 1fr))" : "";
      let tabsHtml = "";
      if (!heladosOnlyMode && !bebPostresOnlyMode && otherTopCats.length) tabsHtml += mkTab("__comidas__", "Comidas", "/img/cat-pizzas.webp");
      if (!soloBodegonMode && postreTopCats.length) tabsHtml += mkTab("__postres__", "Helados y Postres", "/img/helado-kilo.jpg");
      if (!heladosOnlyMode && drinkTopCats.length) tabsHtml += mkTab("__bebidas__", "Bebidas", "/img/cat-bebidas.jpg");
      chipsEl.innerHTML = tabsHtml;
    } else {
      const heladosTopCats = topCats.filter((c) => /helado|postre/i.test(c.nombre || ""));
      const staffCats = heladosOnlyMode
        ? heladosTopCats
        : bebPostresOnlyMode
          ? [...postreTopCats, ...drinkTopCats]
          : soloBodegonMode
            ? [...otherTopCats, ...drinkTopCats]
            : topCats;
      if ((heladosOnlyMode || bebPostresOnlyMode || soloBodegonMode) && catFilter && !staffCats.some((c) => c.id === catFilter)) {
        catFilter = "";
        setActiveCatFilter(catFilter);
      }
      chipsEl.style.gridTemplateColumns = "";
      chipsEl.className = "staff-cat-tiles";
      const showAllTile = staffCats.length > 1;
      chipsEl.innerHTML =
        (showAllTile ? `<button type="button" class="staff-cat-tile is-all ${catFilter === "" ? "active" : ""}" data-cat-pick=""><span>Todas</span></button>` : "") +
        staffCats
          .map((c) => {
            const img = catTileImgFor(c.nombre);
            const isAct = (!showAllTile) || catFilter === c.id;
            return `<button type="button" class="staff-cat-tile ${isAct ? "active" : ""}" data-cat-pick="${esc(c.id)}" aria-label="${esc(c.nombre)}">
              ${img ? `<img src="${esc(img)}" alt="${esc(c.nombre)}" loading="lazy" />` : ""}
              <span>${esc(c.nombre)}</span>
            </button>`;
          })
          .join("");
    }

    const activeIds = (() => {
      if (heladosOnlyMode) {
        if (!isGuestMode && catFilter) {
          const subs = getSubCats(catFilter).map((s) => s.id);
          return new Set([catFilter, ...subs]);
        }
        const ids = new Set();
        const grp = isGuestMode ? postreTopCats : topCats.filter((c) => /helado|postre/i.test(c.nombre || ""));
        grp.forEach((dc) => {
          ids.add(dc.id);
          getSubCats(dc.id).forEach((s) => ids.add(s.id));
        });
        return ids;
      }
      if (bebPostresOnlyMode && ((isGuestMode && q) || !catFilter || catFilter === "__comidas__")) {
        const ids = new Set();
        [...postreTopCats, ...drinkTopCats].forEach((dc) => {
          ids.add(dc.id);
          getSubCats(dc.id).forEach((s) => ids.add(s.id));
        });
        return ids;
      }
      if (soloBodegonMode && ((isGuestMode && q) || !catFilter || catFilter === "__postres__")) {
        const ids = new Set();
        [...otherTopCats, ...drinkTopCats].forEach((dc) => {
          ids.add(dc.id);
          getSubCats(dc.id).forEach((s) => ids.add(s.id));
        });
        return ids;
      }
      if (isGuestMode && q) return null;
      if (!catFilter) return null;
      if (catFilter === "__comidas__" || catFilter === "__bebidas__" || catFilter === "__postres__") {
        const group = catFilter === "__bebidas__" ? drinkTopCats : catFilter === "__postres__" ? postreTopCats : otherTopCats;
        const ids = new Set();
        group.forEach((dc) => {
          ids.add(dc.id);
          getSubCats(dc.id).forEach((s) => ids.add(s.id));
        });
        return ids;
      }
      const subs = getSubCats(catFilter).map((s) => s.id);
      return new Set([catFilter, ...subs]);
    })();

    const list = state.productos.filter((p) => {
      if (!p.disponible) return false;
      if (isStockOut(p)) return false;
      if (activeIds && !activeIds.has(p.categoria_id)) return false;
      if (q) {
        const catObj = state.categorias.find((c) => c.id === p.categoria_id);
        const parentName = catObj?.parent_id ? catNameOf(catObj.parent_id) : "";
        const hay = `${p.nombre} ${catNameOf(p.categoria_id)} ${parentName} ${isGuestMode ? (p.descripcion || "") : ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const CAT_DEFAULT_IMG = {
      pizzas: "/img/cat-pizzas.webp",
      "milanesas xxl": "/img/cat-milanesas.webp",
      hamburguesas: "/img/cat-hamburguesas.webp",
      "papas fritas": "/img/cat-papas.jpg",
      empanadas: "/img/cat-empanadas.webp",
    };
    const defaultImgFor = (p) => CAT_DEFAULT_IMG[catNameOf(p.categoria_id).toLowerCase()] || "/img/no-image.svg";

    const renderDishCard = (p) => {
      const hasPrice = Number(p.precio || 0) > 0;
      const inCartQty = hasPrice ? cart.filter((c) => c.producto_id === p.id).reduce((s, c) => s + Number(c.cantidad || 0), 0) : 0;
      const isBarra = catDestinoOf(p.categoria_id) === "barra";
      const descHtml = isGuestMode && p.descripcion ? `<div class="dish-desc">${esc(p.descripcion)}</div>` : "";
      const catHtml = q ? `<div class="dish-cat">${esc(catNameOf(p.categoria_id))}</div>` : "";
      const bucket = itemNotaBucket(p.id);
      const isInfusion = catNameOf(p.categoria_id).toLowerCase().includes("infusion");
      const showImg =
        (isGuestMode && !isInfusion && (Boolean(p.imagen_url) || bucket === "comida" || bucket === "postre")) ||
        (!isGuestMode && isHeladoProd(p) && Boolean(p.imagen_url));
      const imgSrc = p.imagen_url || defaultImgFor(p);
      const isCatDefaultImg = !p.imagen_url && Boolean(CAT_DEFAULT_IMG[catNameOf(p.categoria_id).toLowerCase()]);
      const imgHtml = showImg
        ? `<div class="dish-img-wrap"><img class="dish-img" src="${esc(imgSrc)}" alt="${esc(p.nombre)}" loading="lazy" onerror="this.src='/img/no-image.svg'" />${isCatDefaultImg ? `<span class="dish-img-tag">Foto sin imagen</span>` : ""}</div>`
        : "";
      if (!hasPrice) {
        if (isGuestMode) {
          const noPrPill = localCfg.ocultar_precios === true ? "" : `<span class="dish-no-price">No disponible</span>`;
          if (bucket === "comida" || bucket === "postre") {
            return `<button type="button" class="dish-card py-row no-price" disabled aria-disabled="true">
              <div class="py-row-info">
                <div class="py-dish-name">${esc(p.nombre)}</div>
                ${descHtml}
                ${noPrPill}
                ${catHtml}
              </div>
              <div class="py-row-media">
                <img src="${esc(imgSrc)}" alt="${esc(p.nombre)}" loading="lazy" onerror="this.src='/img/no-image.svg'" />
              </div>
            </button>`;
          }
          const sThumb = p.imagen_url
            ? `<img class="py-compact-thumb" src="${esc(p.imagen_url)}" alt="${esc(p.nombre)}" loading="lazy" onerror="this.style.display='none'" />`
            : "";
          return `<button type="button" class="dish-card py-compact barra no-price" disabled aria-disabled="true">
            ${sThumb}
            <div class="py-compact-info">
              <div class="py-dish-name">${esc(p.nombre)}</div>
              ${descHtml}
              ${catHtml}
            </div>
            <div class="py-compact-right">${noPrPill}</div>
          </button>`;
        }
        return `<button type="button" class="dish-card ${isBarra ? "barra" : ""} no-price" disabled aria-disabled="true">
          ${imgHtml}
          <div class="dish-name">${esc(p.nombre)}</div>
          ${descHtml}
          <div class="dish-foot">
            <span class="dish-no-price">No disponible</span>
          </div>
          ${catHtml}
        </button>`;
      }
      const stkSrc = p.stock_grupo_id ? getStockGrupo(p.stock_grupo_id) : p;
      const stockTag =
        stkSrc && stkSrc.stock_ilimitado === false && Number(stkSrc.stock || 0) > 0 && Number(stkSrc.stock || 0) <= 5
          ? `<span class="dish-stock-tag">Quedan ${Number(stkSrc.stock)}</span>`
          : "";
      const sizesArr = [
        Number(p.precio_p1 || 0) > 0 ? { lbl: "1 pers", val: Number(p.precio_p1) } : null,
        Number(p.precio_p2 || 0) > 0 ? { lbl: "2 pers", val: Number(p.precio_p2) } : null,
        Number(p.precio_p4 || 0) > 0 ? { lbl: "4 pers", val: Number(p.precio_p4) } : null,
      ].filter(Boolean);
      const sizesChipsHtml = sizesArr.length
        ? `<div class="py-sizes-row">${sizesArr.map((s) => `<span class="py-size-pill"><strong>${s.lbl}:</strong> ${fmtARS(s.val)}</span>`).join("")}</div>`
        : "";
      const priceDisplayHtml = sizesArr.length ? sizesChipsHtml : `<div class="py-dish-price money">${fmtARS(p.precio)}</div>`;
      const sectorClosed = isGuestMode && localCfg.loaded && isAnySectorOpenNow() && !canGuestOrderProd(p);
      if (isGuestMode) {
        const fabHtml = sectorClosed
          ? `<span class="py-closed-pill">Cerrado</span>`
          : inCartQty > 0
            ? `<span class="py-fab-qty"><span class="dish-quick-del" data-quick-del="${esc(p.id)}" title="Quitar del carrito">✕</span><strong>${inCartQty}</strong></span>`
            : `<span class="py-fab-add" aria-hidden="true">+</span>`;
        if (bucket === "comida" || bucket === "postre") {
          return `<button type="button" class="dish-card py-row ${sectorClosed ? "no-price" : ""} ${inCartQty > 0 ? "in-cart" : ""}" data-add-prod="${esc(p.id)}">
            <div class="py-row-info">
              <div class="py-dish-name">${esc(p.nombre)}</div>
              ${descHtml}
              ${stockTag}
              ${priceDisplayHtml}
              ${catHtml}
            </div>
            <div class="py-row-media">
              <img src="${esc(imgSrc)}" alt="${esc(p.nombre)}" loading="lazy" onerror="this.src='/img/no-image.svg'" />
              ${fabHtml}
            </div>
          </button>`;
        }
        const sThumb = p.imagen_url
          ? `<img class="py-compact-thumb" src="${esc(p.imagen_url)}" alt="${esc(p.nombre)}" loading="lazy" onerror="this.style.display='none'" />`
          : "";
        return `<button type="button" class="dish-card py-compact barra ${sectorClosed ? "no-price" : ""} ${inCartQty > 0 ? "in-cart" : ""}" data-add-prod="${esc(p.id)}">
          ${sThumb}
          <div class="py-compact-info">
            <div class="py-dish-name">${esc(p.nombre)}</div>
            ${descHtml}
            ${stockTag}
            ${catHtml}
          </div>
          <div class="py-compact-right">
            <span class="py-dish-price money">${fmtARS(p.precio)}</span>
            ${fabHtml}
          </div>
        </button>`;
      }
      return `<button type="button" class="dish-card ${isBarra ? "barra" : ""} ${sectorClosed ? "no-price" : ""} ${inCartQty > 0 ? "in-cart" : ""}" data-add-prod="${esc(p.id)}">
        ${imgHtml}
        <div class="dish-name">${esc(p.nombre)}</div>
        ${descHtml}
        ${stockTag}
        <div class="dish-foot">
          <span class="dish-price money">${fmtARS(p.precio)}</span>
          ${sectorClosed
            ? `<span class="dish-no-price">Cerrado</span>`
            : inCartQty > 0
              ? `<span class="dish-foot-acts">${isGuestMode ? `<span class="dish-quick-del" data-quick-del="${esc(p.id)}" title="Quitar del carrito">✕</span>` : ""}<span class="dish-qty-badge">${inCartQty}</span></span>`
              : `<span class="dish-add-icon" aria-hidden="true">+</span>`}
        </div>
        ${catHtml}
      </button>`;
    };

    const guestVarGroupsMap = new Map();
    const buildGuestGroupedList = (prodsArr, catObj) => {
      if (!isGuestMode || !prodsArr.length) return { groups: [], singles: prodsArr };
      const cn = (catObj?.nombre || "").toLowerCase();
      const isTirada = cn.includes("tirada");
      const isLatas = cn.includes("lata");
      const isMila = cn.includes("milanesa");
      const isBrandBeb = /cerveza|coca|seven|agua|jugo/.test(cn) && !isTirada && !cn.includes("sin alcohol");
      if (!isTirada && !isLatas && !isMila && !isBrandBeb) return { groups: [], singles: prodsArr };
      const buckets = new Map();
      const pushTo = (key, title, varLbl, p) => {
        if (!buckets.has(key)) buckets.set(key, { key, title, items: [] });
        buckets.get(key).items.push({ prod: p, varLbl });
      };
      if (isMila) {
        prodsArr.forEach((p) => {
          const n = String(p.nombre || "").trim();
          const mm = /^(.*?)\s*\((carne|pollo)\)\s*$/i.exec(n);
          if (mm) {
            const base = mm[1].trim();
            const tipo = mm[2].charAt(0).toUpperCase() + mm[2].slice(1).toLowerCase();
            pushTo(`mila_${base.toLowerCase()}_${catObj.id}`, base, tipo, p);
          } else {
            pushTo(`single_${p.id}`, n, n, p);
          }
        });
      } else if (isTirada) {
        prodsArr.forEach((p) => {
          const n = String(p.nombre || "");
          if (/pinta/i.test(n)) pushTo(`tirada_pinta_${catObj.id}`, "Pinta", n.replace(/\s*\(pinta\)/i, "").trim(), p);
          else if (/litro|1\s*lt/i.test(n)) pushTo(`tirada_litro_${catObj.id}`, "Botella 1 lt", n.replace(/\s*\(botella\s*1\s*lt\)/i, "").trim(), p);
          else pushTo(`single_${p.id}`, n, n, p);
        });
      } else if (isLatas) {
        prodsArr.forEach((p) => {
          const n = String(p.nombre || "").trim();
          const m = /^Lata\s+([A-Za-zÁÉÍÓÚáéíóúñÑ0-9]+)(.*)$/i.exec(n);
          if (m) {
            const brand = m[1];
            const rest = m[2].replace(/^\s*[-–·]?\s*/, "").trim() || "Común";
            pushTo(`lata_${brand.toLowerCase()}_${catObj.id}`, brand, rest, p);
          } else {
            pushTo(`single_${p.id}`, n, n, p);
          }
        });
      } else {
        prodsArr.forEach((p) => {
          const n = String(p.nombre || "").trim();
          const mc = /^(Coca Cola Zero|Coca Cola|Fanta|Sprite|Seven Up|Agua Saborizada Placer|Placer|Agua|Heineken|Stella|Brahma|Corona)\b(.*)$/i.exec(n);
          if (mc) {
            const brand = mc[1];
            const rest = mc[2].replace(/^\s*[-–·]?\s*/, "").trim() || "Común";
            pushTo(`beb_${brand.toLowerCase()}_${catObj.id}`, brand, rest, p);
          } else {
            pushTo(`single_${p.id}`, n, n, p);
          }
        });
      }
      const groups = [];
      const singles = [];
      buckets.forEach((b) => {
        if (b.items.length >= 2) {
          guestVarGroupsMap.set(b.key, b);
          groups.push(b);
        } else {
          singles.push(b.items[0].prod);
        }
      });
      return { groups, singles };
    };
    const renderGuestGroupCard = (grp) => {
      const varNames = grp.items.map((x) => x.varLbl).join(" · ");
      const prices = grp.items.map((x) => Number(x.prod.precio || 0)).filter((v) => v > 0);
      const minP = prices.length ? Math.min(...prices) : 0;
      const maxP = prices.length ? Math.max(...prices) : 0;
      const showPrices = localCfg.ocultar_precios !== true;
      const priceHtml = !showPrices
        ? ""
        : prices.length
          ? `<span class="py-dish-price money">${minP === maxP ? fmtARS(minP) : `Desde ${fmtARS(minP)}`}</span>`
          : `<span class="dish-no-price">No disponible</span>`;
      const inCartSum = grp.items.reduce((s, x) => s + cart.filter((c) => c.producto_id === x.prod.id).reduce((cs, c) => cs + Number(c.cantidad || 0), 0), 0);
      if (grp.key.startsWith("mila_")) {
        const firstP = grp.items[0].prod;
        const mImg = firstP.imagen_url || "/img/cat-milanesas.webp";
        const mDesc = String(firstP.descripcion || "").replace(/^Milanesa de (carne|pollo),?\s*/i, "").trim();
        const mDescCap = mDesc ? mDesc.charAt(0).toUpperCase() + mDesc.slice(1) : "";
        const fabHtml = inCartSum > 0 ? `<span class="py-fab-qty"><strong>${inCartSum}</strong></span>` : `<span class="py-fab-add" aria-hidden="true">+</span>`;
        return `<button type="button" class="dish-card py-row ${inCartSum > 0 ? "in-cart" : ""}" data-open-vargroup="${esc(grp.key)}">
          <div class="py-row-info">
            <div class="py-dish-name">${esc(grp.title)}</div>
            ${mDescCap ? `<div class="dish-desc">${esc(mDescCap)}</div>` : ""}
            <div class="dish-desc" style="font-size:0.76rem;color:#475569;font-weight:700">${esc(varNames)} · 1, 2 o 4 personas</div>
            ${priceHtml}
          </div>
          <div class="py-row-media">
            <img src="${esc(mImg)}" alt="${esc(grp.title)}" loading="lazy" onerror="this.src='/img/cat-milanesas.webp'" />
            ${fabHtml}
          </div>
        </button>`;
      }
      const grpImg = grp.items.find((x) => x.prod?.imagen_url)?.prod.imagen_url || "";
      const grpThumbHtml = grpImg ? `<img class="py-compact-thumb" src="${esc(grpImg)}" alt="${esc(grp.title)}" loading="lazy" onerror="this.style.display='none'" />` : "";
      const badge = inCartSum > 0 ? `<span class="py-var-badge">${inCartSum}</span>` : `<span class="py-var-chev">›</span>`;
      return `<button type="button" class="dish-card py-compact barra ${grpImg ? "has-thumb" : ""} ${inCartSum > 0 ? "in-cart" : ""}" data-open-vargroup="${esc(grp.key)}">
        ${grpThumbHtml}
        <div class="py-compact-info">
          <div class="py-dish-name">${esc(grp.title)}</div>
          <div class="dish-desc" style="font-size:0.79rem;color:#6B7280;margin-top:2px">${esc(varNames)}</div>
        </div>
        <div class="py-compact-right">
          ${priceHtml}
          ${badge}
        </div>
      </button>`;
    };
    const renderGuestCatItemsHtml = (prodsArr, catObj, cls) => {
      if (!isGuestMode || q) return { html: `<div class="${cls}">${prodsArr.map(renderDishCard).join("")}</div>`, count: prodsArr.length };
      const { groups, singles } = buildGuestGroupedList(prodsArr, catObj);
      if (!groups.length) return { html: `<div class="${cls}">${prodsArr.map(renderDishCard).join("")}</div>`, count: prodsArr.length };
      return {
        html: `<div class="${cls}">${groups.map(renderGuestGroupCard).join("")}${singles.map(renderDishCard).join("")}</div>`,
        count: groups.length + singles.length,
      };
    };

    const renderGuestHeladoFlavorsHtml = (catNombre) => {
      if (!isGuestMode || q || !/^potes$/i.test((catNombre || "").trim())) return "";
      const activeSabores =
        state.heladoSabores && state.heladoSabores.length
          ? state.heladoSabores.filter((s) => s.disponible !== false).map((s) => s.nombre)
          : HELADO_SABORES;
      if (!activeSabores.length) return "";
      return `<details class="hel-flavors-card">
        <summary class="hel-flavors-head">
          <span class="hel-flavors-title"><span class="hel-flavors-caret" aria-hidden="true">▸</span> Ver sabores disponibles</span>
          <span class="pill">${activeSabores.length}</span>
        </summary>
        <div class="hel-flavors-grid">
          ${activeSabores.map((s) => `<span class="hel-flavor-chip">${esc(s)}</span>`).join("")}
        </div>
      </details>`;
    };

    const renderTopSection = (c) => {
      const subs = getSubCats(c.id);
      const directItems = list.filter((p) => p.categoria_id === c.id);
      const subBlocks = subs.map((s) => ({ sub: s, items: list.filter((p) => p.categoria_id === s.id) })).filter((b) => b.items.length > 0);
      const totalItems = directItems.length + subBlocks.reduce((sum, b) => sum + b.items.length, 0);
      if (!totalItems) return "";
      const gridCls = isGuestMode ? "menu-grid py-list" : "menu-grid";

      let bodyHtml = "";
      let visibleTotal = 0;
      if (directItems.length) {
        const res = renderGuestCatItemsHtml(directItems, c, gridCls);
        bodyHtml += res.html;
        visibleTotal += res.count;
      }
      subBlocks.forEach((b) => {
        const subCls = isGuestMode ? "menu-grid py-list" : "menu-grid";
        const res = renderGuestCatItemsHtml(b.items, b.sub, subCls);
        visibleTotal += res.count;
        bodyHtml += `<div class="menu-subcat-section" id="sec-${esc(b.sub.id)}">
          <div class="menu-subcat-head"><span>${esc(b.sub.nombre)}</span><span class="pill">${res.count}</span></div>
          ${res.html}
          ${renderGuestHeladoFlavorsHtml(b.sub.nombre)}
        </div>`;
      });

      return `<div class="menu-cat-section" id="sec-${esc(c.id)}">
        <div class="menu-cat-head ${c.destino === "barra" ? "barra" : ""}">
          <span>${esc(c.nombre)}</span>
          <span class="pill">${visibleTotal}</span>
        </div>
        ${bodyHtml}
      </div>`;
    };

    const grid = document.getElementById("pos-menu-grid");
    const subChipsEl = document.getElementById("pos-sub-chips");
    if (!list.length) {
      if (subChipsEl) {
        subChipsEl.hidden = true;
        subChipsEl.innerHTML = "";
      }
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">No hay platos para mostrar.</div>`;
    } else if (!q) {
      const targetCatsAll =
        catFilter === "__bebidas__"
          ? drinkTopCats
          : catFilter === "__postres__"
            ? postreTopCats
            : catFilter === "__comidas__"
              ? otherTopCats
              : catFilter
                ? topCats.filter((c) => c.id === catFilter)
                : topCats;

      const subFilterItems = [];
      if (isGuestMode && (catFilter === "__comidas__" || catFilter === "__bebidas__" || catFilter === "__postres__")) {
        targetCatsAll.forEach((dc) => {
          const subs = getSubCats(dc.id).filter((s) => list.some((p) => p.categoria_id === s.id));
          if (subs.length) {
            subs.forEach((s) => subFilterItems.push({ id: s.id, label: s.nombre }));
          } else if (list.some((p) => p.categoria_id === dc.id)) {
            subFilterItems.push({ id: dc.id, label: dc.nombre });
          }
        });
      }
      if (subFilter && !subFilterItems.some((x) => x.id === subFilter)) {
        subFilter = "";
        setActiveSubCatFilter(subFilter);
      }
      if (subChipsEl) {
        if (isGuestMode && subFilterItems.length > 1) {
          subChipsEl.hidden = false;
          subChipsEl.className = "beb-anchor-bar py-filter-bar";
          subChipsEl.innerHTML =
            `<button type="button" class="beb-anchor-chip ${subFilter === "" ? "active" : ""}" data-sub-filter="">Todas</button>` +
            subFilterItems.map((a) => `<button type="button" class="beb-anchor-chip ${subFilter === a.id ? "active" : ""}" data-sub-filter="${esc(a.id)}">${esc(a.label)}</button>`).join("");
        } else {
          subChipsEl.hidden = true;
          subChipsEl.innerHTML = "";
        }
      }

      const targetCats = isGuestMode && subFilter
        ? targetCatsAll.filter((c) => c.id === subFilter || getSubCats(c.id).some((s) => s.id === subFilter))
        : targetCatsAll;

      let html = "";
      if (isGuestMode && subFilter) {
        const subObj = state.categorias.find((c) => c.id === subFilter);
        const subProds = list.filter((p) => p.categoria_id === subFilter || getSubCats(subFilter).some((s) => s.id === p.categoria_id));
        if (subObj && subProds.length) {
          const res = renderGuestCatItemsHtml(subProds, subObj, "menu-grid py-list");
          html = `<div class="menu-cat-section" id="sec-${esc(subObj.id)}">
            <div class="menu-cat-head ${subObj.destino === "barra" ? "barra" : ""}">
              <span>${esc(subObj.nombre)}</span>
              <span class="pill">${res.count}</span>
            </div>
            ${res.html}
            ${renderGuestHeladoFlavorsHtml(subObj.nombre)}
          </div>`;
        }
      } else {
        html = targetCats.map(renderTopSection).filter(Boolean).join("");
      }
      if (!catFilter) {
        const uncat = list.filter((p) => !state.categorias.some((c) => c.id === p.categoria_id));
        if (uncat.length) {
          html += `<div class="menu-cat-section">
            <div class="menu-cat-head"><span>Sin categoría</span><span class="pill">${uncat.length}</span></div>
            <div class="menu-grid">${uncat.map(renderDishCard).join("")}</div>
          </div>`;
        }
      }
      grid.innerHTML = html || `<div class="empty-state" style="grid-column:1/-1">No hay platos para mostrar.</div>`;
    } else {
      if (subChipsEl) {
        subChipsEl.hidden = true;
        subChipsEl.innerHTML = "";
      }
      grid.innerHTML = list.map(renderDishCard).join("");
    }
    window.__lastVarGroups = guestVarGroupsMap;
    const stWrap = document.querySelector(".sticky-top-wrap");
    if (stWrap) document.documentElement.style.setProperty("--sticky-top-h", `${Math.ceil(stWrap.getBoundingClientRect().height)}px`);

    renderCart();
  };

  return { renderPos };
})();
