/**
 * Arte-Sano — Pedidos y Comandas (Synaux Studio)
 * -------------------------------------------------------------------------
 * Dos PWAs sobre el mismo código:
 *   - Cliente (`/` | `/helados` | `/mesa/:mesa` | `?seguir=...`): tema naranja (#E86A17)
 *   - Local (`/admin` | `/login` | `/local`): tema turquesa (#2496A7)
 *
 * Mapa rápido de secciones:
 *   1. Configuración, rutas y estado del local (horarios, Bodegón vs Helados)
 *   2. Borrador de carrito, stock y helpers generales (moneda, fecha, confirm)
 *   3. Usuarios, permisos y sincronización con Supabase (loadFromCloud)
 *   4. Categorías, comandas por tanda y POS / Carta (Cliente y Local)
 *   5. Carrito, Cocina (Comandas), Cuentas y seguimiento en vivo
 *   6. Carta ABM, Stock, Sabores de helado, Resumen, Cajas y Balance
 *   7. Inicio (Cliente), Reservas de mesas y Respaldos (Supabase)
 *   8. Navegación, roles, eventos globales y modales
 *   9. Ajustes del local, QR, mantenimiento admin y API pública de Cliente
 *  10. Inicialización (tema, fuente, modal de bienvenida y estado offline)
 */
(() => {
  "use strict";

  // -----------------------------------------------------------------------
  // 1. CONFIGURACIÓN, RUTAS Y PERSISTENCIA LOCAL
  // -----------------------------------------------------------------------
  const STORAGE_KEY = "synaux_pedidos_state_v1";
  const LOCAL_WA = "5492324474786"; // WhatsApp por defecto del local (formato internacional sin +)
  const ADMIN_EMAIL = "ricardogarci4@gmail.com";
  // Registro público para clientes nuevos: se conserva el código y queda deshabilitado hasta ampliar Supabase
  const CLIENT_SIGNUP_ENABLED = false;
  const ROLE_KEY = "synaux_pedidos_role_v1";
  const STAFF_KEY = "synaux_pedidos_staff_v1";
  const SOUND_KEY = "synaux_pedidos_sound_v1";
  const MY_ORDERS_KEY = "synaux_pedidos_my_orders_v1";
  const MY_HORAS_KEY = "synaux_pedidos_my_horas_v1";
  const loadMyHoras = () => {
    try { return JSON.parse(localStorage.getItem(MY_HORAS_KEY) || "{}") || {}; } catch (_) { return {}; }
  };
  const saveMyHoras = (obj) => {
    try { localStorage.setItem(MY_HORAS_KEY, JSON.stringify(obj)); } catch (_) {}
  };
  let myGuestHoras = loadMyHoras();
  const URL_PARAMS = new URLSearchParams(window.location.search);
  const PATH_NAME = window.location.pathname.replace(/\/+$/, "") || "/";
  const MESA_MATCH = PATH_NAME.match(/^\/mesa\/([^/]+)$/i);
  const IS_STAFF_ROUTE = /^\/(admin|login|local)$/i.test(PATH_NAME) || URL_PARAMS.get("admin") === "1";
  const FOLLOW_ID = (URL_PARAMS.get("seguir") || "").trim();
  const FOLLOW_TOKEN = (URL_PARAMS.get("t") || "").trim();
  const IS_HELADOS_ROUTE = /^\/helados$/i.test(PATH_NAME) || /^helados?$/i.test(URL_PARAMS.get("cat") || "");
  const IS_GUEST_MODE = !IS_STAFF_ROUTE && (Boolean(FOLLOW_ID && FOLLOW_TOKEN) || URL_PARAMS.get("cliente") === "1" || PATH_NAME === "/" || PATH_NAME === "/pedir" || IS_HELADOS_ROUTE || Boolean(MESA_MATCH) || PATH_NAME === "/index.html");
  const URL_MESA = decodeURIComponent(MESA_MATCH ? MESA_MATCH[1] : (URL_PARAMS.get("mesa") || "")).trim();
  const loadMyOrders = () => {
    try { return JSON.parse(localStorage.getItem(MY_ORDERS_KEY) || "[]") || []; } catch (_) { return []; }
  };
  const saveMyOrders = (arr) => {
    try { localStorage.setItem(MY_ORDERS_KEY, JSON.stringify(arr)); } catch (_) {}
  };
  let myGuestOrders = loadMyOrders();
  let myGuestData = [];
  const DEFAULT_DAY_HORARIO = { activo: true, t1_ini: "12:00", t1_fin: "14:00", t2_ini: "17:00", t2_fin: "02:00" };
  const makeDefaultHorarios = () => {
    const h = {};
    for (let i = 0; i < 7; i++) h[String(i)] = { ...DEFAULT_DAY_HORARIO };
    return h;
  };
  const DIAS_ORDER = [[1, "Lunes"], [2, "Martes"], [3, "Miércoles"], [4, "Jueves"], [5, "Viernes"], [6, "Sábado"], [0, "Domingo"]];
  let localCfg = { envios_activos: true, retiros_activos: true, modo_horario: "auto", horarios: makeDefaultHorarios(), caja_abierta: true, bodegon_abierto: true, helados_abierto: true, mostrar_btns_inicio: false, mostrar_combos_inicio: false, mostrar_mas_pedidos_inicio: false, ocultar_precios: false, mostrar_seguimiento: true, whatsapp_local: LOCAL_WA, loaded: !IS_GUEST_MODE };
  const getLocalWa = () => String(localCfg.whatsapp_local || LOCAL_WA).replace(/\D/g, "") || LOCAL_WA;
  const fmtWaDisplay = (raw) => {
    const d = String(raw || getLocalWa()).replace(/\D/g, "");
    const m = /^549(\d{2,4})(\d{6,8})$/.exec(d);
    if (m) {
      const rest = m[2];
      const p1 = rest.slice(0, rest.length - 4);
      const p2 = rest.slice(-4);
      return `+54 9 ${m[1]} ${p1}-${p2}`;
    }
    return d ? `+${d}` : "+54 9 2324 47-4786";
  };
  let guestBrowseOnly = false;

  const getArNowParts = () => {
    try {
      const fmt = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Argentina/Buenos_Aires",
        weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false,
      });
      const parts = Object.fromEntries(fmt.formatToParts(new Date()).map((x) => [x.type, x.value]));
      const dowMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
      const h = String(Number(parts.hour) % 24).padStart(2, "0");
      const m = String(Number(parts.minute)).padStart(2, "0");
      return { dow: dowMap[parts.weekday] ?? new Date().getDay(), hhmm: `${h}:${m}` };
    } catch (_) {
      const d = new Date();
      return { dow: d.getDay(), hhmm: `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` };
    }
  };
  // -----------------------------------------------------------------------
  // 2. HORARIOS, SECTORES (BODEGÓN vs HELADOS) Y CONFIGURACIÓN DEL LOCAL
  // -----------------------------------------------------------------------
  const getDayHorario = (dow) => ({ ...DEFAULT_DAY_HORARIO, ...(localCfg.horarios?.[String(dow)] || {}) });
  const isLocalOpenNow = () => {
    if (IS_GUEST_MODE && localCfg.caja_abierta === false) return false;
    if (!IS_GUEST_MODE && typeof getOpenCaja === "function" && !getOpenCaja()) return false;
    if (localCfg.modo_horario === "abierto") return true;
    if (localCfg.modo_horario === "cerrado") return false;
    const { dow, hhmm } = getArNowParts();
    const prevDow = (dow + 6) % 7;
    const td = getDayHorario(dow);
    if (td.activo) {
      if (td.t1_ini && td.t1_fin && ((td.t1_ini <= td.t1_fin && hhmm >= td.t1_ini && hhmm < td.t1_fin) || (td.t1_ini > td.t1_fin && hhmm >= td.t1_ini))) return true;
      if (td.t2_ini && td.t2_fin && ((td.t2_ini <= td.t2_fin && hhmm >= td.t2_ini && hhmm < td.t2_fin) || (td.t2_ini > td.t2_fin && hhmm >= td.t2_ini))) return true;
    }
    const pv = getDayHorario(prevDow);
    if (pv.activo) {
      if (pv.t1_ini && pv.t1_fin && pv.t1_ini > pv.t1_fin && hhmm < pv.t1_fin) return true;
      if (pv.t2_ini && pv.t2_fin && pv.t2_ini > pv.t2_fin && hhmm < pv.t2_fin) return true;
    }
    return false;
  };
  const fmtTodayScheduleText = () => {
    const { dow } = getArNowParts();
    const td = getDayHorario(dow);
    if (!td.activo) return "Hoy cerrado";
    const segs = [];
    if (td.t1_ini && td.t1_fin) segs.push(`${td.t1_ini}–${td.t1_fin}`);
    if (td.t2_ini && td.t2_fin) segs.push(`${td.t2_ini}–${td.t2_fin}`);
    return segs.length ? `Hoy: ${segs.join(" y ")} hs` : "Hoy cerrado";
  };
  const renderHorariosEditor = (force = false) => {
    const box = document.getElementById("cfg-horarios-list");
    if (!box) return;
    if (!force && (box.contains(document.activeElement) || box.dataset.dirty === "1")) return;
    box.innerHTML = DIAS_ORDER.map(([dow, label]) => {
      const d = getDayHorario(dow);
      return `<div class="horario-day-row ${d.activo ? "" : "off"}" data-hdow="${dow}">
        <label class="horario-day-lbl"><input type="checkbox" data-hf="activo" ${d.activo ? "checked" : ""} /><span>${label}</span></label>
        <div class="horario-pair"><input type="time" class="input" data-hf="t1_ini" value="${esc(d.t1_ini || "")}" /><span>a</span><input type="time" class="input" data-hf="t1_fin" value="${esc(d.t1_fin || "")}" /></div>
        <div class="horario-pair"><input type="time" class="input" data-hf="t2_ini" value="${esc(d.t2_ini || "")}" /><span>a</span><input type="time" class="input" data-hf="t2_fin" value="${esc(d.t2_fin || "")}" /></div>
      </div>`;
    }).join("");
  };
  const isHeladoProd = (p) => {
    if (!p) return false;
    const cat = state.categorias.find((c) => c.id === p.categoria_id);
    const parent = cat?.parent_id ? state.categorias.find((c) => c.id === cat.parent_id) : null;
    return /helado/i.test(cat?.nombre || "") || /helado/i.test(parent?.nombre || "") || /pote de helado|helado/i.test(p.nombre || "");
  };
  const isBodegonOpenNow = () => isLocalOpenNow() && localCfg.bodegon_abierto !== false;
  const isHeladosOpenNow = () => isLocalOpenNow() && localCfg.helados_abierto !== false;
  const isAnySectorOpenNow = () => isBodegonOpenNow() || isHeladosOpenNow();
  const canGuestOrderProd = (p) => (isHeladoProd(p) ? isHeladosOpenNow() : isBodegonOpenNow());
  const fmtOpenStatusLabel = () => {
    const b = isBodegonOpenNow();
    const h = isHeladosOpenNow();
    if (b && h) return "🟢 Abierto ahora · Retiro y Envío";
    if (!b && h) return "🟢 Helados abierto · Bodegón cerrado";
    if (b && !h) return "🟢 Bodegón abierto · Helados cerrado";
    return "🔴 Cerrado ahora · Podés ver la carta";
  };

  const syncLocalConfigUI = () => {
    const openNow = isLocalOpenNow();
    const bodOpen = isBodegonOpenNow();
    const helOpen = isHeladosOpenNow();
    const anyOpen = bodOpen || helOpen;
    const envOn = localCfg.envios_activos !== false;
    const retOn = localCfg.retiros_activos !== false;
    const pillTxt = bodOpen && helOpen ? "Todo abierto" : helOpen ? "Solo Helados" : bodOpen ? "Solo Bodegón" : "Cerrado";
    const pill = document.getElementById("cfg-open-pill");
    if (pill) {
      pill.textContent = localCfg.modo_horario === "auto" ? `${pillTxt} (Auto)` : pillTxt;
      pill.className = `pill ${anyOpen ? "ok" : "danger"}`;
    }
    const resQuickLocal = document.getElementById("res-quick-local");
    if (resQuickLocal) {
      const showQuick = anyOpen || Boolean(getOpenCaja());
      resQuickLocal.hidden = !showQuick;
      resQuickLocal.style.display = showQuick ? "flex" : "none";
    }
    const resPill = document.getElementById("res-local-pill");
    if (resPill) {
      if (!anyOpen) {
        resPill.textContent = "Solo carta";
        resPill.className = "pill danger";
      } else if (envOn && retOn) {
        resPill.textContent = "Online: Envíos y Retiros";
        resPill.className = "pill ok";
      } else if (envOn) {
        resPill.textContent = "Online: Solo Envíos";
        resPill.className = "pill ok";
      } else if (retOn) {
        resPill.textContent = "Online: Solo Retiros";
        resPill.className = "pill ok";
      } else {
        resPill.textContent = "Solo carta";
        resPill.className = "pill warn";
      }
    }
    const activeQuick = !anyOpen
      ? "cerrado"
      : (helOpen && !bodOpen)
        ? "helados"
        : "todo";
    document.querySelectorAll("[data-quick-mode]").forEach((b) => {
      if (b.dataset.quickMode === "auto") {
        b.classList.toggle("active", localCfg.modo_horario === "auto");
      } else {
        b.classList.toggle("active", b.dataset.quickMode === activeQuick);
      }
    });
    const btnEnv = document.getElementById("btn-toggle-envios");
    const lblEnv = document.getElementById("lbl-toggle-envios");
    if (btnEnv) btnEnv.classList.toggle("on", envOn);
    if (lblEnv) lblEnv.textContent = envOn ? "SÍ" : "NO";
    const btnRet = document.getElementById("btn-toggle-retiros");
    const lblRet = document.getElementById("lbl-toggle-retiros");
    if (btnRet) btnRet.classList.toggle("on", retOn);
    if (lblRet) lblRet.textContent = retOn ? "SÍ" : "NO";
    document.getElementById("cfg-del-grid")?.classList.toggle("is-closed", !anyOpen);
    const showNoDelWarn = anyOpen && !envOn && !retOn;
    const wCfg = document.getElementById("cfg-local-warn");
    const wRes = document.getElementById("res-local-warn");
    if (wCfg) wCfg.hidden = !showNoDelWarn;
    if (wRes) wRes.hidden = !showNoDelWarn;
    const resPauseDel = document.getElementById("res-btn-pause-del");
    if (resPauseDel) resPauseDel.hidden = !(anyOpen && (envOn || retOn));
    const cfgEnDel = document.getElementById("cfg-btn-enable-del");
    const cfgDisDel = document.getElementById("cfg-btn-disable-del");
    if (cfgEnDel) cfgEnDel.hidden = envOn && retOn;
    if (cfgDisDel) cfgDisDel.hidden = !envOn && !retOn;
    const btnsIniEl = document.getElementById("cfg-btns-inicio");
    const combosIniEl = document.getElementById("cfg-combos-inicio");
    const hidePrEl = document.getElementById("cfg-ocultar-precios");
    const segEl = document.getElementById("cfg-seguimiento");
    const waEl = document.getElementById("cfg-whatsapp");
    if (btnsIniEl) btnsIniEl.checked = localCfg.mostrar_btns_inicio === true;
    if (combosIniEl) combosIniEl.checked = localCfg.mostrar_combos_inicio === true;
    const masPedIniEl = document.getElementById("cfg-mas-pedidos-inicio");
    if (masPedIniEl) masPedIniEl.checked = localCfg.mostrar_mas_pedidos_inicio === true;
    if (hidePrEl) hidePrEl.checked = localCfg.ocultar_precios === true;
    if (segEl) segEl.checked = localCfg.mostrar_seguimiento !== false;
    if (waEl && document.activeElement !== waEl) waEl.value = fmtWaDisplay(getLocalWa());
    const autoBtn = document.getElementById("btn-mode-auto");
    if (autoBtn) {
      const dowKey = String(new Date().getDay());
      const dHoy = getDayHorario(dowKey);
      const t1 = dHoy.t1_ini && dHoy.t1_fin ? `${dHoy.t1_ini}–${dHoy.t1_fin}` : "";
      const t2 = dHoy.t2_ini && dHoy.t2_fin ? `${dHoy.t2_ini}–${dHoy.t2_fin}` : "";
      const hoyTxt = dHoy.activo ? ([t1, t2].filter(Boolean).join(" y ") || "Cerrado") : "Cerrado";
      const isAuto = localCfg.modo_horario === "auto";
      autoBtn.textContent = isAuto
        ? `🕒 Horario automático: ACTIVO (hoy ${hoyTxt})`
        : `🕒 Activar horario automático (hoy ${hoyTxt})`;
    }
    renderHorariosEditor();

    if (!IS_GUEST_MODE) return;
    document.body.classList.toggle("hide-prices", localCfg.ocultar_precios === true);
    document.body.classList.toggle("hide-seguimiento", localCfg.mostrar_seguimiento === false);
    const isLoadingCfg = IS_GUEST_MODE && !localCfg.loaded;
    const anyDelivery = localCfg.envios_activos !== false || localCfg.retiros_activos !== false;
    const blocked = guestBrowseOnly || isLoadingCfg || !anyOpen || !anyDelivery;
    document.body.classList.toggle("cliente-browse-only", blocked);
    const modeLbl = document.getElementById("top-mode-lbl");
    if (modeLbl) modeLbl.textContent = guestBrowseOnly ? "Comer aquí" : "Retiro / Envío";

    const banner = document.getElementById("local-status-banner");
    if (banner) {
      if (!IS_GUEST_MODE && typeof getOpenCaja === "function" && !getOpenCaja()) {
        banner.hidden = false;
        banner.className = "local-banner closed";
        banner.innerHTML = `<span>🔒 <strong>Caja cerrada</strong> — abrí la caja en Resumen para habilitar la carga de pedidos.</span>`;
      } else if (isLoadingCfg) {
        banner.hidden = true;
      } else if (!anyOpen) {
        banner.hidden = false;
        banner.className = "local-banner closed";
        banner.innerHTML = `<span>🔴 Local cerrado · ${esc(fmtTodayScheduleText())}</span>`;
      } else if (!bodOpen && helOpen) {
        banner.hidden = false;
        banner.className = "local-banner";
        banner.innerHTML = `<span>🍦 <strong>Helados abierto</strong> · Bodegón cerrado por el momento.</span>`;
      } else if (bodOpen && !helOpen) {
        banner.hidden = false;
        banner.className = "local-banner";
        banner.innerHTML = `<span>🍽️ <strong>Bodegón abierto</strong> · Helados cerrado por el momento.</span>`;
      } else if (!anyDelivery) {
        banner.hidden = true;
      } else if (guestBrowseOnly) {
        banner.hidden = false;
        banner.className = "local-banner";
        banner.innerHTML = `<span>🍽️ Modo <strong>Comer aquí</strong> — solo lectura.</span> <button type="button" class="btn btn-primary btn-sm" id="btn-banner-pedir" style="margin-left:auto;padding:4px 10px;font-size:0.78rem">Pedir online</button>`;
      } else {
        banner.hidden = true;
      }
    }

    // Mostrar/ocultar tabs Retiro / Envío según config del admin
    const retTab = document.querySelector('#cart-tipo-tabs [data-tipo="retiro"]');
    const envTab = document.querySelector('#cart-tipo-tabs [data-tipo="envio"]');
    if (retTab) retTab.hidden = localCfg.retiros_activos === false;
    if (envTab) envTab.hidden = localCfg.envios_activos === false;
    if (cartTipo === "envio" && localCfg.envios_activos === false && localCfg.retiros_activos !== false) {
      cartTipo = "retiro";
      document.querySelectorAll("#cart-tipo-tabs button").forEach((x) => x.classList.toggle("active", x.dataset.tipo === "retiro"));
      syncCartHoraVisibility();
    } else if (cartTipo === "retiro" && localCfg.retiros_activos === false && localCfg.envios_activos !== false) {
      cartTipo = "envio";
      document.querySelectorAll("#cart-tipo-tabs button").forEach((x) => x.classList.toggle("active", x.dataset.tipo === "envio"));
      syncCartHoraVisibility();
    }
  };

  const ARTESANO_SEED = [
    { nombre: "Pizzas", platos: [
      ["Pizza de muzzarella", 12000], ["Pizza napolitana", 14000], ["Pizza de jamón y morrones", 15500],
      ["Pizza fugazzeta", 14500], ["Pizza cuatro quesos", 17000],
    ]},
    { nombre: "Hamburguesas", platos: [
      ["Hamburguesa clásica", 10500], ["Hamburguesa con cheddar y panceta", 13000],
      ["Hamburguesa doble", 15500], ["Hamburguesa completa", 14000], ["Hamburguesa de lentejas", 11000],
    ]},
    { nombre: "Milanesas XXL", platos: [
      ["Milanesa XXL clásica", 23000], ["Milanesa XXL napolitana", 28000],
      ["Milanesa XXL a caballo", 26000], ["Milanesa XXL con cheddar y panceta", 30000],
    ]},
    { nombre: "Empanadas", platos: [
      ["Empanada de carne", 2200], ["Empanada de carne picante", 2300], ["Empanada de pollo", 2100],
      ["Empanada de jamón y queso", 2000], ["Empanada de humita", 2000], ["Empanada caprese", 2100],
    ]},
    { nombre: "Pastas", platos: [
      ["Ravioles de ricota con filetto", 13500], ["Ravioles de verdura con estofado", 16000],
      ["Sorrentinos de jamón y queso con crema", 15500], ["Sorrentinos de calabaza con cuatro quesos", 17000],
      ["Ñoquis de papa con bolognesa", 14000], ["Ñoquis de papa con salsa rosa", 13000],
      ["Canelones de verdura con salsa mixta", 15000], ["Canelones de carne con salsa blanca", 16500],
      ["Tallarines con pesto", 12500], ["Tallarines con estofado", 15000],
    ]},
    { nombre: "Bebidas", destino: "barra", platos: [
      ["Coca-Cola", 2500], ["Fanta", 2500], ["Sprite", 2500], ["Pomelo", 2500],
    ]},
    { nombre: "Helados", destino: "barra", platos: [
      ["Pote de helado 1/4 KG", 7000], ["Pote de helado 1/2 KG", 13000], ["Pote de helado 1 KG", 21000],
    ]},
  ];

  const HELADO_SABORES = [
    "Limón",
    "Dulce de leche",
    "Super dulce de leche",
    "Dulce de granizado",
    "Tramontana",
    "Frutos rojos al agua",
    "Crema americana",
    "Menta granizada",
    "Chocolate",
    "Chocolate con almendras",
    "Granizado",
    "Sambayón",
    "Frutilla al agua",
    "Frutilla a la crema",
    "Banana con dulce de leche",
    "Maracuyá",
  ];
  let heladoProd = null;
  let heladoMax = 3;
  let heladoPicked = [];
  let persProd = null;
  let persChosenSize = null;
  let persPicked = [];

  const makeDemoState = () => {
    const categorias = [];
    const productos = [];
    ARTESANO_SEED.forEach((g, ci) => {
      const catId = `c${ci + 1}`;
      categorias.push({ id: catId, nombre: g.nombre, orden: ci, activo: true });
      g.platos.forEach(([nombre, precio], pi) => {
        productos.push({ id: `pr${ci + 1}_${pi + 1}`, categoria_id: catId, nombre, precio, disponible: true });
      });
    });
    return { categorias, productos, pedidos: [], items: [], cajas: [] };
  };

  let state = (() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return makeDemoState();
  })();

  let cart = [];
  let cartTipo = IS_GUEST_MODE ? "retiro" : "mesa";
  let cartPago = "efectivo";
  const CART_DRAFT_KEY = IS_GUEST_MODE ? "as_cart_guest" : "as_cart_staff";
  let draftReady = false;
  const saveCartDraft = () => {
    if (!draftReady || editingPedidoId || appendingPedidoId) return;
    try {
      const cliente = document.getElementById("cart-cliente")?.value || "";
      const direccion = document.getElementById("cart-direccion")?.value || "";
      const hora = document.getElementById("cart-hora")?.value || "";
      if (cart.length || cliente.trim() || direccion.trim()) {
        sessionStorage.setItem(CART_DRAFT_KEY, JSON.stringify({ cart, cartTipo, cartPago, cliente, direccion, hora }));
      } else {
        sessionStorage.removeItem(CART_DRAFT_KEY);
      }
    } catch (_) {}
  };
  const loadCartDraft = () => {
    try {
      const raw = sessionStorage.getItem(CART_DRAFT_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (Array.isArray(d.cart)) cart = d.cart.filter((it) => it && it.producto_id && Number(it.cantidad) > 0);
        if (d.cartTipo && (d.cartTipo !== "mesa" || !IS_GUEST_MODE)) cartTipo = d.cartTipo;
        if (d.cartPago) cartPago = d.cartPago;
        if (typeof d.cliente === "string" && document.getElementById("cart-cliente")) document.getElementById("cart-cliente").value = d.cliente;
        if (typeof d.direccion === "string" && document.getElementById("cart-direccion")) document.getElementById("cart-direccion").value = d.direccion;
        if (typeof d.hora === "string" && d.hora && document.getElementById("cart-hora")) document.getElementById("cart-hora").value = d.hora;
      }
    } catch (_) {}
    draftReady = true;
  };
  let activeCatFilter = "";
  let activeSubCatFilter = "";
  let comEstadoFilter = "pendiente";
  let ctaEstadoFilter = "todas";
  let stockFilter = "limitados";
  let prodsFilter = "activos";
  const getStockGrupo = (gid) => (state.stockGrupos || []).find((g) => g.id === gid) || null;
  const isStockOut = (p) => {
    if (!p) return false;
    if (p.stock_grupo_id) {
      const g = getStockGrupo(p.stock_grupo_id);
      if (g && g.stock_ilimitado === false && Number(g.stock || 0) < Math.max(1, Number(p.stock_consumo || 1))) return true;
      return false;
    }
    return Boolean(p.stock_ilimitado === false && Number(p.stock || 0) <= 0);
  };
  const checkStockForAdd = (p, extra = 1) => {
    if (!p) return "";
    if (p.stock_grupo_id) {
      const g = getStockGrupo(p.stock_grupo_id);
      if (!g || g.stock_ilimitado !== false) return "";
      const need = cart.reduce((s, c) => {
        const cp = state.productos.find((x) => x.id === c.producto_id);
        return cp && cp.stock_grupo_id === g.id ? s + Number(c.cantidad || 0) * Math.max(1, Number(cp.stock_consumo || 1)) : s;
      }, 0) + Number(extra || 1) * Math.max(1, Number(p.stock_consumo || 1));
      const avail = Number(g.stock || 0);
      if (need > avail) return `Solo quedan ${Math.max(0, avail)} unidad(es) de ${g.nombre}.`;
      return "";
    }
    if (p.stock_ilimitado !== false) return "";
    const inCart = cart.filter((c) => c.producto_id === p.id).reduce((s, c) => s + Number(c.cantidad || 0), 0);
    const avail = Number(p.stock || 0);
    if (inCart + extra > avail) return `Solo quedan ${Math.max(0, avail)} unidad(es) de ${p.nombre}.`;
    return "";
  };
  const checkCartStockAll = () => {
    const qtyByProd = new Map();
    const qtyByGrp = new Map();
    cart.forEach((it) => {
      if (it.isCustom) return;
      const p = state.productos.find((x) => x.id === it.producto_id);
      if (!p) return;
      if (p.stock_grupo_id) {
        const mult = /^½\s/.test(it.nombre || "") ? 0.5 : Math.max(1, Number(p.stock_consumo || 1));
        qtyByGrp.set(p.stock_grupo_id, (qtyByGrp.get(p.stock_grupo_id) || 0) + Number(it.cantidad || 0) * mult);
      } else {
        qtyByProd.set(it.producto_id, (qtyByProd.get(it.producto_id) || 0) + Number(it.cantidad || 0));
      }
    });
    for (const [gid, need] of qtyByGrp.entries()) {
      const g = getStockGrupo(gid);
      if (g && g.stock_ilimitado === false && Number(g.stock || 0) < need) {
        return `Solo quedan ${Math.max(0, Number(g.stock || 0))} unidad(es) de ${g.nombre}.`;
      }
    }
    for (const [pid, qty] of qtyByProd.entries()) {
      const p = state.productos.find((x) => x.id === pid);
      if (p && p.stock_ilimitado === false && Number(p.stock || 0) < qty) {
        return `Solo quedan ${Math.max(0, Number(p.stock || 0))} unidad(es) de ${p.nombre}.`;
      }
    }
    return "";
  };
  const adjustProductStock = async (prodId, delta, itemNombre = "") => {
    const p = state.productos.find((x) => x.id === prodId);
    if (!p) return;
    if (p.stock_grupo_id) {
      const g = getStockGrupo(p.stock_grupo_id);
      if (!g || g.stock_ilimitado !== false) return;
      const mult = /^½\s/.test(itemNombre || "") ? 0.5 : Math.max(1, Number(p.stock_consumo || 1));
      const next = Math.max(0, Math.round((Number(g.stock || 0) + Number(delta || 0) * mult) * 10) / 10);
      g.stock = next;
      if (sbClient && sbUser && isUuid(g.id)) {
        await sbClient.from("stock_grupos").update({ stock: next }).eq("id", g.id);
      }
      return;
    }
    if (p.stock_ilimitado !== false) return;
    const next = Math.max(0, Number(p.stock || 0) + Number(delta || 0));
    p.stock = next;
    if (sbClient && sbUser && isUuid(p.id)) {
      await sbClient.from("productos").update({ stock: next }).eq("id", p.id);
    }
  };
  const expandedCuentas = new Set();
  const rehacerModeCuentas = new Set();
  let currentRole = localStorage.getItem(ROLE_KEY) || "encargado";
  let soundOn = localStorage.getItem(SOUND_KEY) === "1";
  let lastPendCount = null;
  let audioCtx = null;

  const playKitchenBell = () => {
    if (!soundOn) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const now = audioCtx.currentTime;
      // Alarma fuerte tipo timbre/chicharra de cocina (se escucha con ruido ambiente)
      const pattern = [
        [1400, 0.00, 0.16],
        [1900, 0.18, 0.16],
        [1400, 0.36, 0.16],
        [1900, 0.54, 0.16],
        [2200, 0.72, 0.32],
      ];
      pattern.forEach(([freq, delay, dur]) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "square";
        osc.frequency.setValueAtTime(freq, now + delay);
        gain.gain.setValueAtTime(0.001, now + delay);
        gain.gain.linearRampToValueAtTime(0.45, now + delay + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + delay);
        osc.stop(now + delay + dur + 0.02);
      });
    } catch (_) {}
  };
  const syncSoundBtn = () => {
    const b = document.getElementById("btn-kitchen-sound");
    if (!b) return;
    b.textContent = soundOn ? "🔔 Sonido: ON" : "🔕 Activar sonido";
    b.classList.toggle("btn-primary", soundOn);
  };
  let sbClient = null;
  let sbUser = null;
  let staffUsuarios = [];
  let cartaBackups = [];
  let reservasList = [];
  let visitasDiarias = [];
  let activeStaff = localStorage.getItem(STAFF_KEY) || "Richard";
  let pendingOpUser = null;
  const isAdminUser = () => Boolean(sbUser && String(sbUser.email || "").toLowerCase() === ADMIN_EMAIL.toLowerCase());
  let editingCatId = null;
  let editingProdId = null;
  let editingUsrId = null;
  let chargingPedidoId = null;
  let editingHoraPedidoId = null;
  let appendingPedidoId = null;
  let editingPedidoId = null;
  let chosenPayMethod = "efectivo";
  let confirmCallback = null;
  let lastComandaText = "";
  let lastGuestWaUrl = "";

  const buildGuestWaUrl = ({ id, token, numero, cliente, tipo, hora_entrega, mesa_o_dir, items, total, pago }) => {
    const tipoLbl = tipo === "mesa" ? "Comer aquí" : tipo === "envio" ? "Envío" : "Retiro en local";
    const pagoTxt = pago === "transferencia" ? "Transferencia (envío comprobante)" : pago === "mp" ? "Cta Dni (envío comprobante)" : pago === "efectivo" ? "Efectivo" : "";
    const followUrl = id && token
      ? `${window.location.origin}/?seguir=${encodeURIComponent(id)}&t=${encodeURIComponent(token)}`
      : "";
    const lines = [
      `¡Hola Arte-Sano! Acabo de hacer el pedido #${numero}`,
      ``,
      `Tipo: ${tipoLbl}`,
      tipo !== "mesa" && hora_entrega ? `Horario: ${hora_entrega} hs` : null,
      pagoTxt ? `Forma de pago: ${pagoTxt}` : null,
      cliente ? `Nombre: ${cliente}` : null,
      tipo === "envio" && mesa_o_dir && mesa_o_dir !== cliente ? `Dirección: ${mesa_o_dir}` : null,
      ``,
      `Detalle:`,
      ...(items || []).map((it) => `- ${it.cantidad}x ${fullItemName(it)} (${fmtARS(Number(it.precio) * Number(it.cantidad))})${it.nota ? `\n  ${it.nota}` : ""}`),
      ``,
      `TOTAL: ${fmtARS(total)}`,
      followUrl ? `Seguimiento: ${followUrl}` : null,
    ].filter((x) => x !== null);
    return `https://wa.me/${LOCAL_WA}?text=${encodeURIComponent(lines.join("\n"))}`;
  };

  const fmtARS = (v) =>
    "$ " + Number(v || 0).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  const isUuid = (id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id || ""));
  const todayIso = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const fmtTime = (iso) => {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso).slice(11, 16);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  };
  const toast = (msg) => {
    const box = document.getElementById("toast-container");
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  };
  const saveLocal = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) {}
  };

  // Anti-double-submit lock + awaited Supabase delete helper
  const busyKeys = new Set();
  const runLocked = async (key, btn, busyText, fn) => {
    if (busyKeys.has(key)) return;
    busyKeys.add(key);
    const prev = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; if (busyText) btn.textContent = busyText; }
    try {
      return await fn();
    } catch (err) {
      toast(err?.message || "No se pudo completar la acción. Intentá de nuevo.");
    } finally {
      busyKeys.delete(key);
      if (btn) { btn.disabled = false; if (busyText) btn.textContent = prev; }
    }
  };
  const withTimeout = (promise, ms = 12000, msg = "La conexión tardó demasiado. Intentá de nuevo.") =>
    Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error(msg)), ms)),
    ]);
  const sbDelete = async (table, id) => {
    if (!sbClient || !sbUser || !isUuid(id)) return true;
    const { error } = await sbClient.from(table).delete().eq("id", id);
    if (error) {
      toast(`No se pudo eliminar: ${error.message}`);
      return false;
    }
    return true;
  };

  const openConfirm = (title, msg, onYes, okLabel = "Eliminar", isDanger = true, busyLabel = "") => {
    document.getElementById("confirm-title").textContent = title;
    document.getElementById("confirm-msg").textContent = msg;
    const okBtn = document.getElementById("confirm-ok");
    okBtn.textContent = okLabel;
    okBtn.className = isDanger ? "btn btn-danger" : "btn btn-primary";
    okBtn.dataset.busy = busyLabel || (isDanger ? "Eliminando…" : "Aplicando…");
    confirmCallback = onYes;
    document.getElementById("modal-confirm").hidden = false;
  };
  document.getElementById("confirm-ok").addEventListener("click", async () => {
    const fn = confirmCallback;
    const okBtn = document.getElementById("confirm-ok");
    if (!fn) { document.getElementById("modal-confirm").hidden = true; return; }
    await runLocked("confirm", okBtn, okBtn.dataset.busy || "Procesando…", async () => {
      confirmCallback = null;
      await fn();
      document.getElementById("modal-confirm").hidden = true;
    });
  });

  // Supabase init
  if (window.supabase && window.SYNAUX_PEDIDOS_CONFIG) {
    sbClient = window.supabase.createClient(window.SYNAUX_PEDIDOS_CONFIG.url, window.SYNAUX_PEDIDOS_CONFIG.publishableKey);
  }

  const getActiveStaffObj = () =>
    staffUsuarios.find((u) => String(u.nombre || "").toLowerCase() === String(activeStaff || "").toLowerCase()) || null;
  const getAssignedStaffRole = () => {
    if (IS_GUEST_MODE) return "cliente";
    const obj = getActiveStaffObj();
    if (obj?.rol) return obj.rol;
    return isAdminUser() ? "admin" : "admin";
  };
  const canSwitchRoles = () => {
    const r = getAssignedStaffRole();
    return r === "admin" || r === "encargado";
  };

  const updateBadges = () => {
    const pill = document.getElementById("sync-status-pill");
    const authLbl = document.getElementById("top-auth-lbl");
    const banner = document.getElementById("demo-banner");
    const logoutBtn = document.getElementById("btn-logout");
    const isAdm = isAdminUser();
    const assignedRole = getAssignedStaffRole();
    document.body.dataset.admin = isAdm ? "1" : "0";
    document.body.dataset.staffRol = assignedRole;
    document.querySelectorAll(".admin-only").forEach((el) => { el.hidden = !isAdm || IS_GUEST_MODE; });
    const canBasicAjustes = (assignedRole === "admin" || assignedRole === "encargado") && !IS_GUEST_MODE;
    document.querySelectorAll(".enc-or-admin").forEach((el) => { el.hidden = !canBasicAjustes; });
    if (assignedRole !== "admin") {
      const actTab = document.querySelector("#ajustes-tabs .com-tab.active");
      if (actTab && (actTab.dataset.ajTab === "equipo" || actTab.dataset.ajTab === "respaldo")) {
        const localTab = document.querySelector('#ajustes-tabs [data-aj-tab="local"]');
        localTab?.click();
      }
    }
    const opLbl = document.getElementById("top-op-lbl");
    if (opLbl) opLbl.textContent = activeStaff || "Richard";
    const authBtn = document.getElementById("btn-auth-modal");
    if (sbUser) {
      if (pill) pill.textContent = "Conectado · Nube";
      authLbl.textContent = sbUser.email.split("@")[0];
      if (authBtn) { authBtn.classList.add("cloud-on"); authBtn.classList.remove("cloud-off"); }
      banner.hidden = true;
      if (logoutBtn) logoutBtn.hidden = false;
    } else {
      if (pill) pill.textContent = "Sin sesión";
      authLbl.textContent = "Iniciar sesión";
      if (authBtn) { authBtn.classList.add("cloud-off"); authBtn.classList.remove("cloud-on"); }
      banner.hidden = IS_GUEST_MODE;
      if (logoutBtn) logoutBtn.hidden = true;
    }
    const activos = getKitchenTandas().filter((t) => ["pendiente", "en_cocina"].includes(t.estado)).length;
    document.getElementById("nav-badge-com").textContent = activos;
    const pendNow = getKitchenTandas().filter((t) => t.estado === "pendiente").length;
    if (lastPendCount !== null && pendNow > lastPendCount && !IS_GUEST_MODE) {
      playKitchenBell();
      toast("🔔 ¡Nuevo pedido pendiente!");
    }
    lastPendCount = pendNow;
    const abiertas = state.pedidos.filter((p) => !p.pagado && p.estado !== "cancelado").length;
    const ctaBadge = document.getElementById("nav-badge-cta");
    if (ctaBadge) ctaBadge.textContent = abiertas;
    document.getElementById("nav-badge-prod").textContent = state.productos.length;
    const cajaPill = document.getElementById("caja-status-pill");
    const openC = getOpenCaja();
    if (cajaPill) {
      if (openC) {
        cajaPill.textContent = `Caja abierta · ${fmtDmy(openC.fecha_caja)}`;
        cajaPill.style.background = "#2DB3A3";
      } else {
        cajaPill.textContent = "Sin caja abierta";
        cajaPill.style.background = "rgba(255,255,255,0.14)";
      }
    }
  };

  const fmtDmy = (iso) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
    return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
  };
  const getOpenCaja = () => (state.cajas || []).find((c) => c.estado === "abierta") || null;
  // -----------------------------------------------------------------------
  // 3. SINCRONIZACIÓN CON SUPABASE Y UTILIDADES DE CAJA
  // -----------------------------------------------------------------------
  const loadFromCloud = async () => {
    if (!sbClient || !sbUser) return;
    const [cats, prods, peds, items, cajas, sgrps, sabores, rsvs] = await Promise.all([
      sbClient.from("categorias").select("*").order("orden").order("nombre"),
      sbClient.from("productos").select("*").order("nombre"),
      sbClient.from("pedidos").select("*").order("created_at", { ascending: false }).limit(200),
      sbClient.from("pedido_items").select("*"),
      sbClient.from("cajas").select("*").order("abierta_at", { ascending: false }).limit(60),
      sbClient.from("stock_grupos").select("*").order("nombre"),
      sbClient.from("helado_sabores").select("*").order("orden").order("nombre"),
      sbClient.from("reservas").select("*").order("fecha").order("hora"),
    ]);
    if (!cats.error) state.categorias = cats.data || [];
    if (!prods.error) state.productos = prods.data || [];
    if (!peds.error) state.pedidos = peds.data || [];
    if (!items.error) state.items = items.data || [];
    if (!cajas.error) state.cajas = cajas.data || [];
    if (!sgrps.error) state.stockGrupos = sgrps.data || [];
    if (!sabores.error) state.heladoSabores = sabores.data || [];
    if (!rsvs.error) reservasList = rsvs.data || [];
    if (isAdminUser()) {
      const [usrsRes, cfgRes, bkpRes, visRes] = await Promise.all([
        sbClient.from("staff_usuarios").select("*").order("created_at"),
        sbClient.from("config_local").select("*").eq("owner_id", sbUser.id).maybeSingle(),
        sbClient.from("carta_backups").select("*").order("created_at", { ascending: false }).limit(20),
        sbClient.from("visitas_diarias").select("fecha, visitas").order("fecha", { ascending: false }).limit(90),
      ]);
      if (!usrsRes.error) staffUsuarios = usrsRes.data || [];
      if (!bkpRes.error) cartaBackups = bkpRes.data || [];
      if (!visRes.error) visitasDiarias = visRes.data || [];
      if (!cfgRes.error && cfgRes.data) {
        localCfg = {
          envios_activos: cfgRes.data.envios_activos !== false,
          retiros_activos: cfgRes.data.retiros_activos !== false,
          modo_horario: cfgRes.data.modo_horario || "auto",
          horarios: cfgRes.data.horarios && Object.keys(cfgRes.data.horarios).length ? cfgRes.data.horarios : makeDefaultHorarios(),
          bodegon_abierto: cfgRes.data.bodegon_abierto !== false,
          helados_abierto: cfgRes.data.helados_abierto !== false,
          mostrar_btns_inicio: cfgRes.data.mostrar_btns_inicio === true,
          mostrar_combos_inicio: cfgRes.data.mostrar_combos_inicio === true,
          mostrar_mas_pedidos_inicio: cfgRes.data.mostrar_mas_pedidos_inicio === true,
          ocultar_precios: cfgRes.data.ocultar_precios === true,
          mostrar_seguimiento: cfgRes.data.mostrar_seguimiento !== false,
          whatsapp_local: cfgRes.data.whatsapp_local || LOCAL_WA,
          loaded: true,
        };
      }
    } else {
      staffUsuarios = [];
    }
    syncLocalConfigUI();
    if (!IS_GUEST_MODE && !canSwitchRoles()) {
      const fixed = getAssignedStaffRole();
      if (currentRole !== fixed) applyRole(fixed, true);
    }
    saveLocal();
    renderAll();
  };

  const catNameOf = (catId) => state.categorias.find((c) => c.id === catId)?.nombre || "Sin categoría";
  const catDestinoOf = (catId) => state.categorias.find((c) => c.id === catId)?.destino || "cocina";
  const sortCats = (arr) => arr.slice().sort((a, b) => Number(a.orden ?? 0) - Number(b.orden ?? 0) || String(a.nombre || "").localeCompare(String(b.nombre || "")));
  const getTopCats = () => sortCats(state.categorias.filter((c) => !c.parent_id));
  const getSubCats = (parentId) => sortCats(state.categorias.filter((c) => c.parent_id === parentId));
  const prodDestinoOf = (prodId, itObj = null) => {
    if (itObj?.destinoCustom) return itObj.destinoCustom;
    const cIt = cart.find((x) => x.producto_id === prodId && x.destinoCustom);
    if (cIt) return cIt.destinoCustom;
    const p = state.productos.find((x) => x.id === prodId);
    return p ? catDestinoOf(p.categoria_id) : "cocina";
  };
  const CAT_SINGULAR = {
    "pizzas": "Pizza",
    "hamburguesas": "Hamburguesa",
    "milanesas xxl": "Milanesa XXL",
    "empanadas": "Empanada",
    "papas fritas": "Papas",
    "postres": "Postre",
  };
  const fullItemName = (it) => {
    const raw = String(it?.nombre || "").trim();
    if (!raw) return "";
    const p = it.producto_id
      ? state.productos.find((x) => x.id === it.producto_id)
      : state.productos.find((x) => x.nombre === raw);
    if (!p) return raw;
    const c = state.categorias.find((x) => x.id === p.categoria_id);
    if (!c) return raw;
    const prefix = CAT_SINGULAR[String(c.nombre || "").toLowerCase()];
    if (!prefix) return raw;
    const low = raw.toLowerCase();
    const prefBase = prefix.split(" ")[0].toLowerCase();
    if (low.includes(prefBase)) return raw;
    return `${prefix} ${raw}`;
  };
  const itemNotaBucket = (prodId) => {
    const cIt = cart.find((x) => x.producto_id === prodId && x.destinoCustom);
    if (cIt) return cIt.destinoCustom === "barra" ? "bebida" : "comida";
    const p = state.productos.find((x) => x.id === prodId);
    if (!p) return "comida";
    const catObj = state.categorias.find((c) => c.id === p.categoria_id);
    const parentObj = catObj?.parent_id ? state.categorias.find((c) => c.id === catObj.parent_id) : null;
    const cName = `${catObj?.nombre || ""} ${parentObj?.nombre || ""}`.toLowerCase();
    if (cName.includes("postre") || cName.includes("helado")) return "postre";
    return catDestinoOf(p.categoria_id) === "barra" ? "bebida" : "comida";
  };
  const collectCartNotas = () => {
    const nc = (document.getElementById("cart-nota-comida")?.value || "").trim();
    const nb = (document.getElementById("cart-nota-bebida")?.value || "").trim();
    const np = (document.getElementById("cart-nota-postre")?.value || "").trim();
    return [
      nc ? `Comida: ${nc}` : "",
      nb ? `Bebida: ${nb}` : "",
      np ? `Postre: ${np}` : "",
    ].filter(Boolean).join(" | ");
  };
  const clearCartNotas = () => {
    ["cart-nota-comida", "cart-nota-bebida", "cart-nota-postre"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });
  };
  const parseNotas = (notaStr) => {
    const res = { comida: "", bebida: "", postre: "", general: "" };
    const raw = String(notaStr || "").trim();
    if (!raw) return res;
    if (!/(^|\|\s*)(Comida|Bebida|Postre):/i.test(raw)) {
      res.general = raw;
      return res;
    }
    raw.split(/\s*\|\s*/).forEach((part) => {
      const m = part.match(/^(Comida|Bebida|Postre):\s*(.+)$/i);
      if (m) res[m[1].toLowerCase()] = m[2].trim();
      else if (part.trim()) res.general = (res.general ? res.general + " · " : "") + part.trim();
    });
    return res;
  };
  const renderNotasHtml = (notaStr, scope = "all") => {
    const n = parseNotas(notaStr);
    const out = [];
    if (scope === "cocina") {
      if (n.comida) out.push(`Nota comida: ${esc(n.comida)}`);
      if (n.general) out.push(`Nota: ${esc(n.general)}`);
    } else {
      if (n.comida) out.push(`Comida: ${esc(n.comida)}`);
      if (n.bebida) out.push(`Bebida: ${esc(n.bebida)}`);
      if (n.postre) out.push(`Postre: ${esc(n.postre)}`);
      if (n.general) out.push(`Nota: ${esc(n.general)}`);
    }
    return out.length ? `<div class="comanda-note">${out.join(" · ")}</div>` : "";
  };
  const fmtElapsed = (iso) => {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const mins = Math.max(0, Math.floor((Date.now() - d.getTime()) / 60000));
    if (mins < 1) return "ahora";
    if (mins < 60) return `hace ${mins} min`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m ? `hace ${h}h ${m}m` : `hace ${h}h`;
  };

  // Helper: agrupar ítems de cocina (comida) por pedido + tanda
  const getKitchenTandas = () => {
    const map = new Map();
    state.items.forEach((it) => {
      if ((it.destino || "cocina") !== "cocina") return;
      const ped = state.pedidos.find((p) => p.id === it.pedido_id);
      if (!ped || ped.estado === "cancelado") return;
      if (ped.pagado && !isPedidoInCurrentTurno(ped)) return;
      const tanda = Number(it.tanda || 1);
      const key = `${ped.id}__${tanda}`;
      if (!map.has(key)) map.set(key, { key, pedido: ped, tanda, items: [] });
      map.get(key).items.push(it);
    });
    return [...map.values()]
      .map((g) => {
        const sts = g.items.map((x) => x.estado_cocina || g.pedido.estado || "pendiente");
        let estado = "entregado";
        if (sts.some((s) => s === "pendiente")) estado = "pendiente";
        else if (sts.some((s) => s === "en_cocina")) estado = "en_cocina";
        else if (sts.some((s) => s === "listo")) estado = "listo";
        const isUrgente = g.items.some((x) => /\[URGENTE|REHACER\]/i.test(x.nota || ""));
        return { ...g, estado, isUrgente };
      })
      .sort((a, b) => {
        if (a.isUrgente !== b.isUrgente) return a.isUrgente ? -1 : 1;
        return String(a.pedido.created_at || "").localeCompare(String(b.pedido.created_at || "")) || a.tanda - b.tanda;
      });
  };

  // Build digital comanda / ticket text with live tracking link for client WhatsApp
  const buildFollowUrl = (p) => {
    if (!p || !isUuid(p.id) || !p.client_token) return "";
    return `${window.location.origin}/?seguir=${encodeURIComponent(p.id)}&t=${encodeURIComponent(p.client_token)}`;
  };
  const buildComandaText = (p) => {
    const items = state.items.filter((i) => i.pedido_id === p.id && !/\[URGENTE|REHACER\]/i.test(i.nota || ""));
    const tipoLbl = p.tipo === "mesa" ? "MESA" : p.tipo === "envio" ? "ENVÍO" : "RETIRO";
    const followUrl = buildFollowUrl(p);
    const lines = [
      `🧾 COMANDA #${p.numero}  (${tipoLbl})`,
      `Hora: ${fmtTime(p.created_at)} hs`,
      p.tipo !== "mesa" && p.hora_entrega ? `Horario pactado: ${p.hora_entrega} hs` : null,
      p.cliente ? `Cliente/Mesa: ${p.cliente}` : null,
      p.tipo === "envio" && p.mesa_o_dir && p.mesa_o_dir !== p.cliente ? `Dirección: ${p.mesa_o_dir}` : null,
      p.creado_por ? `Tomó: ${p.creado_por}` : null,
      `------------------------------`,
      ...items.map((it) => `${it.cantidad}x ${fullItemName(it)}  (${fmtARS(Number(it.precio) * Number(it.cantidad))})${it.nota ? `\n   ↳ ${it.nota}` : ""}`),
      `------------------------------`,
      p.nota ? `NOTA: ${p.nota}` : null,
      `TOTAL: ${fmtARS(p.total)}`,
      `Estado pago: ${p.pagado ? `PAGADO (${pmLabel(p.medio_pago)})` : "PENDIENTE DE COBRO"}`,
      followUrl ? `` : null,
      followUrl ? `Seguí tu pedido en vivo:` : null,
      followUrl ? followUrl : null,
    ].filter((x) => x !== null);
    return lines.join("\n");
  };

  const openComandaModal = (p) => {
    lastComandaText = buildComandaText(p);
    document.getElementById("com-modal-title").textContent = `Comanda #${p.numero}`;
    document.getElementById("com-modal-text").textContent = lastComandaText;
    document.getElementById("modal-comanda").hidden = false;
  };
  document.getElementById("btn-copy-comanda").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(lastComandaText);
      toast("Comanda copiada ✓");
    } catch (_) {
      toast("No se pudo copiar automáticamente.");
    }
  });
  document.getElementById("btn-wa-comanda").addEventListener("click", () => {
    const url = `https://wa.me/?text=${encodeURIComponent(lastComandaText)}`;
    window.open(url, "_blank", "noopener");
  });

  // Render POS (Nuevo pedido) — con soporte de Categoría -> Subcategoría
  // -----------------------------------------------------------------------
  // 4. POS / CARTA (CLIENTE Y LOCAL: TILES, FILTROS, AGRUPACIÓN Y FOTOS)
  // -----------------------------------------------------------------------
  const renderPos = () => {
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
    const heladosOnlyMode = isHeladosOpenNow() && !isBodegonOpenNow();
    const chipsEl = document.getElementById("pos-cat-chips");
    if (IS_GUEST_MODE) {
      if (heladosOnlyMode) {
        activeCatFilter = "__postres__";
      } else if (activeCatFilter !== "__comidas__" && activeCatFilter !== "__postres__" && activeCatFilter !== "__bebidas__") {
        activeCatFilter = "__comidas__";
      }
      const mkTab = (val, label, img) =>
        `<button type="button" class="py-cat-tile ${activeCatFilter === val ? "active" : ""}" data-cat-pick="${esc(val)}" aria-label="Ver ${esc(label)}">
          <img src="${esc(img)}" alt="${esc(label)}" />
          <span>${esc(label)}</span>
        </button>`;
      chipsEl.className = "py-cat-tiles";
      chipsEl.style.gridTemplateColumns = heladosOnlyMode ? "minmax(0, 1fr)" : "";
      let tabsHtml = "";
      if (!heladosOnlyMode && otherTopCats.length) tabsHtml += mkTab("__comidas__", "Comidas", "/img/cat-pizzas.webp");
      if (postreTopCats.length) tabsHtml += mkTab("__postres__", "Helados y Postres", "/img/helado-kilo.jpg");
      if (!heladosOnlyMode && drinkTopCats.length) tabsHtml += mkTab("__bebidas__", "Bebidas", "/img/cat-bebidas.jpg");
      chipsEl.innerHTML = tabsHtml;
    } else {
      const catTileImgFor = (name) => {
        const n = String(name || "").toLowerCase();
        if (n.includes("pizza")) return "/img/cat-pizzas.webp";
        if (n.includes("milanesa") || n.includes("plato del d")) return "/img/cat-milanesas.webp";
        if (n.includes("hamburg")) return "/img/cat-hamburguesas.webp";
        if (n.includes("papa")) return "/img/cat-papas.jpg";
        if (n.includes("empanada")) return "/img/cat-empanadas.webp";
        if (n.includes("helado") || n.includes("postre")) return "/img/helado-kilo.jpg";
        if (n.includes("infusi")) return "/img/cat-infusiones.jpg";
        if (n.includes("bebida") || n.includes("cerveza") || n.includes("trago") || n.includes("vino") || n.includes("lata")) return "/img/cat-bebidas.jpg";
        return "";
      };
      const heladosTopCats = topCats.filter((c) => /helado/i.test(c.nombre || ""));
      const staffCats = heladosOnlyMode ? heladosTopCats : topCats;
      if (heladosOnlyMode && activeCatFilter && !heladosTopCats.some((c) => c.id === activeCatFilter)) {
        activeCatFilter = "";
      }
      chipsEl.style.gridTemplateColumns = "";
      chipsEl.className = "staff-cat-tiles";
      chipsEl.innerHTML =
        (heladosOnlyMode ? "" : `<button type="button" class="staff-cat-tile is-all ${activeCatFilter === "" ? "active" : ""}" data-cat-pick=""><span>Todas</span></button>`) +
        staffCats
          .map((c) => {
            const img = catTileImgFor(c.nombre);
            return `<button type="button" class="staff-cat-tile ${heladosOnlyMode || activeCatFilter === c.id ? "active" : ""}" data-cat-pick="${esc(c.id)}" aria-label="${esc(c.nombre)}">
              ${img ? `<img src="${esc(img)}" alt="${esc(c.nombre)}" loading="lazy" />` : ""}
              <span>${esc(c.nombre)}</span>
            </button>`;
          })
          .join("");
    }

    const activeIds = (() => {
      if (heladosOnlyMode) {
        const ids = new Set();
        const grp = IS_GUEST_MODE ? postreTopCats : topCats.filter((c) => /helado/i.test(c.nombre || ""));
        grp.forEach((dc) => {
          ids.add(dc.id);
          getSubCats(dc.id).forEach((s) => ids.add(s.id));
        });
        return ids;
      }
      if (IS_GUEST_MODE && q) return null;
      if (!activeCatFilter) return null;
      if (activeCatFilter === "__comidas__" || activeCatFilter === "__bebidas__" || activeCatFilter === "__postres__") {
        const group = activeCatFilter === "__bebidas__" ? drinkTopCats : activeCatFilter === "__postres__" ? postreTopCats : otherTopCats;
        const ids = new Set();
        group.forEach((dc) => {
          ids.add(dc.id);
          getSubCats(dc.id).forEach((s) => ids.add(s.id));
        });
        return ids;
      }
      const subs = getSubCats(activeCatFilter).map((s) => s.id);
      return new Set([activeCatFilter, ...subs]);
    })();

    const list = state.productos.filter((p) => {
      if (!p.disponible) return false;
      if (isStockOut(p)) return false;
      if (activeIds && !activeIds.has(p.categoria_id)) return false;
      if (q) {
        const catObj = state.categorias.find((c) => c.id === p.categoria_id);
        const parentName = catObj?.parent_id ? catNameOf(catObj.parent_id) : "";
        const hay = `${p.nombre} ${catNameOf(p.categoria_id)} ${parentName} ${IS_GUEST_MODE ? (p.descripcion || "") : ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const CAT_DEFAULT_IMG = {
      "pizzas": "/img/cat-pizzas.webp",
      "milanesas xxl": "/img/cat-milanesas.webp",
      "hamburguesas": "/img/cat-hamburguesas.webp",
      "papas fritas": "/img/cat-papas.jpg",
      "empanadas": "/img/cat-empanadas.webp",
    };
    const defaultImgFor = (p) => CAT_DEFAULT_IMG[catNameOf(p.categoria_id).toLowerCase()] || "/img/no-image.svg";

    const renderDishCard = (p) => {
      const hasPrice = Number(p.precio || 0) > 0;
      const inCartQty = hasPrice ? cart.filter((c) => c.producto_id === p.id).reduce((s, c) => s + Number(c.cantidad || 0), 0) : 0;
      const isBarra = catDestinoOf(p.categoria_id) === "barra";
      const descHtml = IS_GUEST_MODE && p.descripcion ? `<div class="dish-desc">${esc(p.descripcion)}</div>` : "";
      const catHtml = q ? `<div class="dish-cat">${esc(catNameOf(p.categoria_id))}</div>` : "";
      const bucket = itemNotaBucket(p.id);
      const isInfusion = catNameOf(p.categoria_id).toLowerCase().includes("infusion");
      const showImg = (IS_GUEST_MODE && !isInfusion && (Boolean(p.imagen_url) || bucket === "comida" || bucket === "postre"))
        || (!IS_GUEST_MODE && isHeladoProd(p) && Boolean(p.imagen_url));
      const imgSrc = p.imagen_url || defaultImgFor(p);
      const isCatDefaultImg = !p.imagen_url && Boolean(CAT_DEFAULT_IMG[catNameOf(p.categoria_id).toLowerCase()]);
      const imgHtml = showImg
        ? `<div class="dish-img-wrap"><img class="dish-img" src="${esc(imgSrc)}" alt="${esc(p.nombre)}" loading="lazy" onerror="this.src='/img/no-image.svg'" />${isCatDefaultImg ? `<span class="dish-img-tag">Foto sin imagen</span>` : ""}</div>`
        : "";
      if (!hasPrice) {
        if (IS_GUEST_MODE) {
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
      const stockTag = stkSrc && stkSrc.stock_ilimitado === false && Number(stkSrc.stock || 0) > 0 && Number(stkSrc.stock || 0) <= 5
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
      const priceDisplayHtml = sizesArr.length
        ? sizesChipsHtml
        : `<div class="py-dish-price money">${fmtARS(p.precio)}</div>`;
      const sectorClosed = IS_GUEST_MODE && localCfg.loaded && isAnySectorOpenNow() && !canGuestOrderProd(p);
      if (IS_GUEST_MODE) {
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
              ? `<span class="dish-foot-acts">${IS_GUEST_MODE ? `<span class="dish-quick-del" data-quick-del="${esc(p.id)}" title="Quitar del carrito">✕</span>` : ""}<span class="dish-qty-badge">${inCartQty}</span></span>`
              : `<span class="dish-add-icon" aria-hidden="true">+</span>`}
        </div>
        ${catHtml}
      </button>`;
    };

    let guestVarGroupsMap = new Map();
    const buildGuestGroupedList = (prodsArr, catObj) => {
      if (!IS_GUEST_MODE || !prodsArr.length) return { groups: [], singles: prodsArr };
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
        const mDescCap = mDesc ? (mDesc.charAt(0).toUpperCase() + mDesc.slice(1)) : "";
        const fabHtml = inCartSum > 0
          ? `<span class="py-fab-qty"><strong>${inCartSum}</strong></span>`
          : `<span class="py-fab-add" aria-hidden="true">+</span>`;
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
      const grpThumbHtml = grpImg
        ? `<img class="py-compact-thumb" src="${esc(grpImg)}" alt="${esc(grp.title)}" loading="lazy" onerror="this.style.display='none'" />`
        : "";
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
      if (!IS_GUEST_MODE || q) return { html: `<div class="${cls}">${prodsArr.map(renderDishCard).join("")}</div>`, count: prodsArr.length };
      const { groups, singles } = buildGuestGroupedList(prodsArr, catObj);
      if (!groups.length) return { html: `<div class="${cls}">${prodsArr.map(renderDishCard).join("")}</div>`, count: prodsArr.length };
      return {
        html: `<div class="${cls}">${groups.map(renderGuestGroupCard).join("")}${singles.map(renderDishCard).join("")}</div>`,
        count: groups.length + singles.length,
      };
    };

    const renderGuestHeladoFlavorsHtml = (catNombre) => {
      if (!IS_GUEST_MODE || q || !/^potes$/i.test((catNombre || "").trim())) return "";
      const activeSabores = (state.heladoSabores && state.heladoSabores.length)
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
      const subBlocks = subs
        .map((s) => ({ sub: s, items: list.filter((p) => p.categoria_id === s.id) }))
        .filter((b) => b.items.length > 0);
      const totalItems = directItems.length + subBlocks.reduce((sum, b) => sum + b.items.length, 0);
      if (!totalItems) return "";
      const isPostreSec = /helado|postre/i.test(c.nombre || "");
      const gridCls = IS_GUEST_MODE ? "menu-grid py-list" : "menu-grid";

      let bodyHtml = "";
      let visibleTotal = 0;
      if (directItems.length) {
        const res = renderGuestCatItemsHtml(directItems, c, gridCls);
        bodyHtml += res.html;
        visibleTotal += res.count;
      }
      subBlocks.forEach((b) => {
        const subCls = IS_GUEST_MODE ? "menu-grid py-list" : "menu-grid";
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
      if (subChipsEl) { subChipsEl.hidden = true; subChipsEl.innerHTML = ""; }
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">No hay platos para mostrar.</div>`;
    } else if (!q) {
      const targetCatsAll = activeCatFilter === "__bebidas__"
        ? drinkTopCats
        : activeCatFilter === "__postres__"
          ? postreTopCats
          : activeCatFilter === "__comidas__"
            ? otherTopCats
            : activeCatFilter
              ? topCats.filter((c) => c.id === activeCatFilter)
              : topCats;

      // Construir chips filtro de subcategoría (Cliente)
      const subFilterItems = [];
      if (IS_GUEST_MODE && (activeCatFilter === "__comidas__" || activeCatFilter === "__bebidas__" || activeCatFilter === "__postres__")) {
        targetCatsAll.forEach((dc) => {
          const subs = getSubCats(dc.id).filter((s) => list.some((p) => p.categoria_id === s.id));
          if (subs.length) {
            subs.forEach((s) => subFilterItems.push({ id: s.id, label: s.nombre }));
          } else if (list.some((p) => p.categoria_id === dc.id)) {
            subFilterItems.push({ id: dc.id, label: dc.nombre });
          }
        });
      }
      if (activeSubCatFilter && !subFilterItems.some((x) => x.id === activeSubCatFilter)) {
        activeSubCatFilter = "";
      }
      if (subChipsEl) {
        if (IS_GUEST_MODE && subFilterItems.length > 1) {
          subChipsEl.hidden = false;
          subChipsEl.className = "beb-anchor-bar py-filter-bar";
          subChipsEl.innerHTML =
            `<button type="button" class="beb-anchor-chip ${activeSubCatFilter === "" ? "active" : ""}" data-sub-filter="">Todas</button>` +
            subFilterItems.map((a) => `<button type="button" class="beb-anchor-chip ${activeSubCatFilter === a.id ? "active" : ""}" data-sub-filter="${esc(a.id)}">${esc(a.label)}</button>`).join("");
        } else {
          subChipsEl.hidden = true;
          subChipsEl.innerHTML = "";
        }
      }

      const targetCats = (IS_GUEST_MODE && activeSubCatFilter)
        ? targetCatsAll.filter((c) => c.id === activeSubCatFilter || getSubCats(c.id).some((s) => s.id === activeSubCatFilter))
        : targetCatsAll;

      let html = "";
      if (IS_GUEST_MODE && activeSubCatFilter) {
        const subObj = state.categorias.find((c) => c.id === activeSubCatFilter);
        const subProds = list.filter((p) => p.categoria_id === activeSubCatFilter || getSubCats(activeSubCatFilter).some((s) => s.id === p.categoria_id));
        if (subObj && subProds.length) {
          const isPostreSec = /helado|postre/i.test(subObj.nombre || "");
          const cls = "menu-grid py-list";
          const res = renderGuestCatItemsHtml(subProds, subObj, cls);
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
      if (!activeCatFilter) {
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
      if (subChipsEl) { subChipsEl.hidden = true; subChipsEl.innerHTML = ""; }
      grid.innerHTML = list.map(renderDishCard).join("");
    }
    window.__lastVarGroups = guestVarGroupsMap;
    const stWrap = document.querySelector(".sticky-top-wrap");
    if (stWrap) document.documentElement.style.setProperty("--sticky-top-h", `${Math.ceil(stWrap.getBoundingClientRect().height)}px`);

    renderCart();
  };

  // -----------------------------------------------------------------------
  // 5. CARRITO / ORDEN ACTUAL
  // -----------------------------------------------------------------------
  const renderCart = () => {
    const itemsEl = document.getElementById("cart-items");
    const total = cart.reduce((s, it) => s + Number(it.precio) * Number(it.cantidad), 0);
    const count = cart.reduce((s, it) => s + Number(it.cantidad), 0);

    const renderCartRow = (it) => `<div class="cart-row">
              <div class="cart-row-main">
                <div class="cart-row-name">${esc(fullItemName(it))}</div>
                ${it.nota ? `<span class="item-subnota">${esc(it.nota)}</span>` : ""}
                <div class="cart-row-price money">${fmtARS(Number(it.precio) * Number(it.cantidad))}</div>
              </div>
              <div class="qty-ctrl">
                <button type="button" class="qty-btn" data-qty-dec="${esc(it.cartKey || it.producto_id)}">−</button>
                <span class="qty-num">${it.cantidad}</span>
                <button type="button" class="qty-btn" data-qty-inc="${esc(it.cartKey || it.producto_id)}">+</button>
              </div>
            </div>`;
    if (!cart.length) {
      itemsEl.innerHTML = `<div class="empty-state" style="padding:20px 14px">Tocá los platos para armar la orden.</div>`;
    } else {
      const grpDefs = [
        ["comida", "Comida"],
        ["bebida", "Bebidas"],
        ["postre", "Postres / Helados"],
      ];
      itemsEl.innerHTML = grpDefs
        .map(([key, lbl]) => {
          const rows = cart.filter((it) => itemNotaBucket(it.producto_id) === key);
          if (!rows.length) return "";
          return `<div class="cart-sec-head">${lbl}</div>` + rows.map(renderCartRow).join("");
        })
        .join("");
    }

    document.getElementById("cart-total").textContent = fmtARS(total);
    document.getElementById("mob-cart-count").textContent = String(count);
    document.getElementById("mob-cart-total").textContent = fmtARS(total);
    document.getElementById("mobile-cart-bar").classList.toggle("has-items", count > 0);
    const buckets = new Set(cart.map((it) => itemNotaBucket(it.producto_id)));
    const ncEl = document.getElementById("cart-nota-comida");
    const nbEl = document.getElementById("cart-nota-bebida");
    const npEl = document.getElementById("cart-nota-postre");
    if (ncEl) ncEl.hidden = !buckets.has("comida");
    if (nbEl) nbEl.hidden = !buckets.has("bebida");
    if (npEl) npEl.hidden = !buckets.has("postre");
    const bnBadge = document.getElementById("bn-cart-badge");
    if (bnBadge) {
      bnBadge.textContent = String(count);
      bnBadge.hidden = count <= 0;
    }
    saveCartDraft();
  };

  // Render Comandas (SOLO comida — agrupada por pedido + tanda!)
  const ESTADO_LBL = { pendiente: "Pendiente", en_cocina: "En preparación", listo: "Listo", enviando: "Enviando", entregado: "Entregado", cancelado: "Cancelado" };
  const PM_LBL = { efectivo: "Efectivo", transferencia: "Transferencia", mp: "Cta Dni", tarjeta: "Tarjeta" };
  const pmLabel = (k) => PM_LBL[k] || String(k || "").toUpperCase();
  const ESTADO_PILL = { pendiente: "warn", en_cocina: "info", listo: "ok", entregado: "neutral", cancelado: "danger" };
  const TIPO_LBL = { mesa: "Comer aquí", retiro: "Retiro en local", envio: "Envío" };

  // -----------------------------------------------------------------------
  // 6. COCINA (COMANDAS POR TANDA)
  // -----------------------------------------------------------------------
  const renderComandas = () => {
    const container = document.getElementById("comandas-grid");
    const allTandas = getKitchenTandas();
    const byEst = {
      pendiente: allTandas.filter((t) => t.estado === "pendiente"),
      en_cocina: allTandas.filter((t) => t.estado === "en_cocina"),
      listo: allTandas.filter((t) => t.estado === "listo" || t.estado === "entregado"),
    };
    const activos = [...byEst.pendiente, ...byEst.en_cocina];

    // Live counters in tabs
    const setCnt = (id, n) => { const el = document.getElementById(id); if (el) el.textContent = n; };
    setCnt("cnt-activos", activos.length);
    setCnt("cnt-pendiente", byEst.pendiente.length);
    setCnt("cnt-en_cocina", byEst.en_cocina.length);
    setCnt("cnt-listo", byEst.listo.length);

    // Top kitchen alert banner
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

    if (comEstadoFilter === "pendiente" && byEst.pendiente.length === 0 && byEst.en_cocina.length > 0) {
      comEstadoFilter = "en_cocina";
      document.querySelectorAll("#com-estado-chips button").forEach((x) => x.classList.toggle("active", x.dataset.comFilter === comEstadoFilter));
    }
    const filtered = byEst[comEstadoFilter] || [];
    container.innerHTML = filtered.length
      ? `<div class="comandas-grid">${filtered.map(renderCard).join("")}</div>`
      : `<div class="empty-state">No hay comandas en esta pestaña.</div>`;
  };

  const defaultHoraPlus45 = () => {
    const d = new Date(Date.now() + 45 * 60000);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  };
  const ensureDefaultCartHora = (force = false) => {
    const hEl = document.getElementById("cart-hora");
    if (!hEl || cartTipo === "mesa") return;
    if (force || !hEl.value) hEl.value = defaultHoraPlus45();
  };
  const syncCartHoraVisibility = () => {
    const wrap = document.getElementById("cart-hora-wrap");
    const txt = document.getElementById("cart-hora-txt");
    const dirWrap = document.getElementById("cart-dir-wrap");
    const pagoWrap = document.getElementById("cart-pago-wrap");
    const cliLbl = document.getElementById("cart-cliente-lbl");
    const cliInp = document.getElementById("cart-cliente");
    if (wrap) wrap.hidden = cartTipo === "mesa";
    if (txt) txt.textContent = cartTipo === "envio" ? "Hora envío" : "Hora retiro";
    if (dirWrap) dirWrap.hidden = cartTipo !== "envio";
    if (pagoWrap) pagoWrap.hidden = !IS_GUEST_MODE || cartTipo !== "envio";
    const isSimpleName = IS_GUEST_MODE && cartTipo !== "mesa";
    if (cliLbl) cliLbl.textContent = isSimpleName ? "Nombre" : "Nombre / N° mesa";
    if (cliInp) cliInp.placeholder = isSimpleName ? "Tu nombre" : "Nombre o N° de mesa";
    ensureDefaultCartHora(false);
  };
  const dirBannerHtml = (p) =>
    p && p.tipo === "envio" && p.mesa_o_dir && p.mesa_o_dir !== p.cliente
      ? `<div style="padding:6px 14px;background:var(--surface-2);border-bottom:1px solid var(--border);font-size:12.5px;font-weight:800;color:var(--navy)">📍 ${esc(p.mesa_o_dir)}</div>`
      : "";

  const getHoraBannerHtml = (p, isDone = false) => {
    if (!p || p.tipo === "mesa" || !p.hora_entrega) return "";
    const lbl = p.tipo === "envio" ? "ENVÍO" : "RETIRO";
    const aviso = Math.max(5, Number(p.aviso_min || 30));
    let cls = "";
    let remTxt = `Aviso ${aviso} min antes`;
    if (!isDone) {
      const [hh, mm] = String(p.hora_entrega).split(":").map(Number);
      if (!Number.isNaN(hh) && !Number.isNaN(mm)) {
        const now = new Date();
        const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0);
        const diffMin = Math.round((target.getTime() - now.getTime()) / 60000);
        if (diffMin < 0) { cls = "late"; remTxt = `¡Pasada ${Math.abs(diffMin)} min!`; }
        else if (diffMin <= aviso) { cls = "soon"; remTxt = diffMin === 0 ? "¡Es ahora!" : `Faltan ${diffMin} min`; }
        else { remTxt = `Faltan ${diffMin} min`; }
      }
    } else {
      remTxt = "Listo ✓";
    }
    return `<div class="hora-banner ${cls}"><span>⏰ ${lbl} ${esc(p.hora_entrega)} HS</span><span class="hora-rem">${remTxt}</span></div>`;
  };

  const alertedHoras = new Set();
  const checkHoraReminders = () => {
    if (IS_GUEST_MODE) return;
    const now = new Date();
    state.pedidos.forEach((p) => {
      if (p.tipo === "mesa" || !p.hora_entrega || p.estado === "cancelado" || p.pagado) return;
      const food = state.items.filter((i) => i.pedido_id === p.id && (i.destino || "cocina") === "cocina");
      if (food.length && food.every((i) => i.estado_cocina === "listo" || i.estado_cocina === "entregado")) return;
      const [hh, mm] = String(p.hora_entrega).split(":").map(Number);
      if (Number.isNaN(hh) || Number.isNaN(mm)) return;
      const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0);
      const diffMin = Math.round((target.getTime() - now.getTime()) / 60000);
      const aviso = Math.max(5, Number(p.aviso_min || 30));
      if (diffMin <= aviso && diffMin >= -30 && !alertedHoras.has(p.id)) {
        alertedHoras.add(p.id);
        playKitchenBell();
        toast(`⏰ Recordatorio: #${p.numero} ${p.cliente || ""} para ${p.tipo === "envio" ? "envío" : "retiro"} a las ${p.hora_entrega} hs`);
      }
    });
  };

  // Helper: estado real del pedido considerando comida y si solo tiene barra/helados
  const getPedidoProgressEst = (items) => {
    const all = items || [];
    if (!all.length) return "pendiente";
    const food = all.filter((i) => (i.destino || "cocina") === "cocina");
    const target = food.length ? food : all;
    if (target.some((i) => (i.estado_cocina || "pendiente") === "pendiente")) return "pendiente";
    if (target.some((i) => i.estado_cocina === "en_cocina")) return "en_cocina";
    return "listo";
  };

  // Visual timeline helper (separado del pago!):
  // Mesa/Retiro (3 pasos): 1 Pendiente -> 2 En preparación -> 3 Listo
  // Envío (4 pasos):       1 Pendiente -> 2 En preparación -> 3 Listo -> 4 Enviando
  const buildTimelineHtml = (items, tipo = "retiro", pedEstado = "") => {
    const est = getPedidoProgressEst(items);
    const isEnvio = tipo === "envio";
    const isRetiro = tipo === "retiro";
    let step = est === "pendiente" ? 1 : est === "en_cocina" ? 2 : 3;
    const allItemsReady = est === "listo" || est === "entregado";
    if (allItemsReady) {
      if (isEnvio) {
        if (pedEstado === "entregado") step = 6;
        else if (pedEstado === "enviando") step = 4;
      } else if (pedEstado === "entregado") {
        step = 5;
      }
    }
    const steps = isEnvio
      ? [[1, "Pendiente"], [2, "Preparación"], [3, "Listo"], [4, "Enviando"], [5, "Entregado"]]
      : [[1, "Pendiente"], [2, "En preparación"], [3, "Listo"], [4, isRetiro ? "Retirado" : "Entregado"]];
    return `<div class="tl ${isEnvio ? "tl-5" : "tl-4"}">${steps
      .map(([n, lbl]) => {
        const stCls = n === 1 ? "warn" : (n === 2 || (isEnvio && n === 4)) ? "prep" : "ok";
        const cls = n < step ? "done" : n === step ? `active ${stCls}` : "";
        return `<div class="tl-step ${cls}"><span class="tl-dot">${n < step ? "✓" : n}</span><span class="tl-lbl">${lbl}</span></div>`;
      })
      .join("")}</div>`;
  };

  // Helper: timeline compacto de 3 pasos para cada tanda cuando el pedido tiene 2+ tandas
  const buildTandaTimelineHtml = (tItems) => {
    const est = getPedidoProgressEst(tItems);
    const step = est === "pendiente" ? 1 : est === "en_cocina" ? 2 : 3;
    const steps = [
      [1, "Pendiente"],
      [2, "En preparación"],
      [3, "Listo"],
    ];
    return `<div class="tl tl-3">${steps
      .map(([n, lbl]) => {
        const stCls = n === 1 ? "warn" : n === 2 ? "prep" : "ok";
        const cls = n < step ? "done" : n === step ? `active ${stCls}` : "";
        return `<div class="tl-step ${cls}"><span class="tl-dot">${n < step ? "✓" : n}</span><span class="tl-lbl">${lbl}</span></div>`;
      })
      .join("")}</div>`;
  };

  // Helper: renderizar ítems agrupados por tanda (si hay 2+ tandas, cada una tiene su propia línea de pasos)
  const buildAccountBodyHtml = (items, { isGuest = false, pedId = "", tipo = "retiro", pedEstado = "" } = {}) => {
    const all = isGuest ? (items || []).filter((i) => !/\[URGENTE|REHACER\]/i.test(i.nota || "")) : (items || []);
    const tandas = [...new Set(all.map((i) => Number(i.tanda || 1)))].sort((a, b) => a - b);
    const renderLine = (it) => {
      const isRehacer = /\[URGENTE|REHACER\]/i.test(it.nota || "");
      const tagBarra = !isGuest && (it.destino || "cocina") === "barra" ? ` <span class="pill neutral" style="font-size:10px;padding:1px 6px">Barra</span>` : "";
      const tagUrg = isRehacer ? ` <span class="pill danger" style="font-size:10px;padding:1px 6px">Rehacer</span>` : "";
      const rehacerMode = rehacerModeCuentas.has(pedId);
      const canRehacer = !isGuest && rehacerMode && (it.destino || "cocina") === "cocina" && Number(it.precio || 0) > 0 && !isRehacer && (it.estado_cocina || "pendiente") !== "pendiente";
      const rehacerBtn = canRehacer ? `<button type="button" class="btn-rehacer" data-rehacer-item="${esc(it.id)}" title="Volver a cocina con Prioridad 1">↩ Rehacer</button>` : "";
      const nota = it.nota ? `<span class="item-subnota">${esc(it.nota)}</span>` : "";
      const priceCls = isGuest ? "money" : "money comanda-item-price";
      const priceTxt = Number(it.precio || 0) === 0 && isRehacer ? "Sin cargo" : fmtARS(Number(it.precio) * Number(it.cantidad));
      return `<div class="comanda-item-line"><span><span class="qty">${it.cantidad}x</span>${esc(fullItemName(it))}${tagBarra}${tagUrg}${rehacerBtn}${nota}</span><span class="${priceCls}">${priceTxt}</span></div>`;
    };
    const renderBarBtn = (tn, est, gItems) => {
      if (isGuest) return "";
      const ids = gItems.map((i) => i.id).filter(Boolean).join(",");
      if (est === "pendiente" || est === "en_cocina") {
        return `<button type="button" class="btn btn-ok btn-sm" data-set-items-est="${esc(ids)}" data-est="listo">✓ Listo</button>`;
      }
      return "";
    };
    const isPostreItem = (it) => {
      const p = state.productos.find((x) => x.id === it.producto_id);
      const cn = p ? catNameOf(p.categoria_id).toLowerCase() : "";
      const nm = (it.nombre || "").toLowerCase();
      return cn.includes("helado") || cn.includes("postre") || nm.includes("helado") || nm.includes("flan") || nm.includes("tiramis") || nm.includes("chocotorta");
    };
    const renderCompactSector = (tn, label, gItems, canAct) => {
      const est = getPedidoProgressEst(gItems);
      const estLbl = est === "pendiente" ? "Pendiente" : est === "en_cocina" ? "En preparación" : "Listo";
      const estCls = est === "pendiente" ? "warn" : est === "en_cocina" ? "info" : "ok";
      const btn = canAct ? renderBarBtn(tn, est, gItems) : "";
      return `<div class="tanda-block" style="margin-top:8px">
        <div class="tanda-head">
          <span class="tanda-title">${label}</span>
          <span class="pill ${estCls}">${estLbl}</span>
        </div>
        <div class="tanda-items">${gItems.map(renderLine).join("")}</div>
        ${btn ? `<div class="tanda-actions">${btn}</div>` : ""}
      </div>`;
    };
    const renderGroupedItems = (tn, gAll, prefix = "") => {
      const pfx = prefix ? `${prefix} · ` : "";
      const postres = gAll.filter((i) => isPostreItem(i));
      const bebidas = gAll.filter((i) => !isPostreItem(i) && (i.destino || "cocina") === "barra");
      const cocina = gAll.filter((i) => !isPostreItem(i) && (i.destino || "cocina") !== "barra");
      if (isGuest) {
        return `<div class="comanda-items">${gAll.map(renderLine).join("")}</div>`;
      }
      return [
        cocina.length ? renderCompactSector(tn, `${pfx}Cocina`, cocina, false) : "",
        bebidas.length ? renderCompactSector(tn, `${pfx}Bebidas`, bebidas, true) : "",
        postres.length ? renderCompactSector(tn, `${pfx}Postres / Helados`, postres, true) : "",
      ].filter(Boolean).join("");
    };
    if (tandas.length <= 1) {
      const tn = tandas[0] || 1;
      return `${buildTimelineHtml(all, tipo, pedEstado)}${renderGroupedItems(tn, all, "")}`;
    }
    return `${buildTimelineHtml(all, tipo, pedEstado)}` + tandas
      .map((tn) => {
        const tItems = all.filter((i) => Number(i.tanda || 1) === tn);
        const tLabel = `Tanda ${tn}${tn > 1 ? " · Agregado" : ""}`;
        return renderGroupedItems(tn, tItems, tLabel);
      })
      .join("");
  };

  // Helper: ¿este pedido pertenece al turno / día actual?
  const isPedidoInCurrentTurno = (p) => {
    const openC = getOpenCaja();
    if (openC) {
      return p.caja_id === openC.id || (!p.caja_id && p.created_at >= openC.abierta_at);
    }
    const today = todayIso();
    return !p.caja_id && String(p.created_at || "").slice(0, 10) === today;
  };

  // Render Cuentas (TODO lo consumido acumulado del TURNO ACTUAL — nunca mezcla cobrados de cierres anteriores)
  // -----------------------------------------------------------------------
  // 7. CUENTAS (COBRO, DEUDAS, ENTREGAS Y RESERVAS VINCULADAS)
  // -----------------------------------------------------------------------
  const renderCuentas = () => {
    const grid = document.getElementById("cuentas-grid");
    if (!grid) return;
    const sortNewestFirst = (arr) => arr.slice().sort((a, b) =>
      String(b.created_at || "").localeCompare(String(a.created_at || "")) || (Number(b.numero || 0) - Number(a.numero || 0))
    );
    const allValid = sortNewestFirst(state.pedidos.filter((p) => p.estado !== "cancelado"));
    // Sin cobrar: todos los pendientes (turno actual + si quedó alguno pendiente de un turno anterior)
    const abiertas = allValid.filter((p) => !p.pagado);
    // Cobradas: SOLO las del turno actual (no mezclar con cajas cerradas!)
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
        const bebTxt = waitBebidas.length
          ? ` · ${waitBebidas.length} con bebidas pendientes`
          : "";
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

    const setCnt = (id, n) => { const el = document.getElementById(id); if (el) el.textContent = n; };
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
    const list = ctaEstadoFilter === "todas"
      ? rawList.slice().sort((a, b) => {
          const fa = isPedidoFinished(a) ? 1 : 0;
          const fb = isPedidoFinished(b) ? 1 : 0;
          if (fa !== fb) return fa - fb;
          return String(b.created_at || "").localeCompare(String(a.created_at || "")) || (Number(b.numero || 0) - Number(a.numero || 0));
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
        const barActionBtn = onlyBarra && new Set(items.map((i) => Number(i.tanda || 1))).size <= 1
          ? ((barEst === "pendiente" || barEst === "en_cocina")
              ? `<button type="button" class="btn btn-ok btn-sm" data-set-barra-est="${esc(p.id)}" data-est="listo">✓ Listo</button>`
              : "")
          : "";
        const isAllPending = !p.pagado && items.length > 0 && items.every((i) => (i.estado_cocina || "pendiente") === "pendiente");
        const isAllReady = items.length > 0 && items.every((i) => i.estado_cocina === "listo" || i.estado_cocina === "entregado");
        const envioBtn = isAllReady && p.estado !== "entregado"
          ? (p.tipo === "envio"
              ? (p.estado === "enviando"
                  ? `<button type="button" class="btn btn-ok btn-sm" data-set-envio="${esc(p.id)}" data-est="entregado">✓ Entregado</button>`
                  : `<button type="button" class="btn btn-primary btn-sm" data-set-envio="${esc(p.id)}" data-est="enviando">🚚 Enviar</button>`)
              : `<button type="button" class="btn btn-ok btn-sm" data-set-envio="${esc(p.id)}" data-est="entregado">${p.tipo === "retiro" ? "✓ Retirado" : "✓ Entregado"}</button>`)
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
          : (p.estado === "enviando" && allItemsReady ? "en_cocina" : (progEst || "en_cocina"));
        const isEmptyRes = items.length === 0;
        const headPillCls = isEmptyRes
          ? "neutral"
          : (p.estado === "enviando" && allItemsReady)
            ? "info"
            : isDeliveredAll
              ? "ok"
              : (progEst === "pendiente" ? "warn" : progEst === "en_cocina" ? "info" : "ok");
        const headPillTxt = isEmptyRes ? "Sin ítems" : paidWait ? paidWait.pill : (p.estado === "enviando" && allItemsReady) ? "Enviando" : isDeliveredAll ? "Entregado" : p.pagado ? "Cobrada" : (progEst === "pendiente" ? "Pendiente" : progEst === "en_cocina" ? "Preparación" : "Abierta");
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

  // Render Carta (ABM) — con soporte de Categoría -> Subcategoría
  // -----------------------------------------------------------------------
  // 8. CARTA ABM (PRODUCTOS, CATEGORÍAS, STOCK Y SABORES DE HELADO)
  // -----------------------------------------------------------------------
  const renderStockPanel = () => {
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
    let grpList = stockFilter === "limitados" ? grpsLim : stockFilter === "agotados" ? grpsOut : grpsAll;
    const grpHtml = grpList.length ? `<div class="grp-block" style="border:1px solid var(--border);border-radius:14px;overflow:hidden;background:#FFFFFF;margin-bottom:12px">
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
    </div>` : "";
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
      const badge = isOut
        ? `<span class="pill danger">Agotado</span>`
        : isLim && stk <= 5
          ? `<span class="pill warn">Quedan ${stk}</span>`
          : "";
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

  const buildSaboresBlockHtml = (cartaQ = "", filterMode = "todos") => {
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

  let cartaCatFilter = "";
  const catTileImgFor = (name) => {
    const n = String(name || "").toLowerCase();
    if (n.includes("pizza")) return "/img/cat-pizzas.webp";
    if (n.includes("milanesa") || n.includes("plato del d")) return "/img/cat-milanesas.webp";
    if (n.includes("hamburg")) return "/img/cat-hamburguesas.webp";
    if (n.includes("papa")) return "/img/cat-papas.jpg";
    if (n.includes("empanada")) return "/img/cat-empanadas.webp";
    if (n.includes("helado") || n.includes("postre")) return "/img/helado-kilo.jpg";
    if (n.includes("infusi")) return "/img/cat-infusiones.jpg";
    if (n.includes("bebida") || n.includes("cerveza") || n.includes("trago") || n.includes("vino") || n.includes("lata")) return "/img/cat-bebidas.jpg";
    return "";
  };

  const renderCarta = () => {
    const cntProds = document.getElementById("carta-cnt-prods");
    const cntCats = document.getElementById("carta-cnt-cats");
    if (cntProds) cntProds.textContent = state.productos.length;
    if (cntCats) cntCats.textContent = state.categorias.length;
    renderStockPanel();
    const topCats = getTopCats();
    if (cartaCatFilter && !topCats.some((c) => c.id === cartaCatFilter)) cartaCatFilter = "";
    const cartaTilesEl = document.getElementById("carta-cat-tiles");
    if (cartaTilesEl) {
      cartaTilesEl.innerHTML =
        `<button type="button" class="staff-cat-tile is-all ${cartaCatFilter === "" ? "active" : ""}" data-carta-cat-pick=""><span>Todas</span></button>` +
        topCats
          .map((c) => {
            const img = catTileImgFor(c.nombre);
            return `<button type="button" class="staff-cat-tile ${cartaCatFilter === c.id ? "active" : ""}" data-carta-cat-pick="${esc(c.id)}" aria-label="${esc(c.nombre)}">
              ${img ? `<img src="${esc(img)}" alt="${esc(c.nombre)}" loading="lazy" />` : ""}
              <span>${esc(c.nombre)}</span>
            </button>`;
          })
          .join("");
    }
    const detActsEl = document.getElementById("carta-prods-det-acts");
    if (detActsEl) detActsEl.hidden = Boolean(cartaCatFilter);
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
    const actProds = state.productos.filter((p) => p.disponible);
    const inactProds = state.productos.filter((p) => !p.disponible);
    const pfAct = document.getElementById("pf-cnt-act");
    const pfInact = document.getElementById("pf-cnt-inact");
    const pfAll = document.getElementById("pf-cnt-all");
    if (pfAct) pfAct.textContent = actProds.length;
    if (pfInact) pfInact.textContent = inactProds.length;
    if (pfAll) pfAll.textContent = state.productos.length;
    const cartaQ = (document.getElementById("carta-search")?.value || "").trim().toLowerCase();
    const filteredProds = (prodsFilter === "activos" ? actProds : prodsFilter === "inactivos" ? inactProds : state.productos)
      .filter((p) => !cartaQ || `${p.nombre} ${catNameOf(p.categoria_id)}`.toLowerCase().includes(cartaQ));
    if (!filteredProds.length) {
      prodsEl.innerHTML = `<div class="empty-state">${cartaQ ? "Sin resultados para tu búsqueda." : prodsFilter === "inactivos" ? "No hay productos inactivos." : prodsFilter === "activos" ? "No hay productos activos." : "No hay productos cargados."}</div>`;
    } else {
      const eyeOpenSvg = `<svg class="ico-sm" style="width:15px;height:15px" viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
      const eyeOffSvg = `<svg class="ico-sm" style="width:15px;height:15px" viewBox="0 0 24 24"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;
      const renderProdRow = (p) => {
        const stkSrc = p.stock_grupo_id ? getStockGrupo(p.stock_grupo_id) : p;
        const stkBadge = stkSrc && stkSrc.stock_ilimitado === false
          ? (Number(stkSrc.stock || 0) <= 0 ? `<span class="pill danger">Agotado</span>` : `<span class="pill warn">Stock: ${Number(stkSrc.stock)}</span>`)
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
      const renderCatsList = cartaCatFilter ? topCats.filter((c) => c.id === cartaCatFilter) : topCats;
      renderCatsList.forEach((c, idx) => {
        const direct = filteredProds.filter((p) => p.categoria_id === c.id);
        const subsAll = getSubCats(c.id);
        const subs = subsAll.map((s) => ({ sub: s, items: filteredProds.filter((p) => p.categoria_id === s.id) })).filter((x) => x.items.length);
        const total = direct.length + subs.reduce((s, x) => s + x.items.length, 0);
        const isHeladoCat = /helado/i.test(c.nombre);
        if (!total && !isHeladoCat) return;
        let inner = direct.map(renderProdRow).join("");
        if (isHeladoCat) inner += buildSaboresBlockHtml(cartaQ, prodsFilter);
        subs.forEach((x) => {
          inner += `<div class="grp-subhead"><span>${esc(x.sub.nombre)}</span><span class="pill neutral">${x.items.length}</span></div>` + x.items.map(renderProdRow).join("");
          if (/helado/i.test(x.sub.nombre)) inner += buildSaboresBlockHtml(cartaQ, prodsFilter);
        });
        const isOpen = (cartaQ || cartaCatFilter) ? true : (hasExisting ? openIds.has(String(c.id)) : idx < 2);
        blocks.push(`<details class="grp-block" data-cat-id="${esc(c.id)}" ${isOpen ? "open" : ""}>
          <summary class="grp-head">
            <span class="grp-head-left"><span>${esc(c.nombre)}</span><span class="pill neutral">${total}</span></span>
          </summary>
          <div class="grp-rows">${inner}</div>
        </details>`);
      });

      const uncat = cartaCatFilter ? [] : filteredProds.filter((p) => !state.categorias.some((c) => c.id === p.categoria_id));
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

    // Selector de categoría en modal Producto (incluye subcategorías con prefijo padre)
    const prodCatOpts = [];
    topCats.forEach((c) => {
      prodCatOpts.push(`<option value="${esc(c.id)}">${esc(c.nombre)}</option>`);
      getSubCats(c.id).forEach((s) => {
        prodCatOpts.push(`<option value="${esc(s.id)}">${esc(c.nombre)} › ${esc(s.nombre)}</option>`);
      });
    });
    document.getElementById("prod-cat").innerHTML = prodCatOpts.join("");

    // Selector de categoría padre en modal Categoría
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

  // Render Resumen por Turno / Caja (soporta turnos nocturnos que cruzan medianoche)
  // -----------------------------------------------------------------------
  // 9. RESUMEN, CAJAS Y BALANCE HELADOS vs BODEGÓN
  // -----------------------------------------------------------------------
  const computeSectorBalance = (peds) => {
    const isReh = (it) => /\[URGENTE|REHACER\]/i.test(it.nota || "");
    const res = {
      helVendido: 0, helCobrado: 0, helPend: 0, helQty: 0,
      bodVendido: 0, bodCobrado: 0, bodPend: 0,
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

  const renderHeladosBalanceHtml = (peds) => {
    const b = computeSectorBalance(peds);
    const sizesArr = [...b.bySize.values()].sort((a, x) => x.qty - a.qty || x.total - a.total);
    const mediosLbls = [["efectivo", "Efectivo"], ["transferencia", "Transferencia"], ["mp", "Cta Dni"], ["tarjeta", "Tarjeta"]];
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

  const renderResumen = () => {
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
    if (helCard) helCard.innerHTML = renderHeladosBalanceHtml(turnoPeds);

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

  let currentCajaId = null;
  let cajaDetTab = "resumen";
  const expandedCajaPeds = new Set();

  const renderCajaDetalle = () => {
    const viewEl = document.getElementById("view-caja-detalle");
    const c = (state.cajas || []).find((x) => x.id === currentCajaId);
    if (!viewEl || !c) return;

    const peds = state.pedidos.filter((p) =>
      p.estado !== "cancelado" && (
        p.caja_id === c.id ||
        (!p.caja_id && p.created_at >= c.abierta_at && (!c.cerrada_at || p.created_at <= c.cerrada_at))
      )
    ).slice().sort((a, b) => Number(a.numero || 0) - Number(b.numero || 0));
    const pedIds = new Set(peds.map((p) => p.id));
    const allItems = state.items.filter((i) => pedIds.has(i.pedido_id));
    const isRehacerFn = (it) => /\[URGENTE|REHACER\]/i.test(it.nota || "");
    const soldItems = allItems.filter((i) => !isRehacerFn(i));
    const rehacerItems = allItems.filter(isRehacerFn);
    const pendPeds = peds.filter((p) => !p.pagado);
    const openC = getOpenCaja();
    const deudaTotal = pendPeds.reduce((s, p) => s + Number(p.total || 0), 0);

    // Ranking de productos vendidos (sin Rehacer $0 y con nombre completo)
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

    // Solo medios de pago con valor > 0
    const mediosActive = [
      ["efectivo", "Efectivo"], ["transferencia", "Transferencia"], ["mp", "Cta Dni"], ["tarjeta", "Tarjeta"],
    ].map(([k, lbl]) => ({
      lbl,
      sum: peds.filter((p) => p.pagado && p.medio_pago === k).reduce((s, p) => s + Number(p.total || 0), 0),
    })).filter((m) => m.sum > 0);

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
        ${renderHeladosBalanceHtml(peds)}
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

  const openCajaDetalle = (cajaId) => {
    currentCajaId = cajaId;
    cajaDetTab = "resumen";
    expandedCajaPeds.clear();
    renderCajaDetalle();
    goView("caja-detalle");
  };

  const renderUsuarios = () => {
    const box = document.getElementById("usuarios-list");
    if (!box) return;
    if (!isAdminUser()) {
      box.innerHTML = `<div class="empty-state">Solo el administrador (${esc(ADMIN_EMAIL)}) puede gestionar usuarios.</div>`;
      return;
    }
    if (!staffUsuarios.length) {
      box.innerHTML = `<div class="empty-state">No hay usuarios cargados.</div>`;
      return;
    }
    box.innerHTML = staffUsuarios.map((u) => {
      const isMain = String(u.email || "").toLowerCase() === ADMIN_EMAIL.toLowerCase();
      return `<div class="grp-row ${u.activo ? "" : "unavailable"}">
        <div class="grp-row-main">
          <div class="grp-row-title">
            <span>${esc(u.nombre || u.email)}</span>
            <span class="pill ${u.rol === "admin" ? "info" : "neutral"}">${esc(String(u.rol || "cajero").toUpperCase())}</span>
            ${u.pin ? `<span class="pill neutral">PIN</span>` : ""}
            ${u.activo ? "" : `<span class="pill danger">Inactivo</span>`}
          </div>
          <div class="grp-row-meta">${isMain ? esc(u.email) : (u.pin ? "Con PIN de 4 dígitos" : "Acceso rápido por nombre")}</div>
        </div>
        <div class="grp-row-right">
          <button type="button" class="act-btn" data-edit-usr="${esc(u.id)}" title="Editar">✎</button>
          ${!isMain ? `<button type="button" class="act-btn danger" data-del-usr="${esc(u.id)}" title="Eliminar">✕</button>` : `<span class="pill ok">Principal</span>`}
        </div>
      </div>`;
    }).join("");
  };

  // -----------------------------------------------------------------------
  // 10. INICIO (PANTALLA PRINCIPAL DE CLIENTE)
  // -----------------------------------------------------------------------
  const renderInicio = () => {
    const el = document.getElementById("view-inicio");
    if (!el) return;
    const isLoadingCfg = IS_GUEST_MODE && !localCfg.loaded;
    const anyOpenNow = isAnySectorOpenNow();
    const anyDelivery = localCfg.envios_activos !== false || localCfg.retiros_activos !== false;
    const statusCls = isLoadingCfg ? "" : anyOpenNow && anyDelivery ? "open" : "closed";
    const statusTxt = isLoadingCfg
      ? "⏳ Verificando horario…"
      : !anyOpenNow
        ? "🔴 Cerrado ahora · Podés ver la carta"
        : !anyDelivery
          ? ""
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

    const heladosOnlyIni = IS_GUEST_MODE && isHeladosOpenNow() && !isBodegonOpenNow();
    const catImgs = heladosOnlyIni
      ? [{ key: "helado", label: "Helados y Postres", img: "/img/helado-kilo.jpg" }]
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
          ${localCfg.mostrar_btns_inicio === true ? `<div class="ini-hero-btns">
            <button type="button" class="ini-btn-main" id="btn-ini-pedir">Retiro / Envío</button>
            <button type="button" class="ini-btn-ghost" id="btn-ini-carta">Ver carta (Comer aquí)</button>
          </div>` : ""}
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

      ${heladosOnlyIni ? "" : dailyHtml}
      ${localCfg.mostrar_mas_pedidos_inicio === true && !heladosOnlyIni ? featHtml : ""}

      ${localCfg.mostrar_combos_inicio === true && !heladosOnlyIni ? (() => {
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

  const renderAll = () => {
    const cajaClosedLocal = !IS_GUEST_MODE && !getOpenCaja();
    document.body.classList.toggle("caja-cerrada", cajaClosedLocal);
    const localBanner = document.getElementById("local-status-banner");
    if (localBanner && !IS_GUEST_MODE) {
      if (cajaClosedLocal) {
        localBanner.hidden = false;
        localBanner.className = "local-banner closed";
        localBanner.innerHTML = `<span>🔒 <strong>Caja cerrada</strong> — no se pueden cargar pedidos hasta abrir la caja en Resumen.</span>`;
      } else if (localBanner.textContent.includes("Caja cerrada")) {
        localBanner.hidden = true;
      }
    }
    updateBadges();
    renderPos();
    if (IS_GUEST_MODE && currentView === "inicio") renderInicio();
    renderComandas();
    renderCuentas();
    renderCarta();
    renderResumen();
    renderUsuarios();
    renderBackups();
    renderReservas();
  };

  // -----------------------------------------------------------------------
  // 11. RESERVAS DE MESAS Y RESPALDOS EN SUPABASE
  // -----------------------------------------------------------------------
  const renderReservas = () => {
    const today = todayIso();
    const todayActive = reservasList.filter((r) => r.fecha === today && r.estado !== "cancelada");
    const todayPers = todayActive.reduce((s, r) => s + Number(r.personas || 0), 0);
    const badge = document.getElementById("res-today-badge");
    if (badge) {
      badge.textContent = todayActive.length ? `${todayActive.length} res. · ${todayPers} pers.` : "0 pers.";
      badge.className = `pill ${todayActive.length ? "ok" : "neutral"}`;
    }
    const fEl = document.getElementById("res-fecha-filter");
    const selDate = (fEl?.value || today);
    if (fEl && !fEl.value) fEl.value = today;
    const dayAll = reservasList.filter((r) => r.fecha === selDate).slice().sort((a, b) => String(a.hora || "").localeCompare(String(b.hora || "")));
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

  const renderBackups = () => {
    const el = document.getElementById("backups-list");
    if (!el) return;
    if (!isAdminUser()) { el.innerHTML = ""; return; }
    if (!cartaBackups.length) {
      el.innerHTML = `<div class="empty-state" style="padding:10px 0;font-size:0.84rem">Todavía no guardaste ningún respaldo en Supabase.</div>`;
      return;
    }
    el.innerHTML = cartaBackups.map((b) => {
      const cntP = Array.isArray(b.datos?.productos) ? b.datos.productos.length : 0;
      const cntC = Array.isArray(b.datos?.categorias) ? b.datos.categorias.length : 0;
      const d = b.created_at ? new Date(b.created_at) : null;
      const when = d && !Number.isNaN(d.getTime())
        ? `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`
        : "";
      return `<div class="grp-row" style="padding:9px 10px;border:1px solid var(--border);border-radius:10px;margin-bottom:8px;flex-wrap:wrap;gap:8px">
        <div class="grp-row-main">
          <div class="grp-row-title"><span>${esc(b.nombre)}</span></div>
          <div style="font-size:0.78rem;color:var(--muted)">${esc(when)} · ${cntC} cat · ${cntP} prod</div>
        </div>
        <div class="grp-row-right" style="gap:6px">
          <button type="button" class="btn btn-primary btn-sm" data-backup-restore="${esc(b.id)}" style="padding:4px 9px;font-size:0.76rem">Restaurar</button>
          <button type="button" class="btn btn-ghost btn-sm" data-backup-dl="${esc(b.id)}" style="padding:4px 8px;font-size:0.76rem">JSON</button>
          <button type="button" class="act-btn danger" data-backup-del="${esc(b.id)}" title="Eliminar">✕</button>
        </div>
      </div>`;
    }).join("");
  };

  // -----------------------------------------------------------------------
  // 12. ROLES Y NAVEGACIÓN ENTRE VISTAS
  // -----------------------------------------------------------------------
  const applyRole = (role, navigate = true) => {
    if (IS_GUEST_MODE) {
      currentRole = "cliente";
      document.body.dataset.role = "cliente";
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", "#E86A17");
      const bnPos = document.getElementById("bn-pos-lbl");
      if (bnPos) bnPos.textContent = "Carta";
      const bnCartLbl = document.getElementById("bn-cart-lbl");
      if (bnCartLbl) bnCartLbl.textContent = "Carrito";
      const bnMyLbl = document.getElementById("bn-my-lbl");
      if (bnMyLbl) bnMyLbl.textContent = "Seguimiento";
      if (navigate) goView(currentRole === "encargado" ? "cuentas" : "pos");
      return;
    }
    currentRole = ["mesero", "encargado"].includes(role) ? role : "encargado";
    localStorage.setItem(ROLE_KEY, currentRole);
    document.body.dataset.role = currentRole;
    document.querySelectorAll("[data-set-role]").forEach((b) => {
      b.classList.toggle("active", b.dataset.setRole === currentRole);
    });
    if (navigate) goView(currentRole === "encargado" ? "cuentas" : "pos");
  };

  // Navigation
  const TITLES = {
    inicio: ["Inicio", "Bodegón · Castilla"],
    pos: [IS_GUEST_MODE ? "Hacer pedido" : "Nuevo pedido", IS_GUEST_MODE ? "Elegí tus platos y enviá el pedido" : "Elegí platos, mirá el total y pasá la comanda digital"],
    comandas: ["Cocina", "Solo comida pendiente de preparar, por tanda"],
    cuentas: ["Cuentas", "Todo lo consumido (comida + bebidas) listo para cobrar"],
    micuenta: ["Seguimiento", "Seguimiento en vivo de tus pedidos"],
    carta: ["Carta", "Productos, precios, categorías y stock"],
    resumen: ["Resumen", "Total vendido y cobrado por medio de pago"],
    "caja-detalle": ["Historial", "Detalle completo del turno"],
    usuarios: ["Ajustes", "Estado del local y QR de la carta"],
  };
  let currentView = "pos";
  const viewHistory = [];
  const pushNavState = (tag) => {
    try { history.pushState({ synaux: tag, view: currentView }, ""); } catch (_) {}
  };
  const goView = (v, fromPop = false) => {
    if (!fromPop && v !== currentView) {
      viewHistory.push(currentView);
      if (viewHistory.length > 20) viewHistory.shift();
      try { history.pushState({ synaux: "view", view: v }, ""); } catch (_) {}
    }
    currentView = v;
    try { sessionStorage.setItem(IS_GUEST_MODE ? "as_view_guest" : "as_view_staff", v); } catch (_) {}
    document.querySelectorAll(".view").forEach((el) => (el.hidden = el.id !== `view-${v}`));
    document.querySelectorAll("[data-view]").forEach((b) => b.classList.toggle("active", b.dataset.view === v));
    const [t, s] = TITLES[v] || TITLES.pos;
    document.getElementById("topbar-title").textContent = t;
    document.getElementById("topbar-sub").textContent = s;
    document.getElementById("sidebar").classList.remove("open");
    document.getElementById("sidebar-scrim").classList.remove("open");
    closeMoreMenu();
    if (v === "carta" && !IS_GUEST_MODE && currentRole === "mesero") {
      document.getElementById("carta-panel-prods").hidden = true;
      document.getElementById("carta-panel-cats").hidden = true;
      const sp = document.getElementById("carta-panel-stock");
      if (sp) sp.hidden = false;
      renderStockPanel();
      document.getElementById("topbar-title").textContent = "Stock";
      document.getElementById("topbar-sub").textContent = "Control rápido de disponibilidad";
    } else if (v === "carta" && !IS_GUEST_MODE) {
      const actTab = document.querySelector("#carta-tabs .com-tab.active")?.dataset.cartaTab || "productos";
      document.getElementById("carta-panel-prods").hidden = actTab !== "productos";
      document.getElementById("carta-panel-cats").hidden = actTab !== "categorias";
      const sp = document.getElementById("carta-panel-stock");
      if (sp) sp.hidden = actTab !== "stock";
    }
    if (v !== "carta") document.querySelectorAll("[data-open-stock]").forEach((b) => b.classList.remove("active"));
    if (v === "inicio") renderInicio();
    if (!fromPop && document.getElementById("cart-card")?.classList.contains("mobile-open")) {
      document.getElementById("cart-card").classList.remove("mobile-open");
      document.getElementById("cart-scrim")?.classList.remove("mobile-open");
    }
    document.getElementById("bn-cart-btn")?.classList.remove("active");
  };
  const closeMoreMenu = () => {
    const mm = document.getElementById("more-menu");
    const ms = document.getElementById("more-menu-scrim");
    if (mm) mm.hidden = true;
    if (ms) ms.hidden = true;
  };

  // Soporte botón/gesto "Atrás" del celular (no cierra la app: cierra modal/panel o vuelve de vista)
  window.addEventListener("popstate", () => {
    // 1. Cerrar modal abierto (prioridad)
    const openModals = [...document.querySelectorAll(".modal-backdrop:not([hidden])")];
    if (openModals.length) {
      openModals[openModals.length - 1].hidden = true;
      return;
    }
    // 2. Cerrar panel lateral de pedido
    const cartEl = document.getElementById("cart-card");
    if (cartEl && cartEl.classList.contains("mobile-open")) {
      cartEl.classList.remove("mobile-open");
      document.getElementById("cart-scrim")?.classList.remove("mobile-open");
      return;
    }
    // 3. Cerrar menú lateral
    const sideEl = document.getElementById("sidebar");
    if (sideEl && sideEl.classList.contains("open")) {
      sideEl.classList.remove("open");
      document.getElementById("sidebar-scrim")?.classList.remove("open");
      return;
    }
    // 4. Volver a la vista anterior
    const prev = viewHistory.pop();
    if (prev && prev !== currentView) {
      goView(prev, true);
      return;
    }
    const home = IS_GUEST_MODE ? "inicio" : currentRole === "encargado" ? "cuentas" : "pos";
    if (currentView !== home) {
      goView(home, true);
      return;
    }
    // Mantener estado base para evitar cierre accidental con el primer gesto atrás
    try { history.pushState({ synaux: "root", view: home }, ""); } catch (_) {}
  });

  // Mobile sidebar + cart drawer
  document.getElementById("btn-menu").addEventListener("click", () => {
    document.getElementById("sidebar").classList.add("open");
    document.getElementById("sidebar-scrim").classList.add("open");
    pushNavState("sidebar");
  });
  document.getElementById("sidebar-scrim").addEventListener("click", () => {
    document.getElementById("sidebar").classList.remove("open");
    document.getElementById("sidebar-scrim").classList.remove("open");
  });
  const closeCartDrawer = () => {
    document.getElementById("cart-card").classList.remove("mobile-open");
    document.getElementById("cart-scrim")?.classList.remove("mobile-open");
    document.getElementById("bn-cart-btn")?.classList.remove("active");
    document.querySelectorAll('.bn-item[data-view="pos"]').forEach((b) => b.classList.toggle("active", currentView === "pos"));
  };
  const openCartDrawer = () => {
    if (currentView !== "pos") goView("pos", false);
    document.getElementById("cart-card").classList.add("mobile-open");
    document.getElementById("cart-scrim")?.classList.add("mobile-open");
    document.querySelectorAll(".bn-item").forEach((b) => b.classList.remove("active"));
    document.getElementById("bn-cart-btn")?.classList.add("active");
    pushNavState("cart");
  };
  document.getElementById("mobile-cart-bar").addEventListener("click", openCartDrawer);
  document.getElementById("bn-cart-btn")?.addEventListener("click", () => {
    closeMoreMenu();
    openCartDrawer();
  });
  document.getElementById("bn-more-btn")?.addEventListener("click", () => {
    const mm = document.getElementById("more-menu");
    const ms = document.getElementById("more-menu-scrim");
    if (!mm || !ms) return;
    const willOpen = mm.hidden;
    mm.hidden = !willOpen;
    ms.hidden = !willOpen;
  });
  document.getElementById("more-menu-scrim")?.addEventListener("click", closeMoreMenu);
  document.getElementById("btn-cart-close-mob").addEventListener("click", closeCartDrawer);
  document.getElementById("cart-scrim")?.addEventListener("click", closeCartDrawer);

  // Search & tipo tabs
  document.getElementById("pos-search").addEventListener("input", renderPos);
  document.getElementById("cart-tipo-tabs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tipo]");
    if (!b) return;
    cartTipo = b.dataset.tipo;
    document.querySelectorAll("#cart-tipo-tabs button").forEach((x) => x.classList.toggle("active", x === b));
    syncCartHoraVisibility();
    clearCartHoraErr();
  });
  document.getElementById("cart-pago-tabs")?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-cpago]");
    if (!b) return;
    cartPago = b.dataset.cpago;
    document.querySelectorAll("#cart-pago-tabs button").forEach((x) => x.classList.toggle("active", x === b));
  });
  syncCartHoraVisibility();
  document.getElementById("btn-cart-clear").addEventListener("click", () => {
    cart = [];
    renderPos();
  });

  const syncAddingMode = () => {
    const editPed = editingPedidoId ? state.pedidos.find((x) => x.id === editingPedidoId) : null;
    if (!editPed) editingPedidoId = null;
    const ped = appendingPedidoId
      ? (IS_GUEST_MODE ? myGuestData.find((x) => x.id === appendingPedidoId) : state.pedidos.find((x) => x.id === appendingPedidoId))
      : null;
    if (!ped) appendingPedidoId = null;
    const banner = document.getElementById("cart-adding-banner");
    const meta = document.querySelector(".cart-meta");
    const btnConf = document.getElementById("btn-confirm-order");
    const headTitle = document.getElementById("cart-head-title");
    if (editPed) {
      banner.hidden = false;
      document.getElementById("cart-adding-label").textContent = `Editando pedido #${editPed.numero}${editPed.cliente ? ` · ${editPed.cliente}` : ""}`;
      headTitle.textContent = `Editar #${editPed.numero}`;
      meta.hidden = false;
      btnConf.textContent = `Guardar cambios #${editPed.numero}`;
    } else if (ped) {
      banner.hidden = false;
      document.getElementById("cart-adding-label").textContent = `Sumando al #${ped.numero}${ped.cliente ? ` · ${ped.cliente}` : ""}`;
      headTitle.textContent = `Agregar al #${ped.numero}`;
      meta.hidden = true;
      btnConf.textContent = `Sumar al pedido #${ped.numero}`;
    } else {
      banner.hidden = true;
      headTitle.textContent = "Orden actual";
      meta.hidden = false;
      btnConf.textContent = "Confirmar pedido";
    }
  };
  document.getElementById("btn-cancel-adding").addEventListener("click", () => {
    appendingPedidoId = null;
    editingPedidoId = null;
    cart = [];
    clearCartNotas();
    document.getElementById("cart-cliente").value = "";
    const dInp = document.getElementById("cart-direccion");
    if (dInp) dInp.value = "";
    syncAddingMode();
    renderPos();
  });

  // Validaciones de campos obligatorios en carrito
  const setFieldErr = (inputId, errId, msg) => {
    const inp = document.getElementById(inputId);
    const err = document.getElementById(errId);
    if (inp) inp.classList.add("input-invalid");
    if (err) { err.textContent = msg; err.hidden = false; }
  };
  const clearFieldErr = (inputId, errId) => {
    const inp = document.getElementById(inputId);
    const err = document.getElementById(errId);
    if (inp) inp.classList.remove("input-invalid");
    if (err) { err.hidden = true; err.textContent = ""; }
  };
  const clearCartHoraErr = () => {
    clearFieldErr("cart-hora", "err-cart-hora");
    clearFieldErr("cart-aviso", "err-cart-aviso");
    clearFieldErr("cart-direccion", "err-cart-dir");
  };
  document.getElementById("cart-cliente").addEventListener("input", () => clearFieldErr("cart-cliente", "err-cart-cliente"));
  document.getElementById("cart-direccion")?.addEventListener("input", () => clearFieldErr("cart-direccion", "err-cart-dir"));
  document.getElementById("cart-hora")?.addEventListener("input", () => clearFieldErr("cart-hora", "err-cart-hora"));
  document.getElementById("cart-aviso")?.addEventListener("input", () => clearFieldErr("cart-aviso", "err-cart-aviso"));

  // Confirmar pedido (o sumar ítems a un pedido abierto sin cobrar)
  document.getElementById("btn-confirm-order").addEventListener("click", async () => {
    if (!cart.length) { toast("Agregá al menos un plato."); return; }
    if (!editingPedidoId) {
      const stkErrAll = checkCartStockAll();
      if (stkErrAll) { toast(stkErrAll); return; }
    }
    if (!IS_GUEST_MODE && !appendingPedidoId && !editingPedidoId && !getOpenCaja()) {
      toast("Abrí la caja primero en Resumen para cargar pedidos.");
      return;
    }
    if (!appendingPedidoId) {
      clearFieldErr("cart-cliente", "err-cart-cliente");
      clearCartHoraErr();
      let firstBad = null;

      const cliInp = document.getElementById("cart-cliente");
      if (!cliInp.value.trim()) {
        setFieldErr("cart-cliente", "err-cart-cliente", IS_GUEST_MODE && cartTipo !== "mesa" ? "Ingresá tu nombre." : "Ingresá el nombre o N° de mesa.");
        firstBad = firstBad || cliInp;
      }

      if (cartTipo === "envio") {
        const dirInp = document.getElementById("cart-direccion");
        if (!dirInp || !dirInp.value.trim()) {
          setFieldErr("cart-direccion", "err-cart-dir", "Indicá la dirección de envío.");
          firstBad = firstBad || dirInp;
        }
      }

      if (cartTipo !== "mesa") {
        const horaInp = document.getElementById("cart-hora");
        if (!horaInp || !horaInp.value.trim()) {
          const msg = cartTipo === "envio" ? "Indicá la hora de envío." : "Indicá la hora de retiro.";
          setFieldErr("cart-hora", "err-cart-hora", msg);
          firstBad = firstBad || horaInp;
        }
        if (!IS_GUEST_MODE) {
          const avisoInp = document.getElementById("cart-aviso");
          const avisoVal = parseInt(avisoInp?.value || "", 10);
          if (Number.isNaN(avisoVal) || avisoVal < 5 || avisoVal > 180) {
            setFieldErr("cart-aviso", "err-cart-aviso", "Entre 5 y 180 min.");
            firstBad = firstBad || avisoInp;
          }
        }
      }

      if (firstBad) {
        firstBad.focus();
        toast("Completá los campos obligatorios.");
        return;
      }
    }
    const btn = document.getElementById("btn-confirm-order");
    await runLocked("confirm-order", btn, "Guardando…", async () => {
      // MODO: Sumar ítems a un pedido existente sin cobrar (Cliente o Cajero/Mesero)
      if (appendingPedidoId && IS_GUEST_MODE) {
        const ref = myGuestOrders.find((o) => o.id === appendingPedidoId);
        if (!ref) { appendingPedidoId = null; syncAddingMode(); return; }
        const rpcItems = cart.map((it) => ({ producto_id: it.producto_id, cantidad: it.cantidad, nota: it.nota || "", tamano: it.tamano || "" }));
        const { data, error } = await sbClient.rpc("cliente_agregar_items", {
          p_id: ref.id,
          p_token: ref.token,
          p_items: rpcItems,
        });
        if (error || !data) { toast(error?.message || "No se pudo sumar al pedido."); return; }
        appendingPedidoId = null;
        cart = [];
        syncAddingMode();
        closeCartDrawer();
        renderPos();
        await loadMyGuestOrders();
        goView("micuenta");
        toast(`Sumado al pedido #${data.numero} · Nuevo total ${fmtARS(data.total)}`);
        return;
      }
      if (appendingPedidoId) {
        const ped = state.pedidos.find((x) => x.id === appendingPedidoId);
        if (!ped) { appendingPedidoId = null; syncAddingMode(); return; }
        const addedTotal = cart.reduce((s, it) => s + Number(it.precio) * Number(it.cantidad), 0);
        const newTotal = Math.round((Number(ped.total || 0) + addedTotal) * 100) / 100;
        const pedItems = state.items.filter((i) => i.pedido_id === ped.id);
        const maxTanda = pedItems.reduce((m, i) => Math.max(m, Number(i.tanda || 1)), 1);
        const lastTandaStarted = pedItems.some((i) => Number(i.tanda || 1) === maxTanda && (i.estado_cocina || "pendiente") !== "pendiente");
        const nextTanda = lastTandaStarted ? maxTanda + 1 : maxTanda;
        let newItems = cart.map((it, idx) => ({
          id: `it${Date.now()}_${idx}`,
          pedido_id: ped.id,
          producto_id: isUuid(it.producto_id) ? it.producto_id : null,
          nombre: it.nombre,
          precio: it.precio,
          cantidad: it.cantidad,
          nota: it.nota || "",
          destino: prodDestinoOf(it.producto_id),
          tanda: nextTanda,
          estado_cocina: "pendiente",
        }));
        if (sbClient && sbUser && isUuid(ped.id)) {
          const rows = newItems.map((it) => ({
            user_id: sbUser.id, pedido_id: ped.id, producto_id: it.producto_id,
            nombre: it.nombre, precio: it.precio, cantidad: it.cantidad, nota: it.nota || "",
            destino: it.destino, tanda: it.tanda, estado_cocina: "pendiente",
          }));
          const { data: iData, error: iErr } = await sbClient.from("pedido_items").insert(rows).select();
          if (iErr) { toast(`Error al sumar ítems: ${iErr.message}`); return; }
          const pedPatch = { total: newTotal };
          if (ped.estado === "entregado" || ped.estado === "enviando") pedPatch.estado = "pendiente";
          const { error: uErr } = await sbClient.from("pedidos").update(pedPatch).eq("id", ped.id);
          if (uErr) { toast(`Error al actualizar total: ${uErr.message}`); return; }
          if (iData) newItems = iData;
        }
        const sentToKitchen = newItems.some((it) => it.destino === "cocina");
        state.items.push(...newItems);
        ped.total = newTotal;
        if (ped.estado === "entregado" || ped.estado === "enviando") ped.estado = "pendiente";
        appendingPedidoId = null;
        cart = [];
        syncAddingMode();
        closeCartDrawer();
        saveLocal();
        renderAll();
        toast(
          sentToKitchen
            ? (lastTandaStarted
                ? `Tanda ${nextTanda} enviada a cocina · Cuenta #${ped.numero} (${fmtARS(newTotal)})`
                : `Sumado al pedido #${ped.numero} (sigue en pendiente) · ${fmtARS(newTotal)}`)
            : `Bebidas sumadas a la cuenta #${ped.numero} (${fmtARS(newTotal)})`
        );
        goView(sentToKitchen ? "comandas" : "cuentas");
        return;
      }

      // MODO: Editar pedido pendiente (antes de que pase a preparación)
      if (editingPedidoId) {
        const ped = state.pedidos.find((x) => x.id === editingPedidoId);
        if (!ped) { editingPedidoId = null; syncAddingMode(); return; }
        const curItems = state.items.filter((i) => i.pedido_id === ped.id);
        const stillPending = !ped.pagado && curItems.every((i) => (i.estado_cocina || "pendiente") === "pendiente");
        if (!stillPending) {
          toast("El pedido ya está en preparación y no se puede editar. Usá + Agregar.");
          editingPedidoId = null;
          syncAddingMode();
          renderAll();
          return;
        }
        const cliente = document.getElementById("cart-cliente").value.trim();
        const direccion = cartTipo === "envio" ? (document.getElementById("cart-direccion")?.value.trim() || "") : "";
        const mesa_o_dir = cartTipo === "envio" ? direccion : cliente;
        const nota = collectCartNotas();
        const hora_entrega = cartTipo !== "mesa" ? (document.getElementById("cart-hora")?.value || null) : null;
        const aviso_min = Math.max(5, Math.min(180, parseInt(document.getElementById("cart-aviso")?.value || "30", 10) || 30));
        const total = Math.round(cart.reduce((s, it) => s + Number(it.precio) * Number(it.cantidad), 0) * 100) / 100;
        let updatedItems = cart.map((it, idx) => ({
          id: `it${Date.now()}_${idx}`,
          pedido_id: ped.id,
          producto_id: isUuid(it.producto_id) ? it.producto_id : null,
          nombre: it.nombre,
          precio: it.precio,
          cantidad: it.cantidad,
          nota: it.nota || "",
          destino: prodDestinoOf(it.producto_id),
          tanda: 1,
          estado_cocina: "pendiente",
        }));
        if (sbClient && sbUser && isUuid(ped.id)) {
          const { error: uErr } = await withTimeout(
            sbClient.from("pedidos").update({ cliente, tipo: cartTipo, mesa_o_dir, hora_entrega, aviso_min, total, nota }).eq("id", ped.id),
            12000
          );
          if (uErr) { toast(`Error al actualizar pedido: ${uErr.message}`); return; }
          const { error: dErr } = await withTimeout(
            sbClient.from("pedido_items").delete().eq("pedido_id", ped.id),
            12000
          );
          if (dErr) { toast(`Error al actualizar ítems: ${dErr.message}`); return; }
          const rows = updatedItems.map((it) => ({
            user_id: sbUser.id, pedido_id: ped.id, producto_id: it.producto_id,
            nombre: it.nombre, precio: it.precio, cantidad: it.cantidad, nota: it.nota || "",
            destino: it.destino, tanda: 1, estado_cocina: "pendiente",
          }));
          const { data: iData, error: iErr } = await withTimeout(
            sbClient.from("pedido_items").insert(rows).select(),
            12000
          );
          if (iErr) { toast(`Error al guardar ítems: ${iErr.message}`); return; }
          if (iData) updatedItems = iData;
        }
        Object.assign(ped, { cliente, tipo: cartTipo, mesa_o_dir, hora_entrega, aviso_min, total, nota });
        state.items = state.items.filter((i) => i.pedido_id !== ped.id).concat(updatedItems);
        editingPedidoId = null;
        cart = [];
        document.getElementById("cart-cliente").value = "";
        clearCartNotas();
        const dInp = document.getElementById("cart-direccion");
        if (dInp) dInp.value = "";
        const hEl = document.getElementById("cart-hora");
        if (hEl) hEl.value = defaultHoraPlus45();
        syncAddingMode();
        closeCartDrawer();
        saveLocal();
        renderAll();
        goView("cuentas");
        toast(`Pedido #${ped.numero} actualizado (${fmtARS(total)}) ✓`);
        return;
      }

      // MODO CLIENTE (visitante sin login): envía por RPC segura a Supabase
      if (IS_GUEST_MODE) {
        if (!sbClient) { toast("Sin conexión al servidor."); return; }
        const cliente = document.getElementById("cart-cliente").value.trim();
        const pagoNota = cartTipo === "envio"
          ? (cartPago === "transferencia" ? "Pago: Transferencia (esperando comprobante)" : cartPago === "mp" ? "Pago: Cta Dni (esperando comprobante)" : "Pago: Efectivo")
          : "";
        const nota = [collectCartNotas(), pagoNota].filter(Boolean).join(" | ");
        const direccion = cartTipo === "envio" ? (document.getElementById("cart-direccion")?.value.trim() || "") : "";
        const hora_entrega = cartTipo !== "mesa" ? (document.getElementById("cart-hora")?.value || null) : null;
        const rpcItems = cart.map((it) => ({ producto_id: it.producto_id, cantidad: it.cantidad, nota: it.nota || "", tamano: it.tamano || "" }));
        const { data, error } = await withTimeout(
          sbClient.rpc("cliente_crear_pedido", {
            p_cliente: cliente,
            p_tipo: cartTipo,
            p_nota: nota,
            p_items: rpcItems,
            p_hora_entrega: hora_entrega,
            p_direccion: direccion || null,
          }),
          12000
        );
        if (error || !data) {
          toast(error?.message || "No se pudo enviar el pedido.");
          return;
        }
        myGuestOrders.unshift({ id: data.id, token: data.client_token, numero: data.numero });
        saveMyOrders(myGuestOrders);
        if (cartTipo !== "mesa" && hora_entrega) {
          myGuestHoras[data.id] = { initial: hora_entrega, last: hora_entrega, changed: false };
          saveMyHoras(myGuestHoras);
        }
        try {
          if (IS_GUEST_MODE && "Notification" in window && Notification.permission === "default") {
            Notification.requestPermission().catch(() => {});
          }
        } catch (_) {}
        const cartSnapshot = cart.map((it) => ({ ...it }));
        const tipoSnap = cartTipo;
        const dirSnap = direccion;
        const horaSnap = hora_entrega;
        cart = [];
        clearCartNotas();
        const dInp = document.getElementById("cart-direccion");
        if (dInp) dInp.value = "";
        const hEl = document.getElementById("cart-hora");
        if (hEl) hEl.value = defaultHoraPlus45();
        closeCartDrawer();
        renderPos();
        goView("micuenta");
        toast(`¡Pedido #${data.numero} enviado! Total ${fmtARS(data.total)}`);
        lastGuestWaUrl = buildGuestWaUrl({
          id: data.id,
          token: data.client_token,
          numero: data.numero,
          cliente,
          tipo: tipoSnap,
          hora_entrega: horaSnap,
          mesa_o_dir: dirSnap,
          items: cartSnapshot,
          total: data.total,
          pago: tipoSnap === "envio" ? cartPago : "",
        });
        document.getElementById("wac-title").textContent = `¡Pedido #${data.numero} recibido!`;
        const tipoTxt = tipoSnap === "mesa" ? "Mesa" : tipoSnap === "envio" ? "Envío" : "Retiro";
        document.getElementById("wac-summary").innerHTML =
          `<strong>${tipoTxt}</strong>${tipoSnap !== "mesa" && horaSnap ? ` · ${esc(horaSnap)} hs` : ""}<br>` +
          `Nombre: <strong>${esc(cliente)}</strong><br>` +
          (tipoSnap === "envio" && dirSnap ? `Dirección: <strong>${esc(dirSnap)}</strong><br>` : "") +
          `Total: <strong class="money">${fmtARS(data.total)}</strong>`;
        document.getElementById("modal-wa-cliente").hidden = false;
        pushNavState("modal");
        loadMyGuestOrders().catch(() => {});
        return;
      }

      const cliente = document.getElementById("cart-cliente").value.trim();
      const direccion = cartTipo === "envio" ? (document.getElementById("cart-direccion")?.value.trim() || "") : "";
      const mesa_o_dir = cartTipo === "envio" ? direccion : cliente;
      const nota = collectCartNotas();
      const hora_entrega = cartTipo !== "mesa" ? (document.getElementById("cart-hora")?.value || null) : null;
      const aviso_min = Math.max(5, Math.min(180, parseInt(document.getElementById("cart-aviso")?.value || "30", 10) || 30));
      const total = cart.reduce((s, it) => s + Number(it.precio) * Number(it.cantidad), 0);
      const nextNum = state.pedidos.reduce((m, p) => Math.max(m, Number(p.numero || 0)), 0) + 1;
      const nowIso = new Date().toISOString();
      const openC = getOpenCaja();
      const genToken = () =>
        (window.crypto && crypto.randomUUID ? crypto.randomUUID().replace(/-/g, "") : `${Date.now()}${Math.random().toString(16).slice(2)}`);
      const client_token = genToken();
      const ped = {
        id: `pd${Date.now()}`,
        caja_id: openC ? openC.id : null,
        numero: nextNum,
        cliente,
        tipo: cartTipo,
        mesa_o_dir,
        hora_entrega,
        aviso_min,
        estado: "pendiente",
        pagado: false,
        medio_pago: null,
        total,
        nota,
        creado_por: activeStaff || "",
        client_token,
        created_at: nowIso,
      };
      const newItems = cart.map((it, idx) => ({
        id: `it${Date.now()}_${idx}`,
        pedido_id: ped.id,
        producto_id: isUuid(it.producto_id) ? it.producto_id : null,
        nombre: it.nombre,
        precio: it.precio,
        cantidad: it.cantidad,
        nota: it.nota || "",
        destino: prodDestinoOf(it.producto_id),
        tanda: 1,
        estado_cocina: "pendiente",
      }));

      if (sbClient && sbUser) {
        const { data: pData, error: pErr } = await withTimeout(
          sbClient.from("pedidos").insert({
            user_id: sbUser.id, caja_id: openC && isUuid(openC.id) ? openC.id : null,
            numero: nextNum, cliente, tipo: cartTipo, mesa_o_dir,
            hora_entrega, aviso_min, creado_por: activeStaff || "", client_token,
            estado: "pendiente", pagado: false, total, nota,
          }).select().single(),
          12000
        );
        if (pErr) { toast(`Error al guardar pedido: ${pErr.message}`); return; }
        ped.id = pData.id;
        ped.created_at = pData.created_at;
        const rows = newItems.map((it) => ({
          user_id: sbUser.id, pedido_id: ped.id, producto_id: it.producto_id,
          nombre: it.nombre, precio: it.precio, cantidad: it.cantidad, nota: it.nota || "",
          destino: it.destino, tanda: 1, estado_cocina: "pendiente",
        }));
        const { data: iData, error: iErr } = await withTimeout(
          sbClient.from("pedido_items").insert(rows).select(),
          12000
        );
        if (iErr) { toast(`Error al guardar ítems: ${iErr.message}`); return; }
        newItems.splice(0, newItems.length, ...(iData || []));
      }

      state.pedidos.unshift(ped);
      state.items.push(...newItems);
      for (const it of newItems) {
        if (it.producto_id) await adjustProductStock(it.producto_id, -Number(it.cantidad || 1), it.nombre);
      }
      cart = [];
      document.getElementById("cart-cliente").value = "";
      clearCartNotas();
      const dInp = document.getElementById("cart-direccion");
      if (dInp) dInp.value = "";
      const hEl = document.getElementById("cart-hora");
      if (hEl) hEl.value = defaultHoraPlus45();
      if (!IS_GUEST_MODE) {
        cartTipo = "mesa";
        document.querySelectorAll("#cart-tipo-tabs button").forEach((x) => x.classList.toggle("active", x.dataset.tipo === "mesa"));
        syncCartHoraVisibility();
      }
      closeCartDrawer();
      saveLocal();
      renderAll();
      toast(`Pedido #${ped.numero} creado (${fmtARS(total)})`);
      if (currentRole === "mesero") {
        toast(`Pedido #${ped.numero} enviado a cocina ✓`);
      } else {
        openComandaModal(ped);
      }
    });
  });

  // Cobrar modal
  document.getElementById("cob-methods").addEventListener("click", (e) => {
    const b = e.target.closest("[data-pm]");
    if (!b) return;
    chosenPayMethod = b.dataset.pm;
    document.querySelectorAll("#cob-methods button").forEach((x) => x.classList.toggle("active", x === b));
  });
  document.getElementById("btn-cob-confirm").addEventListener("click", async () => {
    const p = state.pedidos.find((x) => x.id === chargingPedidoId);
    if (!p) return;
    const btn = document.getElementById("btn-cob-confirm");
    await runLocked("cobrar", btn, "Cobrando…", async () => {
      const cobEntWrap = document.getElementById("cob-entregado-wrap");
      const cobEntChk = document.getElementById("cob-entregado-chk");
      const markDelivered = Boolean(cobEntWrap && !cobEntWrap.hidden && cobEntChk?.checked);
      const patch = { pagado: true, medio_pago: chosenPayMethod };
      if (markDelivered) patch.estado = "entregado";
      if (sbClient && sbUser && isUuid(p.id)) {
        const { error } = await sbClient.from("pedidos").update(patch).eq("id", p.id);
        if (error) { toast(`Error al cobrar: ${error.message}`); return; }
      }
      p.pagado = true;
      p.medio_pago = chosenPayMethod;
      if (markDelivered) p.estado = "entregado";
      // Si el pedido pertenecía a una caja cerrada, actualizar también sus totales guardados
      const oldCaja = p.caja_id ? state.cajas.find((c) => c.id === p.caja_id && c.estado === "cerrada") : null;
      if (oldCaja) {
        const cPeds = state.pedidos.filter((x) => x.estado !== "cancelado" && x.caja_id === oldCaja.id);
        const newCob = cPeds.filter((x) => x.pagado).reduce((s, x) => s + Number(x.total || 0), 0);
        const newVend = cPeds.reduce((s, x) => s + Number(x.total || 0), 0);
        oldCaja.total_cobrado = newCob;
        oldCaja.total_vendido = newVend;
        if (sbClient && sbUser && isUuid(oldCaja.id)) {
          await sbClient.from("cajas").update({ total_cobrado: newCob, total_vendido: newVend }).eq("id", oldCaja.id);
        }
      }
      saveLocal();
      document.getElementById("modal-cobrar").hidden = true;
      renderAll();
      toast(`Pedido #${p.numero} cobrado${markDelivered ? " y entregado" : ""} (${pmLabel(chosenPayMethod)})`);
    });
  });

  // Editar horario prometido (Retiro/Envío) — solo staff/admin
  document.getElementById("form-hora").addEventListener("submit", async (e) => {
    e.preventDefault();
    const p = state.pedidos.find((x) => x.id === editingHoraPedidoId);
    if (!p) return;
    const hora_entrega = document.getElementById("fh-hora").value || null;
    if (!hora_entrega) { toast("Elegí un horario."); return; }
    const aviso_min = Math.max(5, Math.min(180, parseInt(document.getElementById("fh-aviso").value || "30", 10) || 30));
    const btn = e.currentTarget.querySelector('button[type="submit"]');
    await runLocked("form-hora", btn, "Guardando…", async () => {
      if (sbClient && sbUser && isUuid(p.id)) {
        const { error } = await sbClient.from("pedidos").update({ hora_entrega, aviso_min }).eq("id", p.id);
        if (error) { toast(`Error: ${error.message}`); return; }
      }
      p.hora_entrega = hora_entrega;
      p.aviso_min = aviso_min;
      alertedHoras.delete(p.id);
      saveLocal();
      document.getElementById("modal-hora").hidden = true;
      renderAll();
      toast(p.tipo === "envio"
        ? `Horario actualizado: ${hora_entrega} hs · Cliente notificado en Mi cuenta ✓`
        : `Horario actualizado: ${hora_entrega} hs`);
    });
  });

  // Categoría ABM
  document.getElementById("btn-new-cat").addEventListener("click", () => {
    editingCatId = null;
    document.getElementById("cat-modal-title").textContent = "Nueva categoría";
    document.getElementById("form-cat").reset();
    document.getElementById("cat-destino").value = "cocina";
    const parEl = document.getElementById("cat-parent");
    if (parEl) parEl.value = "";
    renderCarta();
    document.getElementById("modal-cat").hidden = false;
  });
  document.getElementById("form-cat").addEventListener("submit", async (e) => {
    e.preventDefault();
    const nombre = document.getElementById("cat-nombre").value.trim();
    const destino = document.getElementById("cat-destino").value || "cocina";
    const parent_id = document.getElementById("cat-parent")?.value || null;
    if (!nombre) { toast("Ingresá un nombre."); return; }
    const btn = e.currentTarget.querySelector('button[type="submit"]');
    await runLocked("form-cat", btn, "Guardando…", async () => {
      if (editingCatId) {
        const c = state.categorias.find((x) => x.id === editingCatId);
        if (c) {
          if (sbClient && sbUser && isUuid(c.id)) {
            const { error } = await sbClient.from("categorias").update({ nombre, destino, parent_id: isUuid(parent_id) ? parent_id : null }).eq("id", c.id);
            if (error) { toast(`Error: ${error.message}`); return; }
          }
          c.nombre = nombre;
          c.destino = destino;
          c.parent_id = parent_id;
        }
        toast("Categoría actualizada");
      } else {
        const entry = { id: `c${Date.now()}`, nombre, destino, parent_id, orden: state.categorias.length, activo: true };
        if (sbClient && sbUser) {
          const { data, error } = await sbClient.from("categorias").insert({ user_id: sbUser.id, nombre, destino, parent_id: isUuid(parent_id) ? parent_id : null, orden: entry.orden }).select().single();
          if (error) { toast(`Error: ${error.message}`); return; }
          if (data) entry.id = data.id;
        }
        state.categorias.push(entry);
        toast("Categoría creada");
      }
      saveLocal();
      document.getElementById("modal-cat").hidden = true;
      renderAll();
    });
  });

  const syncProdSizesVis = () => {
    const wrap = document.getElementById("prod-sizes-wrap");
    if (!wrap) return;
    const catId = document.getElementById("prod-cat")?.value || "";
    const isMila = /milanesa/i.test(catNameOf(catId));
    wrap.hidden = !isMila;
  };
  document.getElementById("prod-cat")?.addEventListener("change", syncProdSizesVis);

  // Producto ABM
  document.getElementById("btn-new-prod").addEventListener("click", () => {
    editingProdId = null;
    document.getElementById("prod-modal-title").textContent = "Nuevo producto";
    const pdNew = document.getElementById("btn-prod-del");
    if (pdNew) pdNew.hidden = true;
    document.getElementById("form-prod").reset();
    document.getElementById("prod-disp").checked = true;
    syncProdSizesVis();
    const prev = document.getElementById("prod-img-preview");
    if (prev) { prev.hidden = true; prev.src = ""; }
    document.getElementById("modal-prod").hidden = false;
  });
  document.getElementById("prod-img")?.addEventListener("input", (e) => {
    const url = e.target.value.trim();
    const prev = document.getElementById("prod-img-preview");
    if (!prev) return;
    if (url) { prev.src = url; prev.hidden = false; } else { prev.hidden = true; prev.src = ""; }
  });
  document.getElementById("form-prod").addEventListener("submit", async (e) => {
    e.preventDefault();
    const nombre = document.getElementById("prod-nombre").value.trim();
    const categoria_id = document.getElementById("prod-cat").value || null;
    const precio = parseFloat(document.getElementById("prod-precio").value);
    const descripcion = (document.getElementById("prod-desc")?.value || "").trim();
    const parseOptPrice = (id) => {
      const v = (document.getElementById(id)?.value || "").trim();
      if (!v) return null;
      const n = Number(v);
      return Number.isNaN(n) || n <= 0 ? null : n;
    };
    const precio_p1 = parseOptPrice("prod-p1");
    const precio_p2 = parseOptPrice("prod-p2");
    const precio_p4 = parseOptPrice("prod-p4");
    const imagen_url = (document.getElementById("prod-img")?.value || "").trim();
    const disponible = document.getElementById("prod-disp").checked;
    if (!nombre || Number.isNaN(precio) || precio < 0) { toast("Completá nombre y precio válido."); return; }
    const btn = e.currentTarget.querySelector('button[type="submit"]');
    await runLocked("form-prod", btn, "Guardando…", async () => {
      if (editingProdId) {
        const p = state.productos.find((x) => x.id === editingProdId);
        if (p) {
          if (sbClient && sbUser && isUuid(p.id)) {
            const { error } = await sbClient.from("productos").update({ nombre, categoria_id, precio, descripcion, imagen_url, disponible, precio_p1, precio_p2, precio_p4 }).eq("id", p.id);
            if (error) { toast(`Error: ${error.message}`); return; }
          }
          Object.assign(p, { nombre, categoria_id, precio, descripcion, imagen_url, disponible, precio_p1, precio_p2, precio_p4 });
        }
        toast("Producto actualizado");
      } else {
        const entry = { id: `pr${Date.now()}`, nombre, categoria_id, precio, descripcion, imagen_url, disponible, precio_p1, precio_p2, precio_p4 };
        if (sbClient && sbUser) {
          const { data, error } = await sbClient.from("productos").insert({ user_id: sbUser.id, nombre, categoria_id: isUuid(categoria_id) ? categoria_id : null, precio, descripcion, imagen_url, disponible, precio_p1, precio_p2, precio_p4 }).select().single();
          if (error) { toast(`Error: ${error.message}`); return; }
          if (data) entry.id = data.id;
        }
        state.productos.push(entry);
        toast("Producto creado");
      }
      saveLocal();
      document.getElementById("modal-prod").hidden = true;
      renderAll();
    });
  });

  // Global delegated clicks
  document.addEventListener("click", async (e) => {
    const roleBtn = e.target.closest("[data-set-role]");
    if (roleBtn) {
      if (!canSwitchRoles()) {
        toast("Tu usuario no tiene permiso para cambiar de puesto.");
        return;
      }
      applyRole(roleBtn.dataset.setRole, true);
      document.getElementById("sidebar").classList.remove("open");
      document.getElementById("sidebar-scrim").classList.remove("open");
      toast(`Puesto: ${roleBtn.dataset.setRole.charAt(0).toUpperCase() + roleBtn.dataset.setRole.slice(1)}`);
      return;
    }
    const bannerPedir = e.target.closest("#btn-banner-pedir");
    if (bannerPedir) {
      guestBrowseOnly = false;
      try { sessionStorage.setItem("as_welcome_done", "1"); sessionStorage.removeItem("as_browse_only"); } catch (_) {}
      syncLocalConfigUI();
      renderPos();
      renderInicio();
      toast("Modo Retiro / Envío activado ✓");
      return;
    }
    const detAct = e.target.closest("[data-details-act]");
    if (detAct) {
      const targetId = detAct.dataset.detailsTarget;
      const shouldOpen = detAct.dataset.detailsAct === "expand";
      const box = document.getElementById(targetId);
      if (box) box.querySelectorAll("details").forEach((d) => { d.open = shouldOpen; });
      return;
    }

    const renderVarModal = (grpKey) => {
      const grp = window.__lastVarGroups?.get(grpKey);
      if (!grp) return;
      window.__activeVarGroupKey = grpKey;
      document.getElementById("vp-title").textContent = grp.title;
      const subEl = document.getElementById("vp-sub");
      const totalInGrp = grp.items.reduce((s, x) => s + cart.filter((c) => c.producto_id === x.prod.id).reduce((cs, c) => cs + Number(c.cantidad || 0), 0), 0);
      if (subEl) subEl.textContent = totalInGrp > 0 ? `${totalInGrp} en tu pedido · Tocá para sumar o quitar` : `${grp.items.length} opciones · Elegí variedad`;
      const body = document.getElementById("vp-opts");
      const showPr = localCfg.ocultar_precios !== true;
      const canOrderAny = isAnySectorOpenNow() && (localCfg.envios_activos !== false || localCfg.retiros_activos !== false) && !guestBrowseOnly;
      const SIZE_RE = /\b(\d+(?:[.,]\d+)?\s*(?:ml|lts?|lt|l|cc))\b/i;
      const sorted = grp.items.slice().sort((a, b) => {
        const sa = SIZE_RE.exec(a.varLbl)?.[1] || "";
        const sb = SIZE_RE.exec(b.varLbl)?.[1] || "";
        return sa.localeCompare(sb) || a.varLbl.localeCompare(b.varLbl);
      });
      const qtyFor = (pid, sz = "") => {
        const ck = sz ? `${pid}__p${sz}` : pid;
        return cart.filter((c) => c.cartKey === ck).reduce((s, c) => s + Number(c.cantidad || 0), 0);
      };
      const rowsHtml = sorted.map(({ prod, varLbl }) => {
        const hasP = Number(prod.precio || 0) > 0;
        const canAdd = canOrderAny && hasP && canGuestOrderProd(prod);
        const sizeMatch = SIZE_RE.exec(varLbl);
        const sizeTxt = sizeMatch ? sizeMatch[1].replace(/\s+/g, " ") : "";
        const cleanLbl = sizeMatch ? (varLbl.replace(SIZE_RE, "").replace(/\s{2,}/g, " ").trim() || "Común") : varLbl;
        const mSizes = [
          Number(prod.precio_p1 || 0) > 0 ? { k: "1", lbl: "1 pers", price: Number(prod.precio_p1) } : null,
          Number(prod.precio_p2 || 0) > 0 ? { k: "2", lbl: "2 pers", price: Number(prod.precio_p2) } : null,
          Number(prod.precio_p4 || 0) > 0 ? { k: "4", lbl: "4 pers", price: Number(prod.precio_p4) } : null,
        ].filter(Boolean);
        if (mSizes.length) {
          return `<div class="vp-mila-block">
            <div class="vp-mila-head">${esc(cleanLbl)}</div>
            <div class="vp-mila-sizes">
              ${mSizes.map((s) => {
                const qSz = qtyFor(prod.id, s.k);
                return `<div class="vp-size-wrap ${qSz > 0 ? "is-picked" : ""}">
                  <button type="button" class="vp-size-btn ${qSz > 0 ? "active" : ""}" data-vp-pick="${esc(prod.id)}" data-vp-size="${s.k}" ${canAdd ? "" : "disabled"}>
                    ${qSz > 0 ? `<span class="vp-sb-qty">${qSz}</span>` : ""}
                    <span class="vp-sb-lbl">${s.lbl}</span>
                    ${showPr ? `<strong class="money vp-sb-price">${fmtARS(s.price)}</strong>` : ""}
                  </button>
                  ${qSz > 0 ? `<button type="button" class="vp-sb-minus" data-vp-dec="${esc(prod.id)}" data-vp-size="${s.k}" aria-label="Quitar uno">−</button>` : ""}
                </div>`;
              }).join("")}
            </div>
          </div>`;
        }
        const qOne = qtyFor(prod.id, "");
        const prTxt = !showPr ? "" : (hasP ? `<strong class="money vp-opt-price">${fmtARS(prod.precio)}</strong>` : `<span class="dish-no-price">No disponible</span>`);
        return `<div class="vp-opt-row ${qOne > 0 ? "is-picked" : ""}">
          <div class="vp-opt-left">
            <span class="vp-opt-name">${esc(cleanLbl)}</span>
            ${sizeTxt ? `<span class="vp-size-pill">${esc(sizeTxt)}</span>` : ""}
          </div>
          <div class="vp-opt-right">
            ${prTxt}
            ${canAdd ? (qOne > 0
              ? `<div class="vp-qty-ctrl"><button type="button" data-vp-dec="${esc(prod.id)}" data-vp-size="">−</button><strong>${qOne}</strong><button type="button" data-vp-pick="${esc(prod.id)}" data-vp-size="">+</button></div>`
              : `<button type="button" class="vp-opt-add" data-vp-pick="${esc(prod.id)}" data-vp-size="" aria-label="Agregar">+</button>`) : ""}
          </div>
        </div>`;
      }).join("");
      body.innerHTML = rowsHtml + (canOrderAny ? `<button type="button" class="btn btn-primary" data-close="modal-variant-pick" style="width:100%;justify-content:center;margin-top:4px;border-radius:12px;padding:11px">${totalInGrp > 0 ? `Listo (${totalInGrp} en tu pedido)` : "Cerrar"}</button>` : "");
    };

    const openVg = e.target.closest("[data-open-vargroup]");
    if (openVg) {
      renderVarModal(openVg.dataset.openVargroup);
      document.getElementById("modal-variant-pick").hidden = false;
      pushNavState("modal");
      return;
    }
    const vpDec = e.target.closest("[data-vp-dec]");
    if (vpDec) {
      const pid = vpDec.dataset.vpDec;
      const sz = vpDec.dataset.vpSize || "";
      const cartKey = sz ? `${pid}__p${sz}` : pid;
      const idx = cart.findIndex((c) => c.cartKey === cartKey);
      if (idx >= 0) {
        if (cart[idx].cantidad > 1) cart[idx].cantidad -= 1;
        else cart.splice(idx, 1);
      }
      renderPos();
      if (window.__activeVarGroupKey) renderVarModal(window.__activeVarGroupKey);
      return;
    }
    const vpPick = e.target.closest("[data-vp-pick]");
    if (vpPick) {
      const p = state.productos.find((x) => x.id === vpPick.dataset.vpPick);
      const sz = vpPick.dataset.vpSize || "";
      if (!p || Number(p.precio || 0) <= 0) return;
      if (!isAnySectorOpenNow() || (localCfg.envios_activos === false && localCfg.retiros_activos === false) || guestBrowseOnly || !canGuestOrderProd(p)) return;
      const szPrice = sz === "1" ? Number(p.precio_p1 || p.precio) : sz === "2" ? Number(p.precio_p2 || p.precio) : sz === "4" ? Number(p.precio_p4 || p.precio) : Number(p.precio);
      const szLbl = sz === "1" ? "Para 1" : sz === "2" ? "Para 2" : sz === "4" ? "Para 4" : "";
      const finalName = szLbl ? `${p.nombre} (${szLbl})` : p.nombre;
      const cartKey = sz ? `${p.id}__p${sz}` : p.id;
      const ex = cart.find((c) => c.cartKey === cartKey);
      if (ex) ex.cantidad += 1;
      else cart.push({ cartKey, producto_id: p.id, nombre: finalName, precio: szPrice, cantidad: 1, nota: "", tamano: sz });
      renderPos();
      if (window.__activeVarGroupKey) renderVarModal(window.__activeVarGroupKey);
      toast(`${finalName} agregado ✓`);
      return;
    }

    const openPd = e.target.closest("[data-open-plato-dia]");
    if (openPd) {
      const pdCat = state.categorias.find((c) => /^plato del d[ií]a$/i.test((c.nombre || "").trim()));
      const opts = pdCat ? state.productos.filter((p) => p.categoria_id === pdCat.id && p.disponible && !isStockOut(p) && Number(p.precio) > 0) : [];
      const body = document.getElementById("plato-dia-opts");
      if (!body || !opts.length) return;
      body.innerHTML = opts.map((p) => `<button type="button" class="pd-opt-card" data-pd-pick="${esc(p.id)}">
        <div class="pd-opt-main">
          <div class="pd-opt-title">${esc(p.nombre)}</div>
          ${p.descripcion ? `<div class="pd-opt-desc">${esc(p.descripcion)}</div>` : ""}
        </div>
        <div class="pd-opt-right">
          <strong class="money pd-opt-price">${fmtARS(p.precio)}</strong>
          <span class="pd-opt-add" aria-hidden="true">+</span>
        </div>
      </button>`).join("");
      document.getElementById("modal-plato-dia").hidden = false;
      pushNavState("modal");
      return;
    }
    const pdPick = e.target.closest("[data-pd-pick]");
    if (pdPick) {
      const p = state.productos.find((x) => x.id === pdPick.dataset.pdPick);
      document.getElementById("modal-plato-dia").hidden = true;
      if (!p) return;
      if (!isAnySectorOpenNow() || (localCfg.envios_activos === false && localCfg.retiros_activos === false) || guestBrowseOnly || !canGuestOrderProd(p)) {
        activeCatFilter = "__comidas__";
        renderPos();
        goView("pos");
        return;
      }
      cart.push({ cartKey: p.id, producto_id: p.id, nombre: p.nombre, precio: p.precio, cantidad: 1, nota: "" });
      renderPos();
      toast(`${p.nombre} agregado al pedido ✓`);
      return;
    }

    const iniPedir = e.target.closest("#btn-ini-pedir");
    if (iniPedir) {
      guestBrowseOnly = false;
      try { sessionStorage.setItem("as_welcome_done", "1"); sessionStorage.removeItem("as_browse_only"); } catch (_) {}
      syncLocalConfigUI();
      goView("pos");
      return;
    }
    const iniCarta = e.target.closest("#btn-ini-carta");
    if (iniCarta) {
      guestBrowseOnly = true;
      cart = [];
      try { sessionStorage.setItem("as_welcome_done", "1"); sessionStorage.setItem("as_browse_only", "1"); } catch (_) {}
      syncLocalConfigUI();
      renderPos();
      goView("pos");
      return;
    }
    const iniCat = e.target.closest("[data-ini-cat]");
    if (iniCat) {
      const kw = iniCat.dataset.iniCat.toLowerCase();
      const match = getTopCats().find((c) => c.nombre.toLowerCase().includes(kw));
      if (IS_GUEST_MODE) {
        if (match) {
          const mn = (match.nombre || "").toLowerCase();
          if (mn.includes("postre") || mn.includes("helado")) activeCatFilter = "__postres__";
          else if (mn.includes("bebida") || match.destino === "barra") activeCatFilter = "__bebidas__";
          else activeCatFilter = "__comidas__";
        } else {
          activeCatFilter = kw.includes("helado") || kw.includes("postre") ? "__postres__" : kw.includes("bebida") || kw.includes("infusion") ? "__bebidas__" : "__comidas__";
        }
      } else {
        activeCatFilter = match ? match.id : "";
      }
      renderPos();
      goView("pos");
      if (IS_GUEST_MODE && match) {
        setTimeout(() => {
          document.getElementById(`sec-${match.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 120);
      }
      return;
    }
    const scrollSec = e.target.closest("[data-scroll-sec]");
    if (scrollSec) {
      document.getElementById(scrollSec.dataset.scrollSec)?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    const iniAdd = e.target.closest("[data-ini-add]");
    if (iniAdd) {
      const p = state.productos.find((x) => x.id === iniAdd.dataset.iniAdd);
      if (!p || Number(p.precio || 0) <= 0) return;
      if (IS_GUEST_MODE && (!isAnySectorOpenNow() || (localCfg.envios_activos === false && localCfg.retiros_activos === false))) {
        toast("Por el momento no tomamos pedidos online. Podés ver la carta.");
        goView("pos");
        return;
      }
      if (IS_GUEST_MODE && !canGuestOrderProd(p)) {
        toast(isHeladoProd(p) ? "Helados cerrado por el momento." : "Bodegón cerrado — solo Helados disponible.");
        return;
      }
      if (IS_GUEST_MODE && guestBrowseOnly) {
        toast("Tocá 'Retiro / Envío' arriba para hacer tu pedido.");
        return;
      }
      if (needsHeladoFlavors(p)) {
        openHeladoModal(p);
        return;
      }
      if (catDestinoOf(p.categoria_id) === "cocina" && String(p.descripcion || "").trim()) {
        openPersonalizarModal(p);
        return;
      }
      const ex = cart.find((c) => (c.cartKey || c.producto_id) === p.id);
      if (ex) ex.cantidad += 1;
      else cart.push({ cartKey: p.id, producto_id: p.id, nombre: p.nombre, precio: p.precio, cantidad: 1, nota: "" });
      renderPos();
      toast(`${p.nombre} agregado al carrito ✓`);
      return;
    }

    const iniGo = e.target.closest("[data-ini-go]");
    if (iniGo) { goView(iniGo.dataset.iniGo); return; }

    const openStockBtn = e.target.closest("[data-open-stock]");
    if (openStockBtn) {
      goView("carta");
      document.querySelectorAll("[data-open-stock]").forEach((b) => b.classList.add("active"));
      return;
    }

    const navBtn = e.target.closest("[data-view]");
    if (navBtn) { goView(navBtn.dataset.view); return; }
    const closeBtn = e.target.closest("[data-close]");
    if (closeBtn) { document.getElementById(closeBtn.dataset.close).hidden = true; return; }

    const openCajaBtn = e.target.closest("[data-open-caja]");
    if (openCajaBtn) { openCajaDetalle(openCajaBtn.dataset.openCaja); return; }

    const cjdBack = e.target.closest("[data-cjd-back]");
    if (cjdBack) { goView("resumen"); return; }
    const cjdTab = e.target.closest("[data-cjd-tab]");
    if (cjdTab) {
      cajaDetTab = cjdTab.dataset.cjdTab;
      renderCajaDetalle();
      return;
    }
    const cjdPedToggle = e.target.closest("[data-cjd-ped-toggle]");
    if (cjdPedToggle) {
      const pid = cjdPedToggle.dataset.cjdPedToggle;
      if (expandedCajaPeds.has(pid)) expandedCajaPeds.delete(pid);
      else expandedCajaPeds.add(pid);
      renderCajaDetalle();
      return;
    }

    const moveCajaBtn = e.target.closest("[data-move-caja]");
    if (moveCajaBtn) {
      const openC = getOpenCaja();
      const pedId = moveCajaBtn.dataset.moveCaja;
      const p = state.pedidos.find((x) => x.id === pedId);
      if (!openC || !p) { toast("Abrí una caja primero para pasar este pedido."); return; }
      if (sbClient && sbUser && isUuid(p.id) && isUuid(openC.id)) {
        const { error } = await sbClient.from("pedidos").update({ caja_id: openC.id }).eq("id", p.id);
        if (error) { toast(`Error: ${error.message}`); return; }
      }
      p.caja_id = openC.id;
      saveLocal();
      renderAll();
      if (currentView === "caja-detalle") renderCajaDetalle();
      document.getElementById("modal-caja-detalle").hidden = true;
      toast(`Pedido #${p.numero} pasado a la caja de hoy ✓`);
      return;
    }

    const ajTabBtn = e.target.closest("[data-aj-tab]");
    if (ajTabBtn) {
      const tab = ajTabBtn.dataset.ajTab;
      document.querySelectorAll("#ajustes-tabs button").forEach((x) => x.classList.toggle("active", x === ajTabBtn));
      ["local", "qr", "equipo", "respaldo"].forEach((k) => {
        const el = document.getElementById(`aj-panel-${k}`);
        if (el) el.hidden = k !== tab;
      });
      return;
    }

    const cartaTabBtn = e.target.closest("[data-carta-tab]");
    if (cartaTabBtn) {
      const tab = cartaTabBtn.dataset.cartaTab;
      document.querySelectorAll("#carta-tabs button").forEach((x) => x.classList.toggle("active", x === cartaTabBtn));
      document.getElementById("carta-panel-prods").hidden = tab !== "productos";
      document.getElementById("carta-panel-cats").hidden = tab !== "categorias";
      const sp = document.getElementById("carta-panel-stock");
      if (sp) sp.hidden = tab !== "stock";
      if (tab === "stock") renderStockPanel();
      return;
    }
    const prodsFiltBtn = e.target.closest("[data-prods-filter]");
    if (prodsFiltBtn) {
      prodsFilter = prodsFiltBtn.dataset.prodsFilter;
      document.querySelectorAll("#prods-filter-tabs button").forEach((x) => x.classList.toggle("active", x === prodsFiltBtn));
      renderCarta();
      return;
    }
    const stockFiltBtn = e.target.closest("[data-stock-filter]");
    if (stockFiltBtn) {
      stockFilter = stockFiltBtn.dataset.stockFilter;
      document.querySelectorAll("#stock-filter-tabs button").forEach((x) => x.classList.toggle("active", x === stockFiltBtn));
      renderStockPanel();
      return;
    }
    const sgrpToggle = e.target.closest("[data-sgrp-toggle]");
    if (sgrpToggle) {
      const g = getStockGrupo(sgrpToggle.dataset.sgrpToggle);
      if (!g) return;
      const nextIlim = !(g.stock_ilimitado !== false);
      const nextStk = !nextIlim && Number(g.stock || 0) <= 0 ? 10 : Number(g.stock || 0);
      g.stock_ilimitado = nextIlim;
      g.stock = nextStk;
      if (sbClient && sbUser && isUuid(g.id)) {
        const { error } = await sbClient.from("stock_grupos").update({ stock_ilimitado: nextIlim, stock: nextStk }).eq("id", g.id);
        if (error) { toast(`Error: ${error.message}`); return; }
      }
      saveLocal(); renderAll();
      toast(`${g.nombre}: ${nextIlim ? "Stock libre" : `Stock limitado (${nextStk})`}`);
      return;
    }
    const sgrpInc = e.target.closest("[data-sgrp-inc]");
    if (sgrpInc) {
      const g = getStockGrupo(sgrpInc.dataset.sgrpInc);
      if (!g) return;
      g.stock = Math.max(0, Number(g.stock || 0) + 1);
      if (sbClient && sbUser && isUuid(g.id)) await sbClient.from("stock_grupos").update({ stock: g.stock }).eq("id", g.id);
      saveLocal(); renderAll(); return;
    }
    const sgrpDec = e.target.closest("[data-sgrp-dec]");
    if (sgrpDec) {
      const g = getStockGrupo(sgrpDec.dataset.sgrpDec);
      if (!g) return;
      g.stock = Math.max(0, Number(g.stock || 0) - 1);
      if (sbClient && sbUser && isUuid(g.id)) await sbClient.from("stock_grupos").update({ stock: g.stock }).eq("id", g.id);
      saveLocal(); renderAll(); return;
    }
    const stockToggle = e.target.closest("[data-stock-toggle]");
    if (stockToggle) {
      const p = state.productos.find((x) => x.id === stockToggle.dataset.stockToggle);
      if (!p) return;
      const nextIlim = !(p.stock_ilimitado !== false);
      const nextStk = !nextIlim && Number(p.stock || 0) <= 0 ? 10 : Number(p.stock || 0);
      p.stock_ilimitado = nextIlim;
      p.stock = nextStk;
      if (sbClient && sbUser && isUuid(p.id)) {
        const { error } = await sbClient.from("productos").update({ stock_ilimitado: nextIlim, stock: nextStk }).eq("id", p.id);
        if (error) { toast(`Error: ${error.message}`); return; }
      }
      saveLocal();
      renderAll();
      toast(`${p.nombre}: ${nextIlim ? "Stock libre" : `Stock limitado (${nextStk})`}`);
      return;
    }
    const stockInc = e.target.closest("[data-stock-inc]");
    if (stockInc) {
      const p = state.productos.find((x) => x.id === stockInc.dataset.stockInc);
      if (!p) return;
      await adjustProductStock(p.id, 1);
      saveLocal();
      renderAll();
      return;
    }
    const stockDec = e.target.closest("[data-stock-dec]");
    if (stockDec) {
      const p = state.productos.find((x) => x.id === stockDec.dataset.stockDec);
      if (!p) return;
      await adjustProductStock(p.id, -1);
      saveLocal();
      renderAll();
      return;
    }

    const swTake = e.target.closest("#btn-switch-takeaway");
    if (swTake) {
      guestBrowseOnly = false;
      syncLocalConfigUI();
      toast("Ya podés armar tu pedido para retiro o envío ✓");
      return;
    }

    const catPick = e.target.closest("[data-cat-pick]");
    if (catPick) {
      activeCatFilter = catPick.dataset.catPick;
      activeSubCatFilter = "";
      renderPos();
      document.getElementById("pos-menu-grid")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      return;
    }
    const subFilt = e.target.closest("[data-sub-filter]");
    if (subFilt) {
      const val = subFilt.dataset.subFilter;
      activeSubCatFilter = (val && val === activeSubCatFilter) ? "" : val;
      renderPos();
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    const ctaToggle = e.target.closest("[data-toggle-cta]");
    if (ctaToggle) {
      const id = ctaToggle.dataset.toggleCta;
      const card = ctaToggle.closest(".comanda-card");
      if (expandedCuentas.has(id)) {
        expandedCuentas.delete(id);
        if (card) card.classList.add("is-collapsed");
        ctaToggle.setAttribute("aria-expanded", "false");
      } else {
        expandedCuentas.add(id);
        if (card) card.classList.remove("is-collapsed");
        ctaToggle.setAttribute("aria-expanded", "true");
      }
      return;
    }

    const ctaFilt = e.target.closest("[data-cta-filter]");
    if (ctaFilt) {
      ctaEstadoFilter = ctaFilt.dataset.ctaFilter;
      document.querySelectorAll("#cta-estado-chips button").forEach((x) => x.classList.toggle("active", x === ctaFilt));
      renderCuentas();
      return;
    }

    const setEnvioBtn = e.target.closest("[data-set-envio]");
    if (setEnvioBtn) {
      const pedId = setEnvioBtn.dataset.setEnvio;
      const est = setEnvioBtn.dataset.est;
      const p = state.pedidos.find((x) => x.id === pedId);
      if (!p) return;
      if (sbClient && sbUser && isUuid(p.id)) {
        const { error } = await sbClient.from("pedidos").update({ estado: est }).eq("id", p.id);
        if (error) { toast(`Error: ${error.message}`); return; }
      }
      p.estado = est;
      saveLocal();
      renderAll();
      toast(est === "enviando" ? `Pedido #${p.numero} en camino 🚚` : `Pedido #${p.numero} entregado ✓`);
      return;
    }

    const setItemsEst = e.target.closest("[data-set-items-est]");
    if (setItemsEst) {
      const ids = new Set((setItemsEst.dataset.setItemsEst || "").split(",").filter(Boolean));
      const est = setItemsEst.dataset.est;
      const targetItems = state.items.filter((i) => ids.has(i.id));
      if (!targetItems.length) return;
      if (sbClient && sbUser) {
        const uuids = targetItems.map((i) => i.id).filter(isUuid);
        if (uuids.length) {
          const { error } = await sbClient.from("pedido_items").update({ estado_cocina: est }).in("id", uuids);
          if (error) { toast(`Error: ${error.message}`); return; }
        }
      }
      targetItems.forEach((i) => (i.estado_cocina = est));
      saveLocal();
      renderAll();
      toast(`Actualizado → ${ESTADO_LBL[est]}`);
      return;
    }

    const setBarraTanda = e.target.closest("[data-set-barra-tanda]");
    if (setBarraTanda) {
      const [pedId, tandaStr] = setBarraTanda.dataset.setBarraTanda.split("__");
      const tanda = Number(tandaStr || 1);
      const est = setBarraTanda.dataset.est;
      const bItems = state.items.filter((i) => i.pedido_id === pedId && Number(i.tanda || 1) === tanda && (i.destino || "cocina") === "barra");
      if (!bItems.length) return;
      if (sbClient && sbUser) {
        const uuids = bItems.map((x) => x.id).filter(isUuid);
        if (uuids.length) {
          const { error } = await sbClient.from("pedido_items").update({ estado_cocina: est }).in("id", uuids);
          if (error) { toast(`Error: ${error.message}`); return; }
        }
      }
      bItems.forEach((x) => { x.estado_cocina = est; });
      saveLocal();
      renderAll();
      toast(`Tanda ${tanda} → ${ESTADO_LBL[est]}`);
      return;
    }

    const setBarraEst = e.target.closest("[data-set-barra-est]");
    if (setBarraEst) {
      const pedId = setBarraEst.dataset.setBarraEst;
      const est = setBarraEst.dataset.est;
      const bItems = state.items.filter((i) => i.pedido_id === pedId && (i.destino || "cocina") === "barra");
      if (!bItems.length) return;
      if (sbClient && sbUser) {
        const uuids = bItems.map((x) => x.id).filter(isUuid);
        if (uuids.length) {
          const { error } = await sbClient.from("pedido_items").update({ estado_cocina: est }).in("id", uuids);
          if (error) { toast(`Error: ${error.message}`); return; }
        }
      }
      bItems.forEach((x) => { x.estado_cocina = est; });
      saveLocal();
      renderAll();
      toast(`Pedido → ${ESTADO_LBL[est]}`);
      return;
    }

    const setTandaEst = e.target.closest("[data-set-tanda-est]");
    if (setTandaEst) {
      const key = setTandaEst.dataset.setTandaEst;
      const est = setTandaEst.dataset.est;
      const [pedId, tandaStr] = key.split("__");
      const tanda = Number(tandaStr || 1);
      const tItems = state.items.filter((i) => i.pedido_id === pedId && Number(i.tanda || 1) === tanda && (i.destino || "cocina") === "cocina");
      if (!tItems.length) return;
      if (sbClient && sbUser) {
        const uuids = tItems.map((x) => x.id).filter(isUuid);
        if (uuids.length) {
          const { error } = await sbClient.from("pedido_items").update({ estado_cocina: est }).in("id", uuids);
          if (error) { toast(`Error: ${error.message}`); return; }
        }
      }
      tItems.forEach((x) => { x.estado_cocina = est; });
      saveLocal();
      renderAll();
      toast(`Tanda ${tanda > 1 ? tanda + " " : ""}→ ${ESTADO_LBL[est]}`);
      return;
    }

    const jumpCom = e.target.closest("[data-jump-com]");
    if (jumpCom) {
      comEstadoFilter = jumpCom.dataset.jumpCom;
      document.querySelectorAll("#com-estado-chips button").forEach((x) => x.classList.toggle("active", x.dataset.comFilter === comEstadoFilter));
      renderComandas();
      return;
    }

    const comFilt = e.target.closest("[data-com-filter]");
    if (comFilt) {
      comEstadoFilter = comFilt.dataset.comFilter;
      document.querySelectorAll("#com-estado-chips button").forEach((x) => x.classList.toggle("active", x === comFilt));
      renderComandas();
      return;
    }

    function needsHeladoFlavors(p) {
      if (!p) return false;
      const cn = catNameOf(p.categoria_id).toLowerCase().trim();
      const n = String(p.nombre || "").toLowerCase();
      return cn === "potes" || /pote de helado/.test(n) || (cn === "helados" && /(1\/4|1\/2|1\s*kg)/.test(n));
    };
    function openHeladoModal(p) {
      heladoProd = p;
      heladoMax = /(1\/4|1\/2)/.test(p.nombre) ? 3 : 4;
      heladoPicked = [];
      document.getElementById("helado-modal-title").textContent = p.nombre;
      document.getElementById("helado-modal-sub").textContent = `${fmtARS(p.precio)} · Elegí hasta ${heladoMax} gustos`;
      document.getElementById("err-helado").hidden = true;
      renderHeladoPicker();
      document.getElementById("modal-helado").hidden = false;
      pushNavState("modal");
    };
    function renderHeladoPicker() {
      const cntEl = document.getElementById("helado-counter");
      if (cntEl) cntEl.textContent = `${heladoPicked.length} / ${heladoMax} gustos`;
      const gridEl = document.getElementById("helado-flavor-grid");
      if (gridEl) {
        const activeSabores = (state.heladoSabores && state.heladoSabores.length)
          ? state.heladoSabores.filter((s) => s.disponible !== false).map((s) => s.nombre)
          : HELADO_SABORES;
        gridEl.innerHTML = activeSabores.length
          ? activeSabores.map((s) =>
            `<button type="button" class="flavor-chip ${heladoPicked.includes(s) ? "active" : ""}" data-flavor="${esc(s)}">${esc(s)}</button>`
          ).join("")
          : `<div class="empty-state" style="grid-column:1/-1">No hay sabores disponibles por el momento.</div>`;
      }
    };

    const flavorBtn = e.target.closest("[data-flavor]");
    if (flavorBtn) {
      const s = flavorBtn.dataset.flavor;
      const idx = heladoPicked.indexOf(s);
      if (idx >= 0) heladoPicked.splice(idx, 1);
      else if (heladoPicked.length < heladoMax) heladoPicked.push(s);
      else { toast(`Podés elegir hasta ${heladoMax} gustos.`); return; }
      document.getElementById("err-helado").hidden = true;
      flavorBtn.classList.toggle("active", heladoPicked.includes(s));
      const cntEl = document.getElementById("helado-counter");
      if (cntEl) cntEl.textContent = `${heladoPicked.length} / ${heladoMax} gustos`;
      return;
    }

    function openPersonalizarModal(p) {
      persProd = p;
      persPicked = [];
      document.getElementById("pers-title").textContent = p.nombre;
      document.getElementById("pers-sub").textContent = fmtARS(p.precio);
      const pImg = document.getElementById("pers-img");
      if (pImg) {
        const catDef = ({ "pizzas": "/img/cat-pizzas.webp", "milanesas xxl": "/img/cat-milanesas.webp", "hamburguesas": "/img/cat-hamburguesas.webp", "papas fritas": "/img/cat-papas.jpg", "empanadas": "/img/cat-empanadas.webp" })[catNameOf(p.categoria_id).toLowerCase()] || "/img/no-image.svg";
        if (IS_GUEST_MODE || p.imagen_url) {
          pImg.src = p.imagen_url || catDef;
          pImg.hidden = false;
        } else {
          pImg.hidden = true;
        }
      }
      const listEl = document.getElementById("pers-opts-list");
      const titleEl = document.getElementById("pers-opts-title");
      // v233: sin checkboxes "Sin ..." — solo queda el campo de nota libre
      if (titleEl) titleEl.hidden = true;
      if (listEl) listEl.innerHTML = "";
      const sizeWrap = document.getElementById("pers-size-wrap");
      const sizeTabs = document.getElementById("pers-size-tabs");
      persChosenSize = null;
      const sizeOpts = [
        { k: "1", lbl: "Para 1", price: Number(p.precio_p1 || 0) },
        { k: "2", lbl: "Para 2", price: Number(p.precio_p2 || 0) },
        { k: "4", lbl: "Para 4", price: Number(p.precio_p4 || 0) },
      ].filter((o) => o.price > 0);
      if (sizeWrap && sizeTabs && sizeOpts.length) {
        sizeWrap.hidden = false;
        const def = sizeOpts.find((o) => o.k === "2") || sizeOpts[0];
        persChosenSize = def;
        sizeTabs.innerHTML = sizeOpts.map((o) =>
          `<button type="button" class="tipo-tab ${o.k === def.k ? "active" : ""}" data-pers-sz="${o.k}" style="display:flex;flex-direction:column;align-items:center;gap:2px;padding:8px 6px"><span>${o.lbl}</span><strong style="font-size:0.78rem">${fmtARS(o.price)}</strong></button>`
        ).join("");
        document.getElementById("pers-sub").textContent = `${def.lbl} · ${fmtARS(def.price)}`;
        sizeTabs.querySelectorAll("[data-pers-sz]").forEach((btn) => {
          btn.onclick = () => {
            const pick = sizeOpts.find((o) => o.k === btn.dataset.persSz);
            if (!pick) return;
            persChosenSize = pick;
            sizeTabs.querySelectorAll("[data-pers-sz]").forEach((x) => x.classList.toggle("active", x === btn));
            document.getElementById("pers-sub").textContent = `${pick.lbl} · ${fmtARS(pick.price)}`;
          };
        });
      } else if (sizeWrap) {
        sizeWrap.hidden = true;
      }
      const halfWrap = document.getElementById("pers-half-wrap");
      const halfChk = document.getElementById("pers-half-chk");
      const halfPick = document.getElementById("pers-half-pick");
      const halfSel = document.getElementById("pers-half-sel");
      const halfPriceEl = document.getElementById("pers-half-price");
      const isPizza = !IS_GUEST_MODE && catNameOf(p.categoria_id).toLowerCase().includes("pizza");
      if (halfWrap && halfChk && halfPick && halfSel) {
        if (isPizza) {
          const otherPizzas = state.productos.filter((x) => x.id !== p.id && x.disponible && Number(x.precio || 0) > 0 && catNameOf(x.categoria_id).toLowerCase().includes("pizza"));
          halfWrap.hidden = otherPizzas.length === 0;
          halfChk.checked = false;
          halfPick.hidden = true;
          halfSel.innerHTML = otherPizzas.map((x) => `<option value="${esc(x.id)}">${esc(x.nombre)} (${fmtARS(x.precio)})</option>`).join("");
          const updHalf = () => {
            const p2 = otherPizzas.find((x) => x.id === halfSel.value);
            if (p2 && halfPriceEl) {
              const avg = Math.round(((Number(p.precio || 0) + Number(p2.precio || 0)) / 2) * 100) / 100;
              halfPriceEl.textContent = `½ ${fmtARS(Number(p.precio || 0) / 2)} + ½ ${fmtARS(Number(p2.precio || 0) / 2)} = ${fmtARS(avg)}`;
            }
          };
          halfSel.onchange = updHalf;
          halfChk.onchange = () => { halfPick.hidden = !halfChk.checked; if (halfChk.checked) updHalf(); };
          updHalf();
        } else {
          halfWrap.hidden = true;
          halfChk.checked = false;
          halfPick.hidden = true;
        }
      }
      document.getElementById("pers-nota").value = "";
      document.getElementById("modal-personalizar").hidden = false;
      pushNavState("modal");
    };

    const quickDel = e.target.closest("[data-quick-del]");
    if (quickDel) {
      e.preventDefault();
      e.stopPropagation();
      const pid = quickDel.dataset.quickDel;
      cart = cart.filter((c) => c.producto_id !== pid);
      renderPos();
      toast("Quitado del carrito");
      return;
    }

    const addProd = e.target.closest("[data-add-prod]");
    if (addProd) {
      if (!IS_GUEST_MODE && !getOpenCaja()) {
        toast("Caja cerrada — abrí la caja en Resumen para cargar pedidos.");
        return;
      }
      if (IS_GUEST_MODE && (guestBrowseOnly || !isAnySectorOpenNow() || (localCfg.envios_activos === false && localCfg.retiros_activos === false))) return;
      const pidCheck = addProd.dataset.addProd;
      const prodCheck = state.productos.find((x) => x.id === pidCheck);
      if (IS_GUEST_MODE && prodCheck && !canGuestOrderProd(prodCheck)) {
        toast(isHeladoProd(prodCheck) ? "Helados cerrado por el momento." : "Bodegón cerrado — solo Helados disponible.");
        return;
      }
      const p = state.productos.find((x) => x.id === addProd.dataset.addProd);
      if (!p || Number(p.precio || 0) <= 0) return;
      const stkErr = checkStockForAdd(p, 1);
      if (stkErr) { toast(stkErr); return; }
      if (needsHeladoFlavors(p)) {
        openHeladoModal(p);
        return;
      }
      if (catDestinoOf(p.categoria_id) === "cocina" && (String(p.descripcion || "").trim() || Number(p.precio_p1 || 0) > 0 || Number(p.precio_p2 || 0) > 0 || Number(p.precio_p4 || 0) > 0 || (!IS_GUEST_MODE && catNameOf(p.categoria_id).toLowerCase().includes("pizza")))) {
        openPersonalizarModal(p);
        return;
      }
      const ex = cart.find((c) => (c.cartKey || c.producto_id) === p.id);
      if (ex) ex.cantidad += 1;
      else cart.push({ cartKey: p.id, producto_id: p.id, nombre: p.nombre, precio: p.precio, cantidad: 1, nota: "" });
      renderPos();
      return;
    }
    const inc = e.target.closest("[data-qty-inc]");
    if (inc) {
      const ex = cart.find((c) => (c.cartKey || c.producto_id) === inc.dataset.qtyInc);
      if (ex) {
        const p = state.productos.find((x) => x.id === ex.producto_id);
        const stkErr = !ex.isCustom ? checkStockForAdd(p, 1) : "";
        if (stkErr) { toast(stkErr); return; }
        ex.cantidad += 1;
        renderPos();
      }
      return;
    }
    const dec = e.target.closest("[data-qty-dec]");
    if (dec) {
      const idx = cart.findIndex((c) => (c.cartKey || c.producto_id) === dec.dataset.qtyDec);
      if (idx >= 0) {
        cart[idx].cantidad -= 1;
        if (cart[idx].cantidad <= 0) cart.splice(idx, 1);
        renderPos();
      }
      return;
    }

    const setEst = e.target.closest("[data-set-est]");
    if (setEst) {
      const p = state.pedidos.find((x) => x.id === setEst.dataset.setEst);
      const est = setEst.dataset.est;
      if (!p) return;
      if (sbClient && sbUser && isUuid(p.id)) {
        const { error } = await sbClient.from("pedidos").update({ estado: est }).eq("id", p.id);
        if (error) { toast(`Error: ${error.message}`); return; }
      }
      p.estado = est;
      saveLocal();
      renderAll();
      toast(`Pedido #${p.numero} → ${ESTADO_LBL[est]}`);
      return;
    }

    const archGuestBtn = e.target.closest("[data-guest-archive]");
    if (archGuestBtn) {
      const id = archGuestBtn.dataset.guestArchive;
      const num = archGuestBtn.dataset.num || "";
      const p = myGuestData.find((x) => x.id === id);
      const allIt = p?.items || [];
      const doneItems = allIt.every((i) => i.estado_cocina === "listo" || i.estado_cocina === "entregado");
      if (!p || !p.pagado || !doneItems || (p.tipo === "envio" && p.estado !== "entregado")) {
        toast("Solo podés quitar pedidos ya entregados y cobrados.");
        return;
      }
      openConfirm(
        "Quitar pedido",
        `¿Querés quitar el pedido #${num} de este teléfono?`,
        async () => {
          myGuestOrders = myGuestOrders.filter((o) => o.id !== id);
          saveMyOrders(myGuestOrders);
          if (myGuestHoras[id]) { delete myGuestHoras[id]; saveMyHoras(myGuestHoras); }
          await loadMyGuestOrders();
          toast(`Pedido #${num} quitado de tu lista ✓`);
        },
        "Quitar",
        false
      );
      return;
    }

    const waGuestBtn = e.target.closest("[data-guest-wa]");
    if (waGuestBtn) {
      const id = waGuestBtn.dataset.guestWa;
      const ref = myGuestOrders.find((o) => o.id === id);
      const p = myGuestData.find((x) => x.id === id);
      if (!p || !ref) return;
      const url = buildGuestWaUrl({ ...p, token: ref.token });
      window.open(url, "_blank", "noopener");
      return;
    }

    const addGuestBtn = e.target.closest("[data-guest-add]");
    if (addGuestBtn) {
      appendingPedidoId = addGuestBtn.dataset.guestAdd;
      cart = [];
      syncAddingMode();
      goView("pos");
      renderPos();
      toast("Elegí lo que querés sumar a este pedido");
      return;
    }

    const addToPed = e.target.closest("[data-add-to-ped]");
    if (addToPed) {
      const p = state.pedidos.find((x) => x.id === addToPed.dataset.addToPed);
      if (!p || p.pagado) return;
      appendingPedidoId = p.id;
      cart = [];
      syncAddingMode();
      goView("pos");
      renderPos();
      toast(`Elegí los ítems para sumar al #${p.numero}`);
      return;
    }

    const editHoraBtn = e.target.closest("[data-edit-hora]");
    if (editHoraBtn) {
      const p = state.pedidos.find((x) => x.id === editHoraBtn.dataset.editHora);
      if (!p) return;
      editingHoraPedidoId = p.id;
      document.getElementById("hora-modal-title").textContent = `Horario pedido #${p.numero}`;
      document.getElementById("fh-hora").value = p.hora_entrega || "";
      document.getElementById("fh-aviso").value = p.aviso_min || 30;
      document.getElementById("modal-hora").hidden = false;
      return;
    }

    const cobBtn = e.target.closest("[data-cobrar]");
    if (cobBtn) {
      const p = state.pedidos.find((x) => x.id === cobBtn.dataset.cobrar);
      if (!p) return;
      chargingPedidoId = p.id;
      document.getElementById("cob-title").textContent = `Cobrar pedido #${p.numero}`;
      document.getElementById("cob-total").textContent = fmtARS(p.total);
      const pItems = state.items.filter((i) => i.pedido_id === p.id);
      const allReady = pItems.length > 0 && pItems.every((i) => i.estado_cocina === "listo" || i.estado_cocina === "entregado");
      const cobEntWrap = document.getElementById("cob-entregado-wrap");
      const cobEntChk = document.getElementById("cob-entregado-chk");
      const cobEntLbl = document.getElementById("cob-entregado-lbl");
      if (cobEntWrap && cobEntChk && cobEntLbl) {
        const showCheck = allReady && p.estado !== "entregado";
        cobEntWrap.hidden = !showCheck;
        cobEntChk.checked = showCheck;
        cobEntLbl.textContent = p.tipo === "retiro" ? "Marcar también como retirado" : "Marcar también como entregado";
      }
      document.getElementById("modal-cobrar").hidden = false;
      return;
    }

    const toggleRehacer = e.target.closest("[data-toggle-rehacer]");
    if (toggleRehacer) {
      const pid = toggleRehacer.dataset.toggleRehacer;
      if (rehacerModeCuentas.has(pid)) rehacerModeCuentas.delete(pid);
      else rehacerModeCuentas.add(pid);
      renderCuentas();
      return;
    }

    const rehacerBtn = e.target.closest("[data-rehacer-item]");
    if (rehacerBtn) {
      const it = state.items.find((x) => x.id === rehacerBtn.dataset.rehacerItem);
      if (!it) return;
      rehacerSourceItem = it;
      document.getElementById("rehacer-item-lbl").textContent = `1x ${fullItemName(it)}`;
      document.getElementById("rehacer-motivo").value = "";
      document.getElementById("modal-rehacer").hidden = false;
      pushNavState("modal");
      setTimeout(() => document.getElementById("rehacer-motivo")?.focus(), 60);
      return;
    }

    const verCom = e.target.closest("[data-ver-comanda]");
    if (verCom) {
      const p = state.pedidos.find((x) => x.id === verCom.dataset.verComanda);
      if (p) openComandaModal(p);
      return;
    }

    const editPedBtn = e.target.closest("[data-edit-ped]");
    if (editPedBtn) {
      const p = state.pedidos.find((x) => x.id === editPedBtn.dataset.editPed);
      if (!p) return;
      const curItems = state.items.filter((i) => i.pedido_id === p.id);
      if (p.pagado || curItems.some((i) => (i.estado_cocina || "pendiente") !== "pendiente")) {
        toast("El pedido ya está en preparación y no se puede editar.");
        return;
      }
      appendingPedidoId = null;
      editingPedidoId = p.id;
      cartTipo = p.tipo || "retiro";
      document.querySelectorAll("#cart-tipo-tabs button").forEach((x) => x.classList.toggle("active", x.dataset.tipo === cartTipo));
      document.getElementById("cart-cliente").value = p.cliente || "";
      const dInp = document.getElementById("cart-direccion");
      if (dInp) dInp.value = p.tipo === "envio" && p.mesa_o_dir !== p.cliente ? (p.mesa_o_dir || "") : "";
      const hEl = document.getElementById("cart-hora");
      if (hEl && p.hora_entrega) hEl.value = p.hora_entrega;
      const aEl = document.getElementById("cart-aviso");
      if (aEl && p.aviso_min) aEl.value = p.aviso_min;
      const pn = parseNotas(p.nota);
      const nc = document.getElementById("cart-nota-comida");
      const nb = document.getElementById("cart-nota-bebida");
      const np = document.getElementById("cart-nota-postre");
      if (nc) nc.value = pn.comida || pn.general || "";
      if (nb) nb.value = pn.bebida || "";
      if (np) np.value = pn.postre || "";
      cart = curItems.map((it, idx) => ({
        cartKey: `${it.producto_id || it.nombre}__edit_${idx}`,
        producto_id: it.producto_id || it.nombre,
        nombre: it.nombre,
        precio: Number(it.precio),
        cantidad: Number(it.cantidad),
        nota: it.nota || "",
      }));
      syncCartHoraVisibility();
      syncAddingMode();
      goView("pos");
      renderPos();
      toast(`Editando pedido #${p.numero}`);
      return;
    }

    const delPed = e.target.closest("[data-del-ped]");
    if (delPed) {
      if (getAssignedStaffRole() !== "admin") {
        toast("Solo el administrador puede eliminar pedidos.");
        return;
      }
      const id = delPed.dataset.delPed;
      const p = state.pedidos.find((x) => x.id === id);
      if (!p) return;
      const curItems = state.items.filter((i) => i.pedido_id === id);
      if (p.pagado || curItems.some((i) => (i.estado_cocina || "pendiente") !== "pendiente")) {
        toast("Solo se pueden eliminar pedidos en estado pendiente.");
        return;
      }
      openConfirm("Eliminar pedido", `¿Querés eliminar el pedido #${p.numero} (${fmtARS(p.total)})?`, async () => {
        if (!(await sbDelete("pedidos", id))) return;
        for (const it of curItems) {
          if (it.producto_id && !/\[URGENTE|REHACER\]/i.test(it.nota || "")) {
            await adjustProductStock(it.producto_id, Number(it.cantidad || 1), it.nombre);
          }
        }
        state.pedidos = state.pedidos.filter((x) => x.id !== id);
        state.items = state.items.filter((x) => x.pedido_id !== id);
        saveLocal(); renderAll(); toast("Pedido eliminado");
      });
      return;
    }

    const editCat = e.target.closest("[data-edit-cat]");
    if (editCat) {
      const c = state.categorias.find((x) => x.id === editCat.dataset.editCat);
      if (!c) return;
      editingCatId = c.id;
      renderCarta();
      document.getElementById("cat-modal-title").textContent = "Editar categoría";
      document.getElementById("cat-nombre").value = c.nombre;
      document.getElementById("cat-destino").value = c.destino || "cocina";
      const parEl = document.getElementById("cat-parent");
      if (parEl) parEl.value = c.parent_id || "";
      document.getElementById("modal-cat").hidden = false;
      return;
    }
    const delCat = e.target.closest("[data-del-cat]");
    if (delCat) {
      const id = delCat.dataset.delCat;
      const c = state.categorias.find((x) => x.id === id);
      if (!c) return;
      openConfirm("Eliminar categoría", `¿Querés eliminar "${c.nombre}"?`, async () => {
        if (!(await sbDelete("categorias", id))) return;
        state.categorias = state.categorias.filter((x) => x.id !== id);
        saveLocal(); renderAll(); toast("Categoría eliminada");
      });
      return;
    }

    const newSaborBtn = e.target.closest("#btn-new-sabor");
    if (newSaborBtn) {
      window.__editingSaborId = null;
      document.getElementById("sabor-modal-title").textContent = "Nuevo sabor de helado";
      const inp = document.getElementById("sabor-nombre-inp");
      if (inp) inp.value = "";
      document.getElementById("modal-sabor").hidden = false;
      pushNavState("modal");
      setTimeout(() => inp?.focus(), 60);
      return;
    }
    const saborToggle = e.target.closest("[data-sabor-toggle]");
    if (saborToggle) {
      const id = saborToggle.dataset.saborToggle;
      const s = (state.heladoSabores || []).find((x) => String(x.id) === String(id));
      if (!s) return;
      const nextVal = s.disponible === false;
      await runLocked(`sab-disp-${id}`, saborToggle, "", async () => {
        if (sbClient && sbUser && isUuid(s.id)) {
          const { error } = await sbClient.from("helado_sabores").update({ disponible: nextVal }).eq("id", s.id);
          if (error) { toast(`Error: ${error.message}`); return; }
        }
        s.disponible = nextVal;
        saveLocal();
        renderCarta();
        toast(nextVal ? `${s.nombre} disponible nuevamente ✓` : `${s.nombre} oculto (no disponible)`);
      });
      return;
    }
    const saborEdit = e.target.closest("[data-sabor-edit]");
    if (saborEdit) {
      const id = saborEdit.dataset.saborEdit;
      const s = (state.heladoSabores || []).find((x) => String(x.id) === String(id));
      if (!s) return;
      window.__editingSaborId = s.id;
      document.getElementById("sabor-modal-title").textContent = "Editar sabor";
      const inp = document.getElementById("sabor-nombre-inp");
      if (inp) inp.value = s.nombre || "";
      document.getElementById("modal-sabor").hidden = false;
      pushNavState("modal");
      setTimeout(() => inp?.focus(), 60);
      return;
    }
    const saborDel = e.target.closest("[data-sabor-del]");
    if (saborDel) {
      const id = saborDel.dataset.saborDel;
      const s = (state.heladoSabores || []).find((x) => String(x.id) === String(id));
      if (!s) return;
      openConfirm("Eliminar sabor", `¿Querés eliminar "${s.nombre}"?`, async () => {
        if (!(await sbDelete("helado_sabores", id))) return;
        state.heladoSabores = (state.heladoSabores || []).filter((x) => String(x.id) !== String(id));
        saveLocal();
        renderCarta();
        toast("Sabor eliminado");
      });
      return;
    }

    const toggleDisp = e.target.closest("[data-toggle-disp]");
    if (toggleDisp) {
      const id = toggleDisp.dataset.toggleDisp;
      const p = state.productos.find((x) => x.id === id);
      if (!p) return;
      const nextVal = !Boolean(p.disponible);
      await runLocked(`disp-${id}`, toggleDisp, "", async () => {
        if (sbClient && sbUser && isUuid(p.id)) {
          const { error } = await sbClient.from("productos").update({ disponible: nextVal }).eq("id", p.id);
          if (error) { toast(`Error: ${error.message}`); return; }
        }
        p.disponible = nextVal;
        saveLocal();
        renderAll();
        toast(nextVal ? `${p.nombre} disponible nuevamente ✓` : `${p.nombre} oculto (no disponible)`);
      });
      return;
    }

    const editProd = e.target.closest("[data-edit-prod]");
    if (editProd) {
      const p = state.productos.find((x) => x.id === editProd.dataset.editProd);
      if (!p) return;
      editingProdId = p.id;
      document.getElementById("prod-modal-title").textContent = "Editar producto";
      const pdEdit = document.getElementById("btn-prod-del");
      if (pdEdit) pdEdit.hidden = false;
      document.getElementById("prod-nombre").value = p.nombre;
      document.getElementById("prod-cat").value = p.categoria_id || "";
      document.getElementById("prod-precio").value = p.precio;
      const dEl = document.getElementById("prod-desc");
      if (dEl) dEl.value = p.descripcion || "";
      const p1El = document.getElementById("prod-p1");
      const p2El = document.getElementById("prod-p2");
      const p4El = document.getElementById("prod-p4");
      if (p1El) p1El.value = p.precio_p1 || "";
      if (p2El) p2El.value = p.precio_p2 || "";
      if (p4El) p4El.value = p.precio_p4 || "";
      syncProdSizesVis();
      const imgEl = document.getElementById("prod-img");
      if (imgEl) imgEl.value = p.imagen_url || "";
      const prevEl = document.getElementById("prod-img-preview");
      if (prevEl) {
        if (p.imagen_url) { prevEl.src = p.imagen_url; prevEl.hidden = false; }
        else { prevEl.hidden = true; prevEl.src = ""; }
      }
      document.getElementById("prod-disp").checked = Boolean(p.disponible);
      document.getElementById("modal-prod").hidden = false;
      return;
    }
    const editUsr = e.target.closest("[data-edit-usr]");
    if (editUsr) {
      if (!isAdminUser()) { toast("Solo el administrador puede editar usuarios."); return; }
      const u = staffUsuarios.find((x) => x.id === editUsr.dataset.editUsr);
      if (!u) return;
      editingUsrId = u.id;
      const isMain = String(u.email || "").toLowerCase() === ADMIN_EMAIL.toLowerCase();
      document.getElementById("usr-modal-title").textContent = `Editar usuario`;
      document.getElementById("usr-nombre").value = u.nombre || "";
      const rolEl = document.getElementById("usr-rol");
      rolEl.value = u.rol || "cajero";
      rolEl.disabled = isMain;
      document.getElementById("usr-pin").value = u.pin || "";
      const actEl = document.getElementById("usr-activo");
      actEl.checked = u.activo !== false;
      actEl.disabled = isMain;
      document.getElementById("modal-usuario").hidden = false;
      return;
    }

    const delUsr = e.target.closest("[data-del-usr]");
    if (delUsr) {
      const id = delUsr.dataset.delUsr;
      const u = staffUsuarios.find((x) => x.id === id);
      if (!u) return;
      openConfirm("Eliminar usuario", `¿Querés quitar a ${u.nombre || u.email} de la lista de usuarios?`, async () => {
        if (!(await sbDelete("staff_usuarios", id))) return;
        staffUsuarios = staffUsuarios.filter((x) => x.id !== id);
        renderUsuarios();
        toast("Usuario quitado");
      });
      return;
    }

    const delProd = e.target.closest("[data-del-prod]");
    if (delProd) {
      const id = delProd.dataset.delProd;
      const p = state.productos.find((x) => x.id === id);
      if (!p) return;
      openConfirm("Eliminar producto", `¿Querés eliminar "${p.nombre}"?`, async () => {
        if (!(await sbDelete("productos", id))) return;
        state.productos = state.productos.filter((x) => x.id !== id);
        saveLocal(); renderAll(); toast("Producto eliminado");
      });
    }
  });

  // Pantalla completa de inicio de sesión (solo staff/admin)
  let authMode = "login";
  const authScreen = document.getElementById("auth-screen");
  const authMsg = document.getElementById("auth-msg");
  const authEmail = document.getElementById("auth-email");
  const authPass = document.getElementById("auth-pass");
  const errEmail = document.getElementById("err-auth-email");
  const errPass = document.getElementById("err-auth-pass");
  const btnAuthSubmit = document.getElementById("btn-auth-submit");

  const clearAuthErrors = () => {
    authMsg.hidden = true;
    authMsg.textContent = "";
    authMsg.className = "auth-msg";
    errEmail.hidden = true;
    errPass.hidden = true;
    authEmail.classList.remove("input-invalid");
    authPass.classList.remove("input-invalid");
  };
  const showAuthMsg = (text, kind = "err") => {
    authMsg.textContent = text;
    authMsg.className = `auth-msg ${kind}`;
    authMsg.hidden = false;
  };
  const setAuthMode = (mode) => {
    // Si el registro público está deshabilitado, siempre mantenemos solo "Iniciar sesión"
    if (mode === "signup" && !CLIENT_SIGNUP_ENABLED) {
      authMode = "login";
    } else {
      authMode = mode === "signup" ? "signup" : "login";
    }
    const tabsEl = document.getElementById("auth-mode-tabs");
    if (tabsEl) tabsEl.hidden = !CLIENT_SIGNUP_ENABLED;
    document.querySelectorAll("#auth-mode-tabs [data-auth-mode]").forEach((b) => {
      b.classList.toggle("active", b.dataset.authMode === authMode);
    });
    btnAuthSubmit.textContent = authMode === "signup" ? "Crear cuenta" : "Iniciar sesión";
    authPass.autocomplete = authMode === "signup" ? "new-password" : "current-password";
    clearAuthErrors();
  };
  const openAuth = () => {
    if (IS_GUEST_MODE) return;
    setAuthMode("login");
    authScreen.hidden = false;
    setTimeout(() => authEmail.focus(), 40);
  };
  const closeAuth = () => {
    authScreen.hidden = true;
    clearAuthErrors();
  };

  document.querySelectorAll("#auth-mode-tabs [data-auth-mode]").forEach((b) => {
    b.addEventListener("click", () => setAuthMode(b.dataset.authMode));
  });
  document.getElementById("btn-auth-eye").addEventListener("click", () => {
    const isPw = authPass.type === "password";
    authPass.type = isPw ? "text" : "password";
    document.getElementById("ico-auth-eye").innerHTML = isPw
      ? `<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/>`
      : `<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>`;
  });

  document.getElementById("btn-auth-modal").addEventListener("click", () => {
    if (sbUser) {
      openConfirm(
        "Sesión conectada",
        `Estás conectado a la nube como ${sbUser.email}. ¿Querés cerrar sesión?`,
        async () => {
          await sbClient.auth.signOut();
          sbUser = null;
          renderAll();
          openAuth();
          toast("Sesión cerrada ✓");
        },
        "Cerrar sesión",
        true
      );
      return;
    }
    openAuth();
  });
  document.getElementById("btn-demo-connect").addEventListener("click", openAuth);

  document.getElementById("form-auth").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!sbClient) return;
    clearAuthErrors();
    const email = authEmail.value.trim();
    const password = authPass.value;
    let bad = false;
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errEmail.textContent = "Ingresá un email válido.";
      errEmail.hidden = false;
      authEmail.classList.add("input-invalid");
      bad = true;
    }
    if (!password || password.length < 6) {
      errPass.textContent = "La contraseña debe tener al menos 6 caracteres.";
      errPass.hidden = false;
      authPass.classList.add("input-invalid");
      bad = true;
    }
    if (bad) return;

    await runLocked("auth", btnAuthSubmit, authMode === "signup" ? "Creando cuenta…" : "Ingresando…", async () => {
      if (authMode === "signup") {
        if (!CLIENT_SIGNUP_ENABLED) {
          showAuthMsg("El registro público de cuentas está deshabilitado temporalmente.", "err");
          return;
        }
        const { data, error } = await sbClient.auth.signUp({ email, password });
        if (error) {
          const msg = /already registered/i.test(error.message)
            ? "Ese email ya tiene una cuenta registrada. Probá iniciar sesión."
            : error.message;
          showAuthMsg(msg, "err");
          return;
        }
        if (data?.session?.user) {
          sbUser = data.session.user;
          closeAuth();
          await loadFromCloud();
          toast(`¡Cuenta creada! Bienvenido/a ${email.split("@")[0]} ✓`);
        } else {
          showAuthMsg("¡Cuenta creada con éxito! Revisá tu mail para confirmarla y luego iniciá sesión.", "ok");
          toast("Cuenta creada ✓ Revisá tu correo");
        }
      } else {
        const { data, error } = await sbClient.auth.signInWithPassword({ email, password });
        if (error) {
          const msg = /email not confirmed/i.test(error.message)
            ? "Tu email todavía no está confirmado. Revisá tu casilla."
            : "Email o contraseña incorrectos.";
          showAuthMsg(msg, "err");
          return;
        }
        sbUser = data.user;
        closeAuth();
        await loadFromCloud();
        toast(`Sesión iniciada · ${email.split("@")[0]} ✓`);
      }
    });
  });

  // Selector rápido de operador activo (¿Quién sos?)
  const btnOperador = document.getElementById("btn-operador");
  const openOperadorModal = () => {
    const listEl = document.getElementById("op-list");
    const pinForm = document.getElementById("form-op-pin");
    if (pinForm) pinForm.hidden = true;
    pendingOpUser = null;
    const activos = staffUsuarios.filter((u) => u.activo !== false);
    const items = activos.length ? activos : [{ id: "main", nombre: "Richard", rol: "admin", pin: "" }];
    listEl.innerHTML = items.map((u) =>
      `<button type="button" class="op-btn ${u.nombre === activeStaff ? "active" : ""}" data-pick-op="${esc(u.id)}">
        <span>${esc(u.nombre)}</span>
        <small>${esc(u.rol || "cajero")}${u.pin ? " · PIN" : ""}</small>
      </button>`
    ).join("");
    document.getElementById("modal-operador").hidden = false;
  };
  if (btnOperador) btnOperador.addEventListener("click", openOperadorModal);

  const selectOperador = (u) => {
    activeStaff = u.nombre;
    localStorage.setItem(STAFF_KEY, activeStaff);
    const assigned = u.rol || "admin";
    document.body.dataset.staffRol = assigned;
    if (assigned !== "admin") applyRole(assigned, true);
    else applyRole("encargado", false);
    document.getElementById("modal-operador").hidden = true;
    updateBadges();
    toast(`Activo: ${activeStaff} ✓`);
  };
  document.addEventListener("click", (e) => {
    const pickOp = e.target.closest("[data-pick-op]");
    if (!pickOp) return;
    const id = pickOp.dataset.pickOp;
    const u = staffUsuarios.find((x) => x.id === id) || { id: "main", nombre: "Richard", rol: "admin", pin: "" };
    if (u.pin) {
      pendingOpUser = u;
      document.getElementById("op-pin-lbl").textContent = `PIN de ${u.nombre}`;
      document.getElementById("op-pin-input").value = "";
      document.getElementById("err-op-pin").hidden = true;
      document.getElementById("form-op-pin").hidden = false;
      setTimeout(() => document.getElementById("op-pin-input").focus(), 40);
    } else {
      selectOperador(u);
    }
  });
  document.getElementById("form-op-pin")?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!pendingOpUser) return;
    const val = document.getElementById("op-pin-input").value.trim();
    if (val !== String(pendingOpUser.pin)) {
      const err = document.getElementById("err-op-pin");
      err.textContent = "PIN incorrecto.";
      err.hidden = false;
      return;
    }
    selectOperador(pendingOpUser);
  });

  // Gestión de usuarios por nombre (solo admin ricardogarci4@gmail.com)
  const btnNewUser = document.getElementById("btn-new-user");
  if (btnNewUser) {
    btnNewUser.addEventListener("click", () => {
      if (!isAdminUser()) { toast("Solo el administrador puede crear usuarios."); return; }
      editingUsrId = null;
      document.getElementById("usr-modal-title").textContent = "Nuevo usuario";
      document.getElementById("form-usuario").reset();
      document.getElementById("usr-rol").disabled = false;
      const actEl = document.getElementById("usr-activo");
      actEl.checked = true;
      actEl.disabled = false;
      document.getElementById("modal-usuario").hidden = false;
    });
  }
  const formUsuario = document.getElementById("form-usuario");
  if (formUsuario) {
    formUsuario.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!isAdminUser() || !sbClient) { toast("Solo el administrador puede gestionar usuarios."); return; }
      const nombre = document.getElementById("usr-nombre").value.trim();
      const rol = document.getElementById("usr-rol").value || "cajero";
      const pin = (document.getElementById("usr-pin").value || "").replace(/\D/g, "").slice(0, 4);
      const activo = document.getElementById("usr-activo").checked;
      if (!nombre) { toast("Ingresá un nombre."); return; }
      if (pin && pin.length !== 4) { toast("El PIN debe tener 4 dígitos (o dejalo vacío)."); return; }
      if (staffUsuarios.some((u) => u.id !== editingUsrId && String(u.nombre || "").toLowerCase() === nombre.toLowerCase())) {
        toast("Ya existe otro usuario con ese nombre."); return;
      }
      const btn = e.currentTarget.querySelector('button[type="submit"]');
      await runLocked("form-usuario", btn, "Guardando…", async () => {
        if (editingUsrId) {
          const u = staffUsuarios.find((x) => x.id === editingUsrId);
          if (!u) return;
          const isMain = String(u.email || "").toLowerCase() === ADMIN_EMAIL.toLowerCase();
          const patch = { nombre, rol: isMain ? "admin" : rol, pin, activo: isMain ? true : activo };
          const { error: dbErr } = await sbClient.from("staff_usuarios").update(patch).eq("id", u.id);
          if (dbErr) { toast(`Error al actualizar usuario: ${dbErr.message}`); return; }
          if (u.nombre === activeStaff && nombre !== activeStaff) {
            activeStaff = nombre;
            localStorage.setItem(STAFF_KEY, activeStaff);
          }
          Object.assign(u, patch);
          editingUsrId = null;
          document.getElementById("modal-usuario").hidden = true;
          updateBadges();
          renderUsuarios();
          toast(`Usuario ${nombre} actualizado ✓`);
        } else {
          const { data: uRow, error: dbErr } = await sbClient
            .from("staff_usuarios")
            .insert({ owner_id: sbUser.id, nombre, rol, pin, email: null, activo })
            .select()
            .single();
          if (dbErr) { toast(`Error al guardar usuario: ${dbErr.message}`); return; }
          staffUsuarios.push(uRow);
          document.getElementById("modal-usuario").hidden = true;
          renderUsuarios();
          toast(`Usuario ${nombre} agregado ✓`);
        }
      });
    });
  }

  // Cerrar sesión (staff/admin)
  const btnLogout = document.getElementById("btn-logout");
  if (btnLogout) {
    btnLogout.addEventListener("click", async () => {
      if (!sbClient) return;
      await sbClient.auth.signOut();
      sbUser = null;
      document.getElementById("sidebar").classList.remove("open");
      document.getElementById("sidebar-scrim").classList.remove("open");
      renderAll();
      openAuth();
      toast("Sesión cerrada ✓");
    });
  }

  // Abrir / Cerrar caja (turno nocturno)
  document.getElementById("btn-abrir-caja").addEventListener("click", async () => {
    if (getOpenCaja()) { toast("Ya hay una caja abierta."); return; }
    const btn = document.getElementById("btn-abrir-caja");
    await runLocked("abrir-caja", btn, "Abriendo…", async () => {
      const nowIso = new Date().toISOString();
      const entry = {
        id: `cj${Date.now()}`,
        fecha_caja: todayIso(),
        abierta_at: nowIso,
        cerrada_at: null,
        estado: "abierta",
        total_vendido: 0,
        total_cobrado: 0,
        cant_pedidos: 0,
      };
      if (sbClient && sbUser) {
        const { data, error } = await sbClient.from("cajas").insert({
          user_id: sbUser.id, fecha_caja: entry.fecha_caja, abierta_at: nowIso, estado: "abierta",
        }).select().single();
        if (error) { toast(`Error al abrir caja: ${error.message}`); return; }
        if (data) Object.assign(entry, data);
      }
      if (!state.cajas) state.cajas = [];
      state.cajas.unshift(entry);
      saveLocal();
      renderAll();
      toast(`Caja abierta · ${fmtDmy(entry.fecha_caja)} (${fmtTime(entry.abierta_at)} hs)`);
    });
  });

  document.getElementById("btn-cerrar-caja").addEventListener("click", () => {
    const openC = getOpenCaja();
    if (!openC) return;
    const turnoPeds = state.pedidos.filter((p) => p.estado !== "cancelado" && (p.caja_id === openC.id || (!p.caja_id && p.created_at >= openC.abierta_at)));
    const sinEntregar = turnoPeds.filter((p) => {
      const pItems = state.items.filter((i) => i.pedido_id === p.id);
      const hasPend = pItems.some((i) => (i.estado_cocina || "pendiente") === "pendiente" || i.estado_cocina === "en_cocina");
      return hasPend || p.estado !== "entregado";
    });
    if (sinEntregar.length > 0) {
      const nums = sinEntregar.map((p) => {
        const pItems = state.items.filter((i) => i.pedido_id === p.id);
        const est = getPedidoProgressEst(pItems);
        const estLbl = est === "pendiente" ? "Pendiente" : est === "en_cocina" ? "Preparación" : "Sin entregar";
        return `• #${p.numero}${p.cliente ? ` ${p.cliente}` : ""} (${estLbl})`;
      }).join("\n");
      const label = sinEntregar.length === 1 ? "1 pedido sin entregar" : `${sinEntregar.length} pedidos sin entregar`;
      openConfirm(
        "🔒 No podés cerrar caja",
        `${label}:\n\n${nums}\n\nEntregalos o marcalos como retirados primero.`,
        () => goView("cuentas"),
        "Ir a Cuentas",
        false
      );
      return;
    }
    const totalVendido = turnoPeds.reduce((s, p) => s + Number(p.total || 0), 0);
    const totalCobrado = turnoPeds.filter((p) => p.pagado).reduce((s, p) => s + Number(p.total || 0), 0);
    const sinCobrar = turnoPeds.filter((p) => !p.pagado);
    const deudaTotal = totalVendido - totalCobrado;

    const doCloseCaja = async (markDebts) => {
      const closedAt = new Date().toISOString();
      if (markDebts && sinCobrar.length > 0) {
        for (const p of sinCobrar) {
          const curNota = String(p.nota || "").trim();
          if (/\[deuda/i.test(curNota)) continue;
          const nextNota = curNota ? `${curNota} · [Deuda — debe]` : "[Deuda — debe]";
          if (sbClient && sbUser && isUuid(p.id)) {
            await sbClient.from("pedidos").update({ nota: nextNota }).eq("id", p.id);
          }
          p.nota = nextNota;
        }
      }
      if (sbClient && sbUser && isUuid(openC.id)) {
        const { error } = await sbClient.from("cajas").update({
          estado: "cerrada", cerrada_at: closedAt,
          total_vendido: totalVendido, total_cobrado: totalCobrado, cant_pedidos: turnoPeds.length,
        }).eq("id", openC.id);
        if (error) { toast(`Error al cerrar caja: ${error.message}`); return; }
      }
      Object.assign(openC, {
        estado: "cerrada", cerrada_at: closedAt,
        total_vendido: totalVendido, total_cobrado: totalCobrado, cant_pedidos: turnoPeds.length,
      });
      saveLocal();
      await saveLocalCfg({ modo_horario: "cerrado" });
      renderAll();
      toast(markDebts && sinCobrar.length
        ? `Caja y local cerrados · ${sinCobrar.length} pedido(s) pasados a deudas`
        : `Caja ${fmtDmy(openC.fecha_caja)} y local cerrados ✓`);
    };

    if (sinCobrar.length > 0) {
      const nums = sinCobrar.map((p) => `• #${p.numero}${p.cliente ? ` ${p.cliente}` : ""}`).join("\n");
      const label = sinCobrar.length === 1 ? "1 pedido sin cobrar" : `${sinCobrar.length} pedidos sin cobrar`;
      openConfirm(
        "⚠️ Hay pedidos sin cobrar",
        `${label} · ${fmtARS(deudaTotal)}\n\n${nums}\n\n¿Pasarlos a deudas y cerrar caja + local?\nQuedan en Cuentas → Sin cobrar.`,
        () => doCloseCaja(true),
        "Pasar a deudas",
        true
      );
      return;
    }

    openConfirm(
      `Cerrar caja ${fmtDmy(openC.fecha_caja)}`,
      `Se cerrará el turno abierto a las ${fmtTime(openC.abierta_at)} hs con ${turnoPeds.length} pedido(s). Total vendido: ${fmtARS(totalVendido)} (cobrado: ${fmtARS(totalCobrado)}).\n\nTambién se cerrará el local (solo ver carta).`,
      () => doCloseCaja(false),
      "Confirmar cierre",
      false
    );
  });

  document.addEventListener("change", async (e) => {
    const ginp = e.target.closest("[data-sgrp-inp]");
    if (ginp) {
      const g = getStockGrupo(ginp.dataset.sgrpInp);
      if (!g) return;
      const next = Math.max(0, Math.floor(Number(ginp.value || 0)));
      g.stock = next;
      ginp.value = String(next);
      if (sbClient && sbUser && isUuid(g.id)) {
        const { error } = await sbClient.from("stock_grupos").update({ stock: next }).eq("id", g.id);
        if (error) { toast(`Error: ${error.message}`); return; }
      }
      saveLocal(); renderAll();
      toast(`${g.nombre}: stock ${next} ✓`);
      return;
    }
    const inp = e.target.closest("[data-stock-inp]");
    if (!inp) return;
    const p = state.productos.find((x) => x.id === inp.dataset.stockInp);
    if (!p) return;
    const next = Math.max(0, Math.floor(Number(inp.value || 0)));
    p.stock = next;
    inp.value = String(next);
    if (sbClient && sbUser && isUuid(p.id)) {
      const { error } = await sbClient.from("productos").update({ stock: next }).eq("id", p.id);
      if (error) { toast(`Error: ${error.message}`); return; }
    }
    saveLocal();
    renderAll();
    toast(`${p.nombre}: stock ${next} ✓`);
  });

  document.getElementById("carta-search")?.addEventListener("input", () => renderCarta());
  document.getElementById("btn-prod-del")?.addEventListener("click", () => {
    if (!editingProdId) return;
    const p = state.productos.find((x) => x.id === editingProdId);
    if (!p) return;
    document.getElementById("modal-prod").hidden = true;
    openConfirm("Eliminar producto", `¿Querés eliminar "${p.nombre}"?`, async () => {
      if (!(await sbDelete("productos", p.id))) return;
      state.productos = state.productos.filter((x) => x.id !== p.id);
      cart = cart.filter((c) => c.producto_id !== p.id);
      saveLocal(); renderAll(); toast("Producto eliminado");
    });
  });

  document.getElementById("btn-wac-send")?.addEventListener("click", () => {
    if (!lastGuestWaUrl) return;
    window.open(lastGuestWaUrl, "_blank", "noopener");
    document.getElementById("modal-wa-cliente").hidden = true;
  });

  // Confirmar personalización de plato (ingredientes quitados + pizza mitad y mitad + nota por plato)
  document.getElementById("btn-pers-add")?.addEventListener("click", () => {
    if (!persProd) return;
    const quitados = [...document.querySelectorAll("#pers-opts-list [data-pers-ing]:checked")].map((el) => `Sin ${el.dataset.persIng}`);
    const extraNota = (document.getElementById("pers-nota")?.value || "").trim();
    const halfChk = document.getElementById("pers-half-chk");
    const halfSel = document.getElementById("pers-half-sel");
    const nota = [...quitados, extraNota].filter(Boolean).join(" · ");
    if (!IS_GUEST_MODE && halfChk?.checked && halfSel?.value) {
      const p2 = state.productos.find((x) => x.id === halfSel.value);
      if (p2) {
        const pairTag = `½ y ½`;
        const notaHalf = [pairTag, nota].filter(Boolean).join(" · ");
        const price1 = Math.round((Number(persProd.precio || 0) / 2) * 100) / 100;
        const price2 = Math.round((Number(p2.precio || 0) / 2) * 100) / 100;
        const n1 = `½ ${persProd.nombre}`;
        const n2 = `½ ${p2.nombre}`;
        const stamp = Date.now();
        cart.push({ cartKey: `${persProd.id}__half1_${stamp}`, producto_id: persProd.id, nombre: n1, precio: price1, cantidad: 1, nota: notaHalf });
        cart.push({ cartKey: `${p2.id}__half2_${stamp}`, producto_id: p2.id, nombre: n2, precio: price2, cantidad: 1, nota: notaHalf });
        document.getElementById("modal-personalizar").hidden = true;
        renderPos();
        toast(`${n1} + ${n2} agregadas (${fmtARS(price1 + price2)}) ✓`);
        return;
      }
    }
    const finalName = persChosenSize ? `${persProd.nombre} (${persChosenSize.lbl})` : persProd.nombre;
    const finalPrice = persChosenSize ? persChosenSize.price : persProd.precio;
    const sizeKey = persChosenSize ? `__p${persChosenSize.k}` : "";
    const cartKey = `${persProd.id}${sizeKey}${nota ? `__${nota}` : ""}`;
    const ex = cart.find((c) => c.cartKey === cartKey);
    if (ex) ex.cantidad += 1;
    else cart.push({ cartKey, producto_id: persProd.id, nombre: finalName, precio: finalPrice, cantidad: 1, nota, tamano: persChosenSize ? persChosenSize.k : "" });
    document.getElementById("modal-personalizar").hidden = true;
    renderPos();
    toast(`${finalName} agregado ✓`);
  });

  let rehacerSourceItem = null;
  document.getElementById("btn-rehacer-confirm")?.addEventListener("click", async () => {
    const src = rehacerSourceItem;
    if (!src) return;
    const ped = state.pedidos.find((p) => p.id === src.pedido_id);
    if (!ped) return;
    const motivo = (document.getElementById("rehacer-motivo")?.value || "").trim();
    const nota = motivo ? `[URGENTE · REHACER] ${motivo}` : "[URGENTE · REHACER] Mal armado";
    const maxTanda = state.items.filter((i) => i.pedido_id === ped.id).reduce((m, i) => Math.max(m, Number(i.tanda || 1)), 1);
    const nextTanda = maxTanda + 1;
    let newRow = {
      id: `rh${Date.now()}`,
      pedido_id: ped.id,
      producto_id: isUuid(src.producto_id) ? src.producto_id : null,
      nombre: src.nombre,
      precio: 0,
      cantidad: 1,
      nota,
      destino: "cocina",
      tanda: nextTanda,
      estado_cocina: "pendiente",
    };
    const btn = document.getElementById("btn-rehacer-confirm");
    await runLocked("rehacer", btn, "Enviando…", async () => {
      if (sbClient && sbUser && isUuid(ped.id)) {
        const { data: iData, error: iErr } = await sbClient.from("pedido_items").insert({
          user_id: sbUser.id, pedido_id: ped.id, producto_id: newRow.producto_id,
          nombre: newRow.nombre, precio: 0, cantidad: 1, nota: newRow.nota,
          destino: "cocina", tanda: nextTanda, estado_cocina: "pendiente",
        }).select().single();
        if (iErr) { toast(`Error al enviar rehacer: ${iErr.message}`); return; }
        if (iData) newRow = iData;
        if (ped.estado === "entregado" || ped.estado === "enviando") {
          await sbClient.from("pedidos").update({ estado: "pendiente" }).eq("id", ped.id);
        }
      }
      state.items.push(newRow);
      if (newRow.producto_id) await adjustProductStock(newRow.producto_id, -1, newRow.nombre);
      rehacerModeCuentas.delete(ped.id);
      if (ped.estado === "entregado" || ped.estado === "enviando") ped.estado = "pendiente";
      rehacerSourceItem = null;
      document.getElementById("modal-rehacer").hidden = true;
      saveLocal();
      renderAll();
      playKitchenBell();
      toast(`🚨 1x ${src.nombre} enviado a Cocina (Prioridad 1 · Sin cargo)`);
    });
  });

  // Ítem libre / fuera de carta (solo Local)
  document.getElementById("btn-open-item-libre")?.addEventListener("click", () => {
    if (!IS_GUEST_MODE && !getOpenCaja()) {
      toast("Caja cerrada — abrí la caja en Resumen para cargar pedidos.");
      return;
    }
    document.getElementById("libre-nombre").value = "";
    document.getElementById("libre-precio").value = "";
    document.getElementById("libre-destino").value = "cocina";
    document.getElementById("libre-nota").value = "";
    document.getElementById("modal-item-libre").hidden = false;
    pushNavState("modal");
    setTimeout(() => document.getElementById("libre-nombre")?.focus(), 60);
  });
  document.getElementById("btn-libre-add")?.addEventListener("click", () => {
    const nombre = (document.getElementById("libre-nombre")?.value || "").trim();
    const precio = Number(document.getElementById("libre-precio")?.value || 0);
    const destinoCustom = document.getElementById("libre-destino")?.value === "barra" ? "barra" : "cocina";
    const nota = (document.getElementById("libre-nota")?.value || "").trim();
    if (!nombre) { toast("Ingresá un nombre para el ítem."); return; }
    if (Number.isNaN(precio) || precio < 0) { toast("Ingresá un precio válido."); return; }
    const libreId = `libre_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    cart.push({ cartKey: libreId, producto_id: libreId, nombre, precio, cantidad: 1, nota, isCustom: true, destinoCustom });
    document.getElementById("modal-item-libre").hidden = true;
    renderPos();
    toast(`${nombre} agregado ✓`);
  });

  // Confirmar gustos de helado
  document.getElementById("btn-helado-add").addEventListener("click", () => {
    if (!heladoProd) return;
    if (!heladoPicked.length) {
      const errEl = document.getElementById("err-helado");
      errEl.textContent = "Elegí al menos 1 gusto.";
      errEl.hidden = false;
      return;
    }
    const nota = `Sabores: ${heladoPicked.join(", ")}`;
    const cartKey = `${heladoProd.id}__${heladoPicked.slice().sort().join("|")}`;
    const ex = cart.find((c) => c.cartKey === cartKey);
    if (ex) ex.cantidad += 1;
    else cart.push({ cartKey, producto_id: heladoProd.id, nombre: heladoProd.nombre, precio: heladoProd.precio, cantidad: 1, nota });
    document.getElementById("modal-helado").hidden = true;
    renderPos();
    toast(`${heladoProd.nombre} agregado ✓`);
  });

  // Gesto swipe horizontal en Cocina para cambiar entre Pendientes y Preparación
  (() => {
    const viewCom = document.getElementById("view-comandas");
    if (!viewCom) return;
    let sx = 0, sy = 0;
    viewCom.addEventListener("touchstart", (e) => {
      const t = e.touches?.[0];
      if (!t) return;
      sx = t.clientX;
      sy = t.clientY;
    }, { passive: true });
    viewCom.addEventListener("touchend", (e) => {
      const t = e.changedTouches?.[0];
      if (!t) return;
      const dx = t.clientX - sx;
      const dy = t.clientY - sy;
      if (Math.abs(dx) < 65 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      const next = dx < 0 ? "en_cocina" : "pendiente";
      if (next === comEstadoFilter) return;
      comEstadoFilter = next;
      document.querySelectorAll("#com-estado-chips button").forEach((x) => x.classList.toggle("active", x.dataset.comFilter === comEstadoFilter));
      renderComandas();
    }, { passive: true });
  })();

  // Botón sonido alarma cocina (requiere 1 clic por política del navegador)
  const btnSound = document.getElementById("btn-kitchen-sound");
  if (btnSound) {
    syncSoundBtn();
    btnSound.addEventListener("click", () => {
      soundOn = !soundOn;
      localStorage.setItem(SOUND_KEY, soundOn ? "1" : "0");
      syncSoundBtn();
      if (soundOn) {
        playKitchenBell();
        toast("Alarma de cocina activada 🔔");
      } else {
        toast("Sonido silenciado");
      }
    });
  }

  // Controles de estado del local (admin y básico para encargado)
  const saveLocalCfg = async (patch) => {
    const canBasic = isAdminUser() || getAssignedStaffRole() === "encargado";
    if (!canBasic || !sbClient || !sbUser) return;
    Object.assign(localCfg, patch);
    syncLocalConfigUI();
    const { error } = await sbClient.from("config_local").upsert({
      owner_id: sbUser.id,
      envios_activos: localCfg.envios_activos,
      retiros_activos: localCfg.retiros_activos,
      bodegon_abierto: localCfg.bodegon_abierto !== false,
      helados_abierto: localCfg.helados_abierto !== false,
      mostrar_btns_inicio: localCfg.mostrar_btns_inicio === true,
      mostrar_combos_inicio: localCfg.mostrar_combos_inicio === true,
      mostrar_mas_pedidos_inicio: localCfg.mostrar_mas_pedidos_inicio === true,
      ocultar_precios: localCfg.ocultar_precios === true,
      mostrar_seguimiento: localCfg.mostrar_seguimiento !== false,
      whatsapp_local: getLocalWa(),
      modo_horario: localCfg.modo_horario,
      horarios: localCfg.horarios || makeDefaultHorarios(),
      updated_at: new Date().toISOString(),
    });
    if (error) { toast(`Error: ${error.message}`); return; }
    renderResumen();
    toast("Estado del local actualizado ✓");
  };
  document.getElementById("btn-save-horarios")?.addEventListener("click", async () => {
    const horarios = {};
    document.querySelectorAll("#cfg-horarios-list .horario-day-row").forEach((row) => {
      const dow = row.dataset.hdow;
      horarios[dow] = {
        activo: row.querySelector('[data-hf="activo"]')?.checked ?? true,
        t1_ini: row.querySelector('[data-hf="t1_ini"]')?.value || "",
        t1_fin: row.querySelector('[data-hf="t1_fin"]')?.value || "",
        t2_ini: row.querySelector('[data-hf="t2_ini"]')?.value || "",
        t2_fin: row.querySelector('[data-hf="t2_fin"]')?.value || "",
      };
    });
    const box = document.getElementById("cfg-horarios-list");
    if (box) box.dataset.dirty = "0";
    await saveLocalCfg({ horarios });
    renderHorariosEditor(true);
    toast("Horarios guardados ✓");
  });
  document.getElementById("cfg-horarios-list")?.addEventListener("input", () => {
    const box = document.getElementById("cfg-horarios-list");
    if (box) box.dataset.dirty = "1";
  });
  document.getElementById("cfg-horarios-list")?.addEventListener("change", (e) => {
    const box = document.getElementById("cfg-horarios-list");
    if (box) box.dataset.dirty = "1";
    if (e.target.dataset.hf === "activo") {
      e.target.closest(".horario-day-row")?.classList.toggle("off", !e.target.checked);
    }
  });
  document.addEventListener("click", (e) => {
    const ccBtn = e.target.closest("[data-carta-cat-pick]");
    if (ccBtn) {
      cartaCatFilter = ccBtn.dataset.cartaCatPick || "";
      renderCarta();
      return;
    }
    const qm = e.target.closest("[data-quick-mode]");
    if (qm) {
      const mode = qm.dataset.quickMode;
      if (mode === "helados") {
        saveLocalCfg({ modo_horario: "abierto", bodegon_abierto: false, helados_abierto: true });
      } else if (mode === "todo") {
        saveLocalCfg({ modo_horario: "abierto", bodegon_abierto: true, helados_abierto: true });
      } else if (mode === "cerrado") {
        saveLocalCfg({ modo_horario: "cerrado" });
      } else if (mode === "auto") {
        saveLocalCfg({ modo_horario: "auto", bodegon_abierto: true, helados_abierto: true });
      }
      return;
    }
    const qt = e.target.closest("[data-quick-toggle]");
    if (qt) {
      const kind = qt.dataset.quickToggle;
      if (kind === "envios") saveLocalCfg({ envios_activos: !(localCfg.envios_activos !== false) });
      else if (kind === "retiros") saveLocalCfg({ retiros_activos: !(localCfg.retiros_activos !== false) });
      return;
    }
    if (e.target.closest("[data-quick-enable-del]")) {
      saveLocalCfg({ envios_activos: true, retiros_activos: true });
      return;
    }
    if (e.target.closest("[data-quick-disable-del]")) {
      saveLocalCfg({ envios_activos: false, retiros_activos: false });
      return;
    }
  });
  document.getElementById("cfg-btns-inicio")?.addEventListener("change", (e) => saveLocalCfg({ mostrar_btns_inicio: e.target.checked }));
  document.getElementById("cfg-combos-inicio")?.addEventListener("change", (e) => saveLocalCfg({ mostrar_combos_inicio: e.target.checked }));
  document.getElementById("cfg-mas-pedidos-inicio")?.addEventListener("change", (e) => saveLocalCfg({ mostrar_mas_pedidos_inicio: e.target.checked }));
  document.getElementById("cfg-ocultar-precios")?.addEventListener("change", (e) => saveLocalCfg({ ocultar_precios: e.target.checked }));
  document.getElementById("cfg-seguimiento")?.addEventListener("change", (e) => saveLocalCfg({ mostrar_seguimiento: e.target.checked }));
  document.getElementById("btn-save-wa")?.addEventListener("click", () => {
    const raw = (document.getElementById("cfg-whatsapp")?.value || "").replace(/\D/g, "");
    if (!raw || raw.length < 10) { toast("Ingresá un número de WhatsApp válido (ej. +54 9 2324 47-4786)."); return; }
    saveLocalCfg({ whatsapp_local: raw });
  });

  // Reservas de mesas
  document.getElementById("form-sabor")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const nombre = (document.getElementById("sabor-nombre-inp")?.value || "").trim();
    if (!nombre) return;
    if (!state.heladoSabores) state.heladoSabores = [];
    const editId = window.__editingSaborId;
    if (editId) {
      const s = state.heladoSabores.find((x) => String(x.id) === String(editId));
      if (s) {
        if (sbClient && sbUser && isUuid(s.id)) {
          const { error } = await sbClient.from("helado_sabores").update({ nombre }).eq("id", s.id);
          if (error) { toast(`Error: ${error.message}`); return; }
        }
        s.nombre = nombre;
      }
      document.getElementById("modal-sabor").hidden = true;
      saveLocal();
      renderCarta();
      toast("Sabor actualizado ✓");
      return;
    }
    const orden = state.heladoSabores.reduce((m, s) => Math.max(m, Number(s.orden || 0)), 0) + 1;
    if (sbClient && sbUser) {
      const { data, error } = await sbClient
        .from("helado_sabores")
        .insert({ nombre, disponible: true, orden, user_id: sbUser.id })
        .select()
        .single();
      if (error || !data) { toast(`Error: ${error?.message || "No se pudo agregar el sabor."}`); return; }
      state.heladoSabores.push(data);
    } else {
      state.heladoSabores.push({ id: `sab_${Date.now()}`, nombre, disponible: true, orden });
    }
    document.getElementById("modal-sabor").hidden = true;
    saveLocal();
    renderCarta();
    toast(`Sabor "${nombre}" agregado ✓`);
  });

  document.getElementById("btn-open-reservas")?.addEventListener("click", () => {
    const fEl = document.getElementById("res-fecha-filter");
    if (fEl && !fEl.value) fEl.value = todayIso();
    renderReservas();
    document.getElementById("modal-reservas").hidden = false;
    pushNavState("modal");
  });
  document.getElementById("res-fecha-filter")?.addEventListener("change", renderReservas);
  document.getElementById("btn-toggle-res-form")?.addEventListener("click", () => {
    const form = document.getElementById("form-reserva");
    if (form) form.hidden = !form.hidden;
  });
  document.getElementById("btn-cancel-res-form")?.addEventListener("click", () => {
    const form = document.getElementById("form-reserva");
    if (form) { form.reset(); form.hidden = true; }
  });
  document.getElementById("form-reserva")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!sbClient || !sbUser) { toast("Conectate a la nube para guardar reservas."); return; }
    const nombre = (document.getElementById("res-nombre")?.value || "").trim();
    const personas = Math.max(1, parseInt(document.getElementById("res-personas")?.value || "2", 10) || 2);
    const fecha = document.getElementById("res-fecha-filter")?.value || todayIso();
    const hora = document.getElementById("res-hora")?.value || "21:00";
    const mesa = (document.getElementById("res-mesa")?.value || "").trim();
    const telefono = (document.getElementById("res-tel")?.value || "").trim();
    const nota = (document.getElementById("res-nota")?.value || "").trim();
    if (!nombre) { toast("Completá el nombre de la reserva."); return; }
    const { data, error } = await sbClient
      .from("reservas")
      .insert({ user_id: sbUser.id, nombre, personas, fecha, hora, mesa, telefono, nota, estado: "confirmada" })
      .select()
      .single();
    if (error || !data) { toast(`Error al guardar: ${error?.message || "desconocido"}`); return; }
    reservasList.push(data);
    e.target.reset();
    document.getElementById("res-personas").value = "2";
    document.getElementById("res-hora").value = "21:00";
    e.target.hidden = true;
    renderReservas();
    toast(`Reserva guardada (${nombre} · ${personas} pers.) ✓`);
  });
  document.getElementById("reservas-list")?.addEventListener("click", async (e) => {
    const estBtn = e.target.closest("[data-res-est]");
    if (estBtn) {
      const id = estBtn.dataset.resEst;
      const estado = estBtn.dataset.est;
      const r = reservasList.find((x) => x.id === id);
      if (!r) return;
      const linkedPed = r.pedido_id ? state.pedidos.find((p) => p.id === r.pedido_id && p.estado !== "cancelado") : null;
      const linkedHasItems = Boolean(linkedPed && (Number(linkedPed.total || 0) > 0 || state.items.some((i) => i.pedido_id === linkedPed.id)));
      const alreadyLinked = Boolean(linkedPed);
      if ((estado === "confirmada" || estado === "cancelada") && linkedHasItems) {
        toast("No se puede deshacer ni cancelar: la mesa ya tiene pedidos cargados.");
        return;
      }
      if ((estado === "confirmada" || estado === "cancelada") && linkedPed && !linkedHasItems) {
        if (sbClient && sbUser) {
          const { error: rErr } = await sbClient.from("reservas").update({ estado, pedido_id: null }).eq("id", id);
          if (rErr) { toast(`Error: ${rErr.message}`); return; }
          await sbClient.from("pedidos").delete().eq("id", linkedPed.id);
        }
        state.pedidos = state.pedidos.filter((p) => p.id !== linkedPed.id);
        expandedCuentas.delete(linkedPed.id);
        r.estado = estado;
        r.pedido_id = null;
        renderReservas();
        renderCuentas();
        renderResumen();
        toast(estado === "cancelada" ? "Reserva cancelada y cuenta vacía eliminada ✓" : "Reserva deshecha y cuenta vacía eliminada ✓");
        return;
      }
      if (estado === "sentada" && !alreadyLinked && sbClient && sbUser) {
        const nextNum = state.pedidos.reduce((m, p) => Math.max(m, Number(p.numero || 0)), 0) + 1;
        const notaTxt = [`Reserva · ${r.personas} pers.`, r.notas].filter(Boolean).join(" · ");
        const { data: newPed, error: pErr } = await sbClient
          .from("pedidos")
          .insert({
            user_id: sbUser.id,
            numero: nextNum,
            cliente: r.nombre || "Mesa reservada",
            tipo: "mesa",
            mesa_o_dir: r.mesa || "",
            estado: "pendiente",
            pagado: false,
            total: 0,
            nota: notaTxt,
            caja_id: getOpenCaja()?.id || null,
            creado_por: activeStaff || "",
          })
          .select()
          .single();
        if (pErr) { toast(`Error al crear cuenta: ${pErr.message}`); return; }
        const { error: rErr } = await sbClient.from("reservas").update({ estado, pedido_id: newPed.id }).eq("id", id);
        if (rErr) { toast(`Error: ${rErr.message}`); return; }
        r.estado = estado;
        r.pedido_id = newPed.id;
        state.pedidos.unshift(newPed);
        ctaEstadoFilter = "abiertas";
        expandedCuentas.add(newPed.id);
        renderReservas();
        renderCuentas();
        renderResumen();
        const modal = document.getElementById("modal-reservas");
        if (modal) modal.hidden = true;
        goView("cuentas");
        toast(`Cuenta #${newPed.numero} abierta para ${r.nombre} ✓`);
        return;
      }
      if (sbClient && sbUser) {
        const { error } = await sbClient.from("reservas").update({ estado }).eq("id", id);
        if (error) { toast(`Error: ${error.message}`); return; }
      }
      r.estado = estado;
      renderReservas();
      toast(estado === "sentada" ? (alreadyLinked ? "Reserva sentada (ya tiene cuenta abierta)" : "Reserva marcada como sentada ✓") : estado === "cancelada" ? "Reserva cancelada" : "Reserva confirmada");
      return;
    }
    const delBtn = e.target.closest("[data-res-del]");
    if (delBtn) {
      const id = delBtn.dataset.resDel;
      const r = reservasList.find((x) => x.id === id);
      if (!r) return;
      openConfirm("Eliminar reserva", `¿Eliminar la reserva de "${r.nombre}" (${r.personas} pers.)?`, async () => {
        if (!(await sbDelete("reservas", id))) return;
        reservasList = reservasList.filter((x) => x.id !== id);
        renderReservas();
        toast("Reserva eliminada");
      });
    }
  });

  // QR de la carta (Arte-Sano Carta) — enlace editable + descarga PNG + impresión
  const QR_URL_KEY = "as_qr_url";
  const DEFAULT_QR_URL = "https://artesano-pedidos-rust.vercel.app/";
  const getQrUrl = () => {
    try { return (localStorage.getItem(QR_URL_KEY) || "").trim() || DEFAULT_QR_URL; } catch (_) { return DEFAULT_QR_URL; }
  };
  const applyQrUrl = (raw) => {
    const url = (raw || "").trim() || DEFAULT_QR_URL;
    const img = document.getElementById("qr-carta-img");
    const lbl = document.getElementById("qr-carta-url-lbl");
    const inp = document.getElementById("qr-carta-url-inp");
    if (img) img.src = `https://api.qrserver.com/v1/create-qr-code/?size=360x360&format=png&margin=4&data=${encodeURIComponent(url)}`;
    if (lbl) lbl.textContent = url.replace(/^https?:\/\//i, "").replace(/\/$/, "");
    if (inp) inp.value = url;
    try { localStorage.setItem(QR_URL_KEY, url); } catch (_) {}
  };
  applyQrUrl(getQrUrl());
  document.getElementById("btn-qr-apply")?.addEventListener("click", () => {
    const val = (document.getElementById("qr-carta-url-inp")?.value || "").trim();
    if (!val || !/^https?:\/\//i.test(val)) { toast("Ingresá un enlace válido (https://...)."); return; }
    applyQrUrl(val);
    toast("Enlace del QR actualizado ✓");
  });

  document.getElementById("btn-qr-download")?.addEventListener("click", () => {
    const img = document.getElementById("qr-carta-img");
    if (!img) return;
    const qrLabel = getQrUrl().replace(/^https?:\/\//i, "").replace(/\/$/, "");
    const draw = () => {
      const c = document.createElement("canvas");
      c.width = 600;
      c.height = 760;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.strokeStyle = "#111827";
      ctx.lineWidth = 10;
      ctx.strokeRect(20, 20, c.width - 40, c.height - 40);
      ctx.fillStyle = "#111827";
      ctx.textAlign = "center";
      ctx.font = "bold 56px Georgia, serif";
      ctx.fillText("Arte-Sano", c.width / 2, 112);
      ctx.fillStyle = "#E86A17";
      ctx.font = "bold 28px Arial, sans-serif";
      ctx.fillText("CARTA", c.width / 2, 158);
      ctx.drawImage(img, 100, 195, 400, 400);
      ctx.fillStyle = "#4B5563";
      ctx.font = "22px Arial, sans-serif";
      ctx.fillText("Escaneá para ver nuestra carta", c.width / 2, 650);
      ctx.fillStyle = "#6B7280";
      ctx.font = "18px Arial, sans-serif";
      ctx.fillText(qrLabel, c.width / 2, 690);
      const a = document.createElement("a");
      a.download = "Arte-Sano-Carta-QR.png";
      a.href = c.toDataURL("image/png");
      a.click();
    };
    try {
      draw();
      toast("QR descargado ✓");
    } catch (_) {
      window.open(img.src, "_blank");
    }
  });
  document.getElementById("btn-qr-print")?.addEventListener("click", () => {
    const img = document.getElementById("qr-carta-img");
    if (!img) return;
    const qrLabel = getQrUrl().replace(/^https?:\/\//i, "").replace(/\/$/, "");
    const w = window.open("", "_blank", "width=520,height=680");
    if (!w) { toast("Permití ventanas emergentes para imprimir."); return; }
    w.document.write(`<!doctype html><html><head><title>Arte-Sano Carta QR</title><style>body{margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;font-family:Arial,sans-serif;background:#fff}.card{border:4px solid #111827;border-radius:20px;padding:28px 36px;text-align:center}.t{font-family:Georgia,serif;font-size:40px;font-weight:700;color:#111827;margin:0}.s{font-size:18px;font-weight:800;letter-spacing:.18em;color:#E86A17;margin:6px 0 20px;text-transform:uppercase}.u{font-size:13px;color:#6B7280;margin-top:14px}</style></head><body><div class="card"><div class="t">Arte-Sano</div><div class="s">Carta</div><img src="${img.src}" width="260" height="260" onload="window.print()" /><div class="u">${esc(qrLabel)}</div></div></body></html>`);
    w.document.close();
  });

  // Respaldo de carta en Supabase + mantenimiento (solo admin)
  const calcFakePriceFor = (prod) => {
    const cname = catNameOf(prod.categoria_id);
    const n = String(prod.nombre || "");
    if (cname === "Pizzas") {
      if (/Triple Fugazzeta|Reina Boom|Bondiola|Arte-Sano/i.test(n)) return 17500;
      if (/Roquefort|Palmitos|Champiñones|Anchoas|Calabresa/i.test(n)) return 16000;
      if (/Capresse|Primavera|Pollo|Napolitana|Mortadela/i.test(n)) return 15000;
      return 14000;
    }
    if (cname === "Milanesas XXL") return 25000;
    if (cname === "Hamburguesas") return 12500;
    if (cname === "Empanadas") return 1800;
    if (cname === "Postres") return 6500;
    if (cname === "Infusiones") return 2800;
    if (cname === "Cervezas") {
      if (/1 lt/i.test(n)) return 6500;
      if (/750/i.test(n)) return 5800;
      if (/artesanal/i.test(n)) return 5500;
      return 4500;
    }
    if (cname === "Latas") return 3800;
    if (cname === "Tragos") return 7200;
    if (cname === "Línea Coca-Cola") return /1,5|1,75/.test(n) ? 4800 : 2800;
    if (cname === "Aguas y Jugos") return 2500;
    if (/plato del d[ií]a/i.test(cname)) return 14500;
    if (cname === "Helados") return /1 KG/i.test(n) ? 21000 : /1\/2/i.test(n) ? 13000 : 7000;
    return 5000;
  };

  document.getElementById("btn-backup-save")?.addEventListener("click", async () => {
    if (!isAdminUser() || !sbClient || !sbUser) return;
    const d = new Date();
    const defName = `Respaldo ${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    const raw = window.prompt("Nombre del respaldo:", defName);
    const nombre = (raw || "").trim();
    if (!nombre) return;
    const datos = {
      version: 1,
      fecha: d.toISOString(),
      categorias: state.categorias || [],
      productos: state.productos || [],
      stock_grupos: state.stockGrupos || [],
      helado_sabores: state.heladoSabores || [],
      config_local: {
        envios_activos: localCfg.envios_activos,
        retiros_activos: localCfg.retiros_activos,
        bodegon_abierto: localCfg.bodegon_abierto,
        helados_abierto: localCfg.helados_abierto,
        mostrar_btns_inicio: localCfg.mostrar_btns_inicio,
        modo_horario: localCfg.modo_horario,
        horarios: localCfg.horarios,
      },
    };
    const { data, error } = await sbClient
      .from("carta_backups")
      .insert({ user_id: sbUser.id, nombre, datos })
      .select()
      .single();
    if (error || !data) { toast(`Error al guardar respaldo: ${error?.message || "desconocido"}`); return; }
    cartaBackups.unshift(data);
    renderBackups();
    toast("Respaldo guardado en Supabase ✓");
  });

  document.getElementById("backups-list")?.addEventListener("click", async (e) => {
    if (!isAdminUser() || !sbClient || !sbUser) return;
    const dlBtn = e.target.closest("[data-backup-dl]");
    if (dlBtn) {
      const b = cartaBackups.find((x) => x.id === dlBtn.dataset.backupDl);
      if (!b) return;
      const blob = new Blob([JSON.stringify(b.datos || {}, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `artesano-${String(b.nombre || "respaldo").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
      return;
    }
    const delBtn = e.target.closest("[data-backup-del]");
    if (delBtn) {
      const id = delBtn.dataset.backupDel;
      const b = cartaBackups.find((x) => x.id === id);
      if (!b) return;
      openConfirm("Eliminar respaldo", `¿Eliminar "${b.nombre}" de Supabase?`, async () => {
        const { error } = await sbClient.from("carta_backups").delete().eq("id", id);
        if (error) { toast(`Error: ${error.message}`); return; }
        cartaBackups = cartaBackups.filter((x) => x.id !== id);
        renderBackups();
        toast("Respaldo eliminado");
      });
      return;
    }
    const resBtn = e.target.closest("[data-backup-restore]");
    if (resBtn) {
      const b = cartaBackups.find((x) => x.id === resBtn.dataset.backupRestore);
      if (!b || !b.datos) return;
      openConfirm("Restaurar respaldo", `¿Restaurar "${b.nombre}"? Se actualizarán categorías, productos, stock y sabores según esa copia.`, async () => {
        const d = b.datos;
        if (Array.isArray(d.stock_grupos) && d.stock_grupos.length) {
          const { error } = await sbClient.from("stock_grupos").upsert(d.stock_grupos);
          if (error) { toast(`Error stock: ${error.message}`); return; }
        }
        if (Array.isArray(d.categorias) && d.categorias.length) {
          const { error } = await sbClient.from("categorias").upsert(d.categorias);
          if (error) { toast(`Error categorías: ${error.message}`); return; }
        }
        if (Array.isArray(d.productos) && d.productos.length) {
          const { error } = await sbClient.from("productos").upsert(d.productos);
          if (error) { toast(`Error productos: ${error.message}`); return; }
        }
        if (Array.isArray(d.helado_sabores) && d.helado_sabores.length) {
          const { error } = await sbClient.from("helado_sabores").upsert(d.helado_sabores);
          if (error) { toast(`Error sabores: ${error.message}`); return; }
        }
        if (d.config_local) {
          await sbClient.from("config_local").upsert({ owner_id: sbUser.id, ...d.config_local, updated_at: new Date().toISOString() });
        }
        await loadFromCloud();
        toast("Respaldo restaurado correctamente ✓");
      }, "Restaurar", false, "Restaurando…");
    }
  });

  document.getElementById("btn-maint-reset-orders")?.addEventListener("click", async () => {
    if (!isAdminUser() || !sbClient || !sbUser) return;
    const chk = window.prompt("Esta acción borra TODOS los pedidos y cajas.\nPara confirmar, escribí BORRAR:");
    if (String(chk || "").trim().toUpperCase() !== "BORRAR") {
      if (chk !== null) toast("Cancelado (tenés que escribir BORRAR).");
      return;
    }
    const { data, error } = await sbClient.rpc("admin_reiniciar_pedidos");
    if (error) { toast(`Error: ${error.message}`); return; }
    state.pedidos = [];
    state.items = [];
    state.cajas = [];
    saveLocal();
    renderAll();
    toast(`Pedidos reiniciados a 0 (${data?.pedidos_borrados ?? 0} pedidos, ${data?.cajas_borradas ?? 0} cajas) ✓`);
  });

  document.getElementById("btn-maint-zero-prices")?.addEventListener("click", () => {
    if (!isAdminUser() || !sbClient || !sbUser) return;
    openConfirm("Poner precios en $0", "¿Dejar todos los productos en $0? (Sugerencia: guardá un respaldo antes.)", async () => {
      const { error } = await sbClient
        .from("productos")
        .update({ precio: 0, precio_p1: null, precio_p2: null, precio_p4: null })
        .eq("user_id", sbUser.id);
      if (error) { toast(`Error: ${error.message}`); return; }
      await loadFromCloud();
      toast("Todos los precios quedaron en $0 ✓");
    }, "Poner en $0", true, "Actualizando…");
  });

  document.getElementById("btn-maint-fake-prices")?.addEventListener("click", () => {
    if (!isAdminUser() || !sbClient || !sbUser) return;
    const zeros = state.productos.filter((p) => Number(p.precio || 0) <= 0);
    if (!zeros.length) { toast("No hay productos en $0."); return; }
    openConfirm("Precios ficticios", `¿Asignar precios ficticios a ${zeros.length} producto(s) que están en $0?`, async () => {
      const byPrice = new Map();
      const milaUpdates = [];
      zeros.forEach((p) => {
        const cname = catNameOf(p.categoria_id);
        if (/milanesa/i.test(cname)) {
          const p1 = /Americana/i.test(p.nombre) ? 19000 : /Pollo/i.test(p.nombre) ? 14500 : /Fugazzeta/i.test(p.nombre) ? 16500 : 15500;
          const p2 = /Americana/i.test(p.nombre) ? 32000 : /Pollo/i.test(p.nombre) ? 24000 : /Fugazzeta/i.test(p.nombre) ? 28000 : 26000;
          const p4 = /Americana/i.test(p.nombre) ? 57500 : /Pollo/i.test(p.nombre) ? 43000 : /Fugazzeta/i.test(p.nombre) ? 50000 : 47000;
          milaUpdates.push(sbClient.from("productos").update({ precio: p1, precio_p1: p1, precio_p2: p2, precio_p4: p4 }).eq("id", p.id));
          return;
        }
        const fake = calcFakePriceFor(p);
        if (!byPrice.has(fake)) byPrice.set(fake, []);
        byPrice.get(fake).push(p.id);
      });
      await Promise.all([
        ...milaUpdates,
        ...[...byPrice.entries()].map(([price, ids]) =>
          sbClient.from("productos").update({ precio: price }).in("id", ids)
        ),
      ]);
      await loadFromCloud();
      toast(`Precios ficticios aplicados a ${zeros.length} producto(s) ✓`);
    }, "Aplicar precios", false, "Aplicando…");
  });

  const activateNPerCat = (limit) => {
    if (!isAdminUser() || !sbClient || !sbUser) return;
    openConfirm(`Activar ${limit} por categoría`, `¿Dejar activos solo ${limit} productos por cada categoría y ocultar el resto?`, async () => {
      const countByCat = new Map();
      const onIds = [];
      const offIds = [];
      state.productos.forEach((p) => {
        const cid = p.categoria_id || "_none";
        const cur = countByCat.get(cid) || 0;
        if (cur < limit) {
          onIds.push(p.id);
          countByCat.set(cid, cur + 1);
        } else {
          offIds.push(p.id);
        }
      });
      if (onIds.length) await sbClient.from("productos").update({ disponible: true }).in("id", onIds);
      if (offIds.length) await sbClient.from("productos").update({ disponible: false }).in("id", offIds);
      await loadFromCloud();
      toast(`Listo: ${onIds.length} activos (${limit} por categoría), ${offIds.length} ocultos ✓`);
    }, "Aplicar", false, "Aplicando…");
  };
  document.getElementById("btn-maint-two-per-cat")?.addEventListener("click", () => activateNPerCat(2));
  document.getElementById("btn-maint-four-per-cat")?.addEventListener("click", () => activateNPerCat(4));
  document.getElementById("btn-maint-hide-all")?.addEventListener("click", () => {
    if (!isAdminUser() || !sbClient || !sbUser) return;
    openConfirm("Ocultar todos los productos", "¿Apagar el ojo (no disponible) de todos los productos de la carta?", async () => {
      const { error } = await sbClient.from("productos").update({ disponible: false }).eq("user_id", sbUser.id);
      if (error) { toast(`Error: ${error.message}`); return; }
      await loadFromCloud();
      toast("Todos los productos quedaron ocultos ✓");
    }, "Ocultar todos", false, "Ocultando…");
  });
  document.getElementById("btn-maint-show-all")?.addEventListener("click", () => {
    if (!isAdminUser() || !sbClient || !sbUser) return;
    openConfirm("Mostrar todos los productos", "¿Activar el ojo (disponible) de todos los productos de la carta?", async () => {
      const { error } = await sbClient.from("productos").update({ disponible: true }).eq("user_id", sbUser.id);
      if (error) { toast(`Error: ${error.message}`); return; }
      await loadFromCloud();
      toast("Todos los productos quedaron visibles ✓");
    }, "Mostrar todos", false, "Activando…");
  });

  // Funciones seguras para Cliente (visitante sin login)
  // -----------------------------------------------------------------------
  // 13. API PÚBLICA DE CLIENTE (CARTA, VISITAS Y SEGUIMIENTO EN VIVO)
  // -----------------------------------------------------------------------
  const loadGuestMenu = async () => {
    if (!sbClient) return;
    if (IS_GUEST_MODE) {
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
      localCfg = {
        envios_activos: data.config_local.envios_activos !== false,
        retiros_activos: data.config_local.retiros_activos !== false,
        bodegon_abierto: data.config_local.bodegon_abierto !== false,
        helados_abierto: data.config_local.helados_abierto !== false,
        mostrar_btns_inicio: data.config_local.mostrar_btns_inicio === true,
        mostrar_combos_inicio: data.config_local.mostrar_combos_inicio === true,
        mostrar_mas_pedidos_inicio: data.config_local.mostrar_mas_pedidos_inicio === true,
        ocultar_precios: data.config_local.ocultar_precios === true,
        mostrar_seguimiento: data.config_local.mostrar_seguimiento !== false,
        whatsapp_local: data.config_local.whatsapp_local || LOCAL_WA,
        modo_horario: data.config_local.modo_horario || "auto",
        horarios: data.config_local.horarios && Object.keys(data.config_local.horarios).length ? data.config_local.horarios : makeDefaultHorarios(),
        caja_abierta: data.config_local.caja_abierta === true,
        loaded: true,
      };
    } else {
      localCfg.loaded = true;
    }
    state.categorias = data.categorias || [];
    state.productos = data.productos || [];
    state.stockGrupos = data.stock_grupos || [];
    state.heladoSabores = data.helado_sabores || [];
    if (IS_GUEST_MODE && (IS_HELADOS_ROUTE || (!isBodegonOpenNow() && isHeladosOpenNow()))) {
      activeCatFilter = "__postres__";
    }
    syncLocalConfigUI();
    renderPos();
    if (IS_GUEST_MODE) {
      renderInicio();
      if (IS_HELADOS_ROUTE && !window.__heladosRouteApplied) {
        window.__heladosRouteApplied = true;
        goView("pos");
      }
    }
  };

  const loadMyGuestOrders = async () => {
    if (!sbClient || !IS_GUEST_MODE) return;
    const listEl = document.getElementById("micuenta-list");
    const badge = document.getElementById("nav-badge-my");
    if (badge) badge.textContent = myGuestOrders.length;
    if (!myGuestOrders.length) {
      if (listEl) listEl.innerHTML = `<div class="empty-state">Todavía no hiciste pedidos desde este teléfono.</div>`;
      return;
    }
    const results = await Promise.all(
      myGuestOrders.slice(0, 10).map((o) =>
        sbClient.rpc("cliente_estado_pedido", { p_id: o.id, p_token: o.token }).then((r) => r.data).catch(() => null)
      )
    );
    myGuestData = results.filter(Boolean);
    if (!listEl) return;
    if (!myGuestData.length) {
      listEl.innerHTML = `<div class="empty-state">No se encontraron pedidos activos.</div>`;
      return;
    }
    // Detectar cambios de horario hechos por el admin y notificar al cliente
    let horasDirty = false;
    myGuestData.forEach((p) => {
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
        const notifMsg = p.tipo === "envio"
          ? `Tu pedido #${p.numero} está en proceso de entrega. Nuevo horario: ${p.hora_entrega} hs.`
          : `Horario actualizado para retirar tu pedido #${p.numero}: ${p.hora_entrega} hs.`;
        toast(`🔔 ${notifMsg}`);
        try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (_) {}
        try {
          if ("Notification" in window && Notification.permission === "granted") {
            new Notification("Arte-Sano", { body: notifMsg, icon: "/icon.svg" });
          }
        } catch (_) {}
      }
    });
    if (horasDirty) saveMyHoras(myGuestHoras);

    const totalPendGuest = myGuestData.filter((p) => !p.pagado).reduce((s, p) => s + Number(p.total || 0), 0);
    const pendCountGuest = myGuestData.filter((p) => !p.pagado).length;
    const headerSummary = pendCountGuest > 1
      ? `<div class="summary-bar" style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;background:var(--surface-2);border-radius:10px;margin-bottom:12px;font-weight:800;color:var(--navy)">
           <span>Total pendiente (${pendCountGuest} cuentas)</span>
           <span class="money" style="font-size:16px">${fmtARS(totalPendGuest)}</span>
         </div>`
      : "";
    listEl.innerHTML = headerSummary + myGuestData.map((p) => {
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
      const envioBanner = isEnviando
        ? `<div class="hora-changed-alert">🚚 ¡Tu pedido está en camino!</div>`
        : "";
      const hRec = myGuestHoras[p.id];
      const changedBanner = p.tipo !== "mesa" && p.hora_entrega && hRec?.changed && !p.pagado
        ? `<div class="hora-changed-alert">${p.tipo === "envio"
            ? `🚚 Tu pedido está en proceso de entrega · Nuevo horario: ${esc(p.hora_entrega)} hs (pediste ${esc(hRec.initial)} hs)`
            : `🔔 Horario actualizado para retirar: ${esc(p.hora_entrega)} hs (pediste ${esc(hRec.initial)} hs)`}</div>`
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
          ${!p.pagado
            ? (() => {
                const canGuestAdd = est === "pendiente" && (p.estado || "pendiente") === "pendiente" && (p.items || []).every((i) => (i.estado_cocina || "pendiente") === "pendiente");
                return `<div class="comanda-actions"><button type="button" class="btn btn-ok btn-sm" data-guest-wa="${esc(p.id)}">WhatsApp</button>${canGuestAdd ? `<button type="button" class="btn btn-primary btn-sm" data-guest-add="${esc(p.id)}">+ Sumar productos</button>` : ""}</div>`;
              })()
            : (est === "listo" && (p.tipo !== "envio" || isEntregado)
                ? `<div class="comanda-actions"><button type="button" class="btn btn-sm" data-guest-archive="${esc(p.id)}" data-num="${esc(p.numero)}">Quitar de mi lista</button></div>`
                : "")}
        </div>`;
    }).join("");
  };

  const btnGoAdminSide = document.getElementById("btn-go-admin-side");
  if (btnGoAdminSide) {
    btnGoAdminSide.addEventListener("click", () => { window.location.href = "/admin"; });
  }
  const btnEnterGuest = document.getElementById("btn-enter-guest");
  if (btnEnterGuest) {
    btnEnterGuest.addEventListener("click", () => { window.location.href = "/"; });
  }
  const copyGuestLinkFn = async () => {
    closeMoreMenu();
    const url = `${window.location.origin}/`;
    try { await navigator.clipboard.writeText(url); toast("Link cliente copiado ✓"); } catch (_) { toast(url); }
  };
  document.getElementById("btn-copy-guest-link")?.addEventListener("click", copyGuestLinkFn);
  document.getElementById("btn-copy-guest-more")?.addEventListener("click", copyGuestLinkFn);
  const btnRefMy = document.getElementById("btn-refresh-my");
  if (btnRefMy) btnRefMy.addEventListener("click", loadMyGuestOrders);

  // Poll automático cada 8s (pedidos nuevos + recordatorios de retiro/envío + estado cliente)
  setInterval(() => {
    if (!sbClient || document.visibilityState !== "visible") return;
    if (IS_GUEST_MODE) { loadMyGuestOrders(); return; }
    if (sbUser && currentView === "comandas") loadFromCloud();
    checkHoraReminders();
    if (currentView === "comandas") renderComandas();
  }, 8000);

  // Boot + Service Worker + Manifest dinámico (2 PWAs separadas: Cliente / naranja vs Admin /admin turquesa)
  if (IS_STAFF_ROUTE) {
    document.querySelector('link[rel="manifest"]')?.setAttribute("href", "/manifest-admin.json?v=78");
    document.querySelector('link[rel="icon"]')?.setAttribute("href", "/icon-admin.svg?v=78");
    document.querySelector('link[rel="apple-touch-icon"]')?.setAttribute("href", "/icon-admin.svg?v=78");
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", "#2496A7");
    document.querySelectorAll(".brand-logo, .topbar-brand-logo, .pwa-ib-icon").forEach((img) => { img.src = "/icon-admin.svg?v=78"; });
    const ibTitle = document.querySelector(".pwa-ib-text strong");
    if (ibTitle) ibTitle.textContent = "Instalá Arte-Sano Local";
  }
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  const PWA_DISMISS_KEY = "synaux_pwa_dismiss_v1";
  let deferredInstallPrompt = null;
  const isStandalone = () =>
    window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent || "") && !window.MSStream;
  const wasDismissedRecently = () => {
    try {
      const ts = Number(localStorage.getItem(PWA_DISMISS_KEY) || "0");
      return ts > 0 && Date.now() - ts < 3 * 24 * 60 * 60 * 1000;
    } catch (_) { return false; }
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
    try { localStorage.setItem(PWA_DISMISS_KEY, String(Date.now())); } catch (_) {}
    document.getElementById("pwa-install-banner").hidden = true;
  });
  if (isIOS() && !isStandalone()) showInstallBanner(true);
  let initialView = IS_GUEST_MODE ? "inicio" : currentRole === "encargado" ? "cuentas" : "pos";
  try {
    const savedV = sessionStorage.getItem(IS_GUEST_MODE ? "as_view_guest" : "as_view_staff");
    const allowedViews = IS_GUEST_MODE
      ? ["inicio", "pos", "micuenta"]
      : currentRole === "encargado"
        ? ["cuentas", "resumen", "carta", "usuarios"]
        : ["pos", "comandas", "cuentas", "carta"];
    if (savedV && allowedViews.includes(savedV) && document.getElementById(`view-${savedV}`)) initialView = savedV;
  } catch (_) {}
  try { history.replaceState({ synaux: "root", view: initialView }, ""); history.pushState({ synaux: "guard" }, ""); } catch (_) {}
  loadCartDraft();
  ["cart-cliente", "cart-direccion", "cart-hora"].forEach((id) => {
    document.getElementById(id)?.addEventListener("input", saveCartDraft);
  });
  applyRole(IS_GUEST_MODE ? "cliente" : currentRole, false);
  document.querySelectorAll("#cart-tipo-tabs button").forEach((x) => x.classList.toggle("active", x.dataset.tipo === cartTipo));
  syncCartHoraVisibility();
  goView(initialView, true);
  if (!IS_GUEST_MODE && currentRole === "mesero" && initialView === "carta") {
    document.querySelectorAll("[data-open-stock]").forEach((b) => b.classList.add("active"));
  }
  renderAll();
  document.getElementById("btn-change-mode")?.addEventListener("click", () => {
    document.getElementById("modal-welcome-cliente").hidden = false;
    pushNavState("modal");
  });
  const FONT_SCALE_KEY = "as_font_scale";
  const applyFontScale = (lvl, notify = false) => {
    const n = (Number(lvl) || 0) % 3;
    const btn = document.getElementById("btn-font-scale");
    if (n === 0) document.documentElement.removeAttribute("data-font-scale");
    else document.documentElement.setAttribute("data-font-scale", String(n));
    if (btn) btn.textContent = n === 0 ? "A+" : n === 1 ? "A++" : "A";
    try { localStorage.setItem(FONT_SCALE_KEY, String(n)); } catch (_) {}
    if (notify) toast(n === 0 ? "Texto normal" : n === 1 ? "Texto grande ✓" : "Texto muy grande ✓");
  };
  const savedFontScale = (() => {
    try { return localStorage.getItem(FONT_SCALE_KEY); } catch (_) { return null; }
  })();
  applyFontScale(savedFontScale === null ? 1 : savedFontScale, false);
  document.getElementById("btn-font-scale")?.addEventListener("click", () => {
    const cur = Number(document.documentElement.getAttribute("data-font-scale") || 0);
    applyFontScale((cur + 1) % 3, true);
  });
  document.getElementById("btn-wc-take")?.addEventListener("click", () => {
    guestBrowseOnly = false;
    document.getElementById("modal-welcome-cliente").hidden = true;
    try { sessionStorage.setItem("as_welcome_done", "1"); sessionStorage.removeItem("as_browse_only"); } catch (_) {}
    syncLocalConfigUI();
  });
  document.getElementById("btn-wc-dine")?.addEventListener("click", () => {
    guestBrowseOnly = true;
    cart = [];
    document.getElementById("modal-welcome-cliente").hidden = true;
    try { sessionStorage.setItem("as_welcome_done", "1"); sessionStorage.setItem("as_browse_only", "1"); } catch (_) {}
    syncLocalConfigUI();
    renderPos();
    toast("Modo Comer aquí — avisale al mesero para pedir 😊");
  });

  const syncOfflineBanner = () => {
    const offEl = document.getElementById("offline-banner");
    if (offEl) offEl.hidden = navigator.onLine !== false;
  };
  syncOfflineBanner();
  window.addEventListener("online", () => {
    syncOfflineBanner();
    toast("Conexión recuperada ✓");
  });
  window.addEventListener("offline", syncOfflineBanner);

  if (IS_GUEST_MODE) {
    try { guestBrowseOnly = sessionStorage.getItem("as_browse_only") === "1"; } catch (_) {}
    if (FOLLOW_ID && FOLLOW_TOKEN) {
      if (!myGuestOrders.some((o) => o.id === FOLLOW_ID)) {
        myGuestOrders.unshift({ id: FOLLOW_ID, token: FOLLOW_TOKEN, numero: "" });
        saveMyOrders(myGuestOrders);
      }
      goView("micuenta", true);
    } else if (URL_MESA) {
      cartTipo = "mesa";
      document.getElementById("cart-cliente").value = `Mesa ${URL_MESA}`;
      document.querySelectorAll("#cart-tipo-tabs button").forEach((x) => x.classList.toggle("active", x.dataset.tipo === "mesa"));
      syncCartHoraVisibility();
    }
    loadGuestMenu();
    loadMyGuestOrders();
    const welcomeDone = (() => {
      try { return sessionStorage.getItem("as_welcome_done") === "1"; } catch (_) { return false; }
    })();
    if (!welcomeDone && !(FOLLOW_ID && FOLLOW_TOKEN) && !URL_MESA) {
      const wcModal = document.getElementById("modal-welcome-cliente");
      if (wcModal) wcModal.hidden = false;
    }
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") loadGuestMenu();
    });
  } else if (sbClient) {
    sbClient.auth.getSession().then(({ data }) => {
      if (data?.session?.user) {
        sbUser = data.session.user;
        loadFromCloud();
      } else {
        openAuth();
      }
    });
  }
})();
