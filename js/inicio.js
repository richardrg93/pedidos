/**
 * Módulo de la pantalla Inicio (Cliente)
 * Arte-Sano — Pedidos y Comandas
 * Se carga antes de /app.js y se incluye en el caché offline de /sw.js.
 */
window.AS_INICIO = (() => {
  "use strict";

  const renderInicio = ({
    state,
    localCfg,
    isGuestMode,
    guestBrowseOnly,
    isAnySectorOpenNow,
    isHeladosOpenNow,
    isBodegonOpenNow,
    fmtOpenStatusLabel,
    isStockOut,
    catNameOf,
    canGuestOrderProd,
    fmtARS,
    esc,
    getLocalWa,
    fmtWaDisplay,
  }) => {
    const el = document.getElementById("view-inicio");
    if (!el) return;
    const isLoadingCfg = isGuestMode && !localCfg.loaded;
    const anyOpenNow = isAnySectorOpenNow();
    const anyDelivery = localCfg.envios_activos !== false || localCfg.retiros_activos !== false;
    const statusCls = isLoadingCfg ? "" : anyOpenNow && anyDelivery ? "open" : "closed";
    const statusTxt = isLoadingCfg
      ? "⏳ Verificando horario…"
      : !anyOpenNow
        ? "🔴 Cerrado ahora · Podés ver la carta"
        : !anyDelivery
          ? "⏸️ Envíos y retiros pausados · Solo carta"
          : fmtOpenStatusLabel();

    const avail = state.productos.filter((p) => p.disponible && !isStockOut(p) && Number(p.precio) > 0);
    const platoDiaCat = state.categorias.find((c) => /^plato del d[ií]a$/i.test((c.nombre || "").trim()));
    const dailyList = platoDiaCat ? avail.filter((p) => p.categoria_id === platoDiaCat.id) : [];
    const daily = dailyList.length === 1 ? dailyList[0] : null;
    const featTargets = [
      (p) => /^arte-nesa$/i.test((p.nombre || "").trim()),
      (p) => /^combo reyna burguer/i.test((p.nombre || "").trim()),
      (p) => /^arte-sano$/i.test((p.nombre || "").trim()) && /pizza/i.test(catNameOf(p.categoria_id)),
      (p) => /^papas arte-sano$/i.test((p.nombre || "").trim()),
    ];
    const featured = [];
    featTargets.forEach((fn) => {
      const f = avail.find((p) => fn(p) && !featured.includes(p) && !dailyList.includes(p));
      if (f) featured.push(f);
    });

    const heladosOnlyIni = isGuestMode && isHeladosOpenNow() && !isBodegonOpenNow() && localCfg.bebidas_abierto === false;
    const bebPostresOnlyIni = isGuestMode && !isBodegonOpenNow() && isHeladosOpenNow() && localCfg.bebidas_abierto !== false;
    const soloBodegonIni = isGuestMode && isBodegonOpenNow() && !isHeladosOpenNow();
    const catImgs = heladosOnlyIni
      ? [{ key: "helado", label: "Helados y Postres", img: "/img/helado-kilo.jpg" }]
      : bebPostresOnlyIni
        ? [
            { key: "helado", label: "Helados y Postres", img: "/img/helado-kilo.jpg" },
            { key: "bebida", label: "Bebidas", img: "/img/cat-bebidas.jpg" },
          ]
        : soloBodegonIni
          ? [
              { key: "comida", label: "Comidas", img: "/img/cat-pizzas.webp" },
              { key: "bebida", label: "Bebidas", img: "/img/cat-bebidas.jpg" },
            ]
          : [
              { key: "comida", label: "Comidas", img: "/img/cat-pizzas.webp" },
              { key: "helado", label: "Helados y Postres", img: "/img/helado-kilo.jpg" },
              { key: "bebida", label: "Bebidas", img: "/img/cat-bebidas.jpg" },
            ];
    const prodImgFor = (p) => {
      if (p.imagen_url) return p.imagen_url;
      const cat = state.categorias.find((c) => c.id === p.categoria_id);
      const catName = (cat?.nombre || "").toLowerCase();
      if (/plato del d[ií]a/.test(catName)) return "/img/cat-milanesas.webp";
      const cname = (catName + " " + (p.nombre || "")).toLowerCase();
      if (cname.includes("reyna") || cname.includes("reina")) return "/img/reyna-burguer.jpg";
      if (cname.includes("pizza")) return "/img/cat-pizzas.webp";
      if (cname.includes("milanesa") || cname.includes("arte-nesa") || cname.includes("arte-pollo")) return "/img/cat-milanesas.webp";
      if (cname.includes("hamburg")) return "/img/cat-hamburguesas.webp";
      if (cname.includes("papa")) return "/img/cat-papas.jpg";
      if (cname.includes("empanada")) return "/img/cat-empanadas.webp";
      if (cname.includes("1/4") || cname.includes("cuarto")) return "/img/helado-cuarto.jpg";
      if (cname.includes("1/2") || cname.includes("medio")) return "/img/helado-medio.jpg";
      if (cname.includes("helado") || cname.includes("1kg") || cname.includes("kilo")) return "/img/helado-kilo.jpg";
      return "/img/no-image.svg";
    };

    const days = [
      ["1", "Lun"], ["2", "Mar"], ["3", "Mié"], ["4", "Jue"],
      ["5", "Vie"], ["6", "Sáb"], ["0", "Dom"],
    ];
    const hrs = localCfg.horarios || {};
    const fmtDay = (k, lbl) => {
      const d = hrs[k];
      if (!d || d.activo === false) return `<div><strong>${lbl}:</strong> Cerrado</div>`;
      const s1 = d.t1_ini && d.t1_fin ? `${d.t1_ini}–${d.t1_fin}` : "";
      const s2 = d.t2_ini && d.t2_fin ? `${d.t2_ini}–${d.t2_fin}` : "";
      const txt = [s1, s2].filter(Boolean).join(" y ") || "Cerrado";
      return `<div><strong>${lbl}:</strong> ${esc(txt)}</div>`;
    };
    const logoSvg = `<img src="/img/logo-artesano-blanco.png?v=275" alt="Arte-Sano Bodegón" style="width:100%;max-width:290px;height:auto;display:block;margin:0 auto;filter:drop-shadow(0 2px 10px rgba(0,0,0,0.45))" />`;

    const dailyHtml = dailyList.length > 1
      ? `<section>
          <div class="ini-sec-head"><h2 class="ini-sec-title">Plato del día</h2></div>
          <div class="ini-daily-card" data-open-plato-dia="1">
            <img src="${esc(prodImgFor(dailyList[0]))}" alt="Plato del día" class="ini-daily-img" />
            <div class="ini-daily-body">
              <span class="ini-daily-tag">⭐ ${dailyList.length} opciones hoy</span>
              <div class="ini-daily-name">Elegí tu Plato del día</div>
              <div class="ini-daily-desc">${esc(dailyList.map((x) => x.nombre).join(" · "))}</div>
              <div class="ini-daily-foot" style="gap:8px;flex-wrap:wrap">
                <span class="ini-daily-price money">Desde ${fmtARS(Math.min(...dailyList.map((x) => Number(x.precio || 0))))}</span>
                <span style="font-size:0.76rem;font-weight:800;color:#FFFFFF;background:rgba(255,255,255,0.16);padding:4px 10px;border-radius:999px;white-space:nowrap">Elegir opción ›</span>
              </div>
            </div>
          </div>
        </section>`
      : daily
      ? `<section>
          <div class="ini-sec-head"><h2 class="ini-sec-title">Plato del día</h2></div>
          <div class="ini-daily-card" data-ini-add="${esc(daily.id)}">
            <img src="${esc(prodImgFor(daily))}" alt="${esc(daily.nombre)}" class="ini-daily-img" />
            <div class="ini-daily-body">
              <span class="ini-daily-tag">⭐ Recomendado hoy</span>
              <div class="ini-daily-name">${esc(daily.nombre)}</div>
              ${daily.descripcion ? `<div class="ini-daily-desc">${esc(daily.descripcion)}</div>` : ""}
              <div class="ini-daily-foot">
                <span class="ini-daily-price money">${fmtARS(daily.precio)}</span>
                <span style="font-size:0.78rem;font-weight:800;color:#FFFFFF">${anyOpenNow && anyDelivery && !guestBrowseOnly && canGuestOrderProd(daily) ? "+ Agregar al pedido" : "Ver en carta ›"}</span>
              </div>
            </div>
          </div>
        </section>`
      : "";

    const featHtml = featured.length
      ? `<section>
          <div class="ini-sec-head">
            <h2 class="ini-sec-title">Los más pedidos</h2>
            <button type="button" class="ini-link-btn" data-ini-go="pos">Ver toda la carta ›</button>
          </div>
          <div class="ini-feat-grid">
            ${featured.map((p) => `<div class="ini-feat-card" data-ini-add="${esc(p.id)}">
              <img src="${esc(prodImgFor(p))}" alt="${esc(p.nombre)}" class="ini-feat-img" />
              <div class="ini-feat-body">
                <div class="ini-feat-name">${esc(p.nombre)}</div>
                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:auto">
                  <div class="ini-feat-price money">${fmtARS(p.precio)}</div>
                  ${anyOpenNow && anyDelivery && !guestBrowseOnly && canGuestOrderProd(p) ? `<span aria-label="Agregar al pedido" style="width:30px;height:30px;border-radius:999px;background:#E86A17;color:#FFFFFF;display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:1rem">+</span>` : ""}
                </div>
              </div>
            </div>`).join("")}
          </div>
        </section>`
      : "";

    const mapsUrl = "https://maps.app.goo.gl/aR9zEL83Tdezj7yF7";
    el.innerHTML = `<div class="ini-wrap">
      <div class="ini-hero">
        <div class="ini-hero-in">
          <div class="ini-logo-box">${logoSvg}</div>
          ${statusTxt ? `<span class="ini-status-pill ${statusCls}">${statusTxt}</span>` : ""}
          <p class="ini-hero-sub">Cocina casera y abundante. Pedí para retirar, envío a domicilio o mirá la carta en el local.</p>
          ${localCfg.mostrar_btns_inicio === true ? (() => {
            const envOnIni = localCfg.envios_activos !== false;
            const retOnIni = localCfg.retiros_activos !== false;
            const onlineOkIni = !isLoadingCfg && anyOpenNow && anyDelivery;
            const iniTakeLbl = envOnIni && retOnIni ? "Retiro / Envío" : envOnIni ? "Envío" : "Retiro";
            return `<div class="ini-hero-btns">
              ${onlineOkIni ? `<button type="button" class="ini-btn-main" id="btn-ini-pedir">${iniTakeLbl}</button>` : ""}
              <button type="button" class="ini-btn-ghost" id="btn-ini-carta">Ver carta (Comer aquí)</button>
            </div>`;
          })() : ""}
        </div>
      </div>

      <section>
        <div class="ini-sec-head">
          <h2 class="ini-sec-title">Explorá la carta</h2>
          <button type="button" class="ini-link-btn" data-ini-go="pos">Ver todo ›</button>
        </div>
        <div class="ini-cats-grid" style="grid-template-columns:repeat(${catImgs.length},minmax(0,1fr))">
          ${catImgs.map((c) => `<button type="button" class="ini-cat-tile" data-ini-cat="${esc(c.key)}" aria-label="Ver ${esc(c.label)}">
            <img src="${esc(c.img)}" alt="${esc(c.label)}" />
            <span>${esc(c.label)}</span>
          </button>`).join("")}
        </div>
      </section>

      ${heladosOnlyIni || bebPostresOnlyIni ? "" : dailyHtml}
      ${localCfg.mostrar_mas_pedidos_inicio === true && !heladosOnlyIni && !bebPostresOnlyIni ? featHtml : ""}

      ${localCfg.mostrar_combos_inicio === true && !heladosOnlyIni && !bebPostresOnlyIni ? (() => {
        const comboCat = state.categorias.find((c) => /^combos?$/i.test((c.nombre || "").trim()));
        const combosList = comboCat ? avail.filter((p) => p.categoria_id === comboCat.id) : [];
        if (!combosList.length) return "";
        return `<section>
          <div class="ini-sec-head"><h2 class="ini-sec-title">Combos</h2></div>
          <div class="ini-feat-grid">
            ${combosList.map((p) => `<div class="ini-feat-card" data-ini-add="${esc(p.id)}" style="cursor:pointer">
              <img src="${esc(prodImgFor(p))}" alt="${esc(p.nombre)}" class="ini-feat-img" />
              <div class="ini-feat-body">
                <div class="ini-feat-name">${esc(p.nombre)}</div>
                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:auto">
                  <div class="ini-feat-price money">${fmtARS(p.precio)}</div>
                  ${anyOpenNow && anyDelivery && !guestBrowseOnly && canGuestOrderProd(p) ? `<button type="button" aria-label="Agregar ${esc(p.nombre)}" style="border:0;cursor:pointer;width:30px;height:30px;border-radius:999px;background:#E86A17;color:#FFFFFF;display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:1rem">+</button>` : ""}
                </div>
              </div>
            </div>`).join("")}
          </div>
        </section>`;
      })() : ""}

      <section>
        <div class="ini-sec-head"><h2 class="ini-sec-title">Dónde estamos</h2></div>
        <div class="ini-info-card">
          <div class="ini-info-row">
            <span class="ini-info-ico">📍</span>
            <div>
              <div class="ini-info-lbl">Dirección</div>
              <div class="ini-info-val">5 esquina 10 62, Castilla, Prov. de Buenos Aires</div>
            </div>
          </div>
          <div class="ini-info-row">
            <span class="ini-info-ico">🕒</span>
            <div style="flex:1;min-width:0">
              <div class="ini-info-lbl">Horarios de atención</div>
              <div class="ini-horarios-list">${days.map(([k, l]) => fmtDay(k, l)).join("")}</div>
            </div>
          </div>
          <div class="ini-info-row">
            <span class="ini-info-ico">📱</span>
            <div>
              <div class="ini-info-lbl">WhatsApp</div>
              <div class="ini-info-val"><a href="https://wa.me/${getLocalWa()}" target="_blank" rel="noopener" style="color:inherit;text-decoration:none;font-weight:800">${esc(fmtWaDisplay(getLocalWa()))}</a></div>
            </div>
          </div>
          <div class="ini-info-actions">
            <a href="https://wa.me/${getLocalWa()}" target="_blank" rel="noopener" class="ini-social-btn wa">WhatsApp</a>
            <a href="https://www.instagram.com/artesanobodegon" target="_blank" rel="noopener" class="ini-social-btn ig">Instagram</a>
            <a href="${mapsUrl}" target="_blank" rel="noopener" class="ini-social-btn">Cómo llegar</a>
          </div>
        </div>
      </section>
    </div>`;
  };

  return { renderInicio };
})();
