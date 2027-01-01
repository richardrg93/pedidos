/**
 * Módulo de horarios y estado de apertura de sectores (Bodegón / Helados)
 * Arte-Sano — Pedidos y Comandas
 * Se carga antes de /app.js y se incluye en el caché offline de /sw.js.
 */
window.AS_HORARIOS = (() => {
  "use strict";

  const DEFAULT_DAY_HORARIO = {
    activo: true,
    t1_ini: "12:00",
    t1_fin: "14:00",
    t2_ini: "17:00",
    t2_fin: "02:00",
  };

  const DIAS_ORDER = [
    [1, "Lunes"],
    [2, "Martes"],
    [3, "Miércoles"],
    [4, "Jueves"],
    [5, "Viernes"],
    [6, "Sábado"],
    [0, "Domingo"],
  ];

  const makeDefaultHorarios = () => {
    const h = {};
    for (let i = 0; i < 7; i++) h[String(i)] = { ...DEFAULT_DAY_HORARIO };
    return h;
  };

  const getArNowParts = () => {
    try {
      const fmt = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Argentina/Buenos_Aires",
        weekday: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
      const parts = Object.fromEntries(fmt.formatToParts(new Date()).map((x) => [x.type, x.value]));
      const dowMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
      const h = String(Number(parts.hour) % 24).padStart(2, "0");
      const m = String(Number(parts.minute)).padStart(2, "0");
      return { dow: dowMap[parts.weekday] ?? new Date().getDay(), hhmm: `${h}:${m}` };
    } catch (_) {
      const d = new Date();
      return {
        dow: d.getDay(),
        hhmm: `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`,
      };
    }
  };

  const getDayHorario = (localCfg, dow) => ({
    ...DEFAULT_DAY_HORARIO,
    ...(localCfg?.horarios?.[String(dow)] || {}),
  });

  const isLocalOpenNow = ({ localCfg, isGuestMode, getOpenCaja }) => {
    if (isGuestMode && localCfg.caja_abierta === false) return false;
    if (!isGuestMode && typeof getOpenCaja === "function" && !getOpenCaja()) return false;
    if (localCfg.modo_horario === "abierto") return true;
    if (localCfg.modo_horario === "cerrado") return false;
    const { dow, hhmm } = getArNowParts();
    const prevDow = (dow + 6) % 7;
    const td = getDayHorario(localCfg, dow);
    if (td.activo) {
      if (td.t1_ini && td.t1_fin && ((td.t1_ini <= td.t1_fin && hhmm >= td.t1_ini && hhmm < td.t1_fin) || (td.t1_ini > td.t1_fin && hhmm >= td.t1_ini))) return true;
      if (td.t2_ini && td.t2_fin && ((td.t2_ini <= td.t2_fin && hhmm >= td.t2_ini && hhmm < td.t2_fin) || (td.t2_ini > td.t2_fin && hhmm >= td.t2_ini))) return true;
    }
    const pv = getDayHorario(localCfg, prevDow);
    if (pv.activo) {
      if (pv.t1_ini && pv.t1_fin && pv.t1_ini > pv.t1_fin && hhmm < pv.t1_fin) return true;
      if (pv.t2_ini && pv.t2_fin && pv.t2_ini > pv.t2_fin && hhmm < pv.t2_fin) return true;
    }
    return false;
  };

  const fmtTodayScheduleText = (localCfg) => {
    const { dow } = getArNowParts();
    const td = getDayHorario(localCfg, dow);
    if (!td.activo) return "Hoy cerrado";
    const segs = [];
    if (td.t1_ini && td.t1_fin) segs.push(`${td.t1_ini}–${td.t1_fin}`);
    if (td.t2_ini && td.t2_fin) segs.push(`${td.t2_ini}–${td.t2_fin}`);
    return segs.length ? `Hoy: ${segs.join(" y ")} hs` : "Hoy cerrado";
  };

  const renderHorariosEditor = ({ localCfg, force = false, esc }) => {
    const box = document.getElementById("cfg-horarios-list");
    if (!box) return;
    if (!force && (box.contains(document.activeElement) || box.dataset.dirty === "1")) return;
    box.innerHTML = DIAS_ORDER.map(([dow, label]) => {
      const d = getDayHorario(localCfg, dow);
      return `<div class="horario-day-row ${d.activo ? "" : "off"}" data-hdow="${dow}">
        <label class="horario-day-lbl"><input type="checkbox" data-hf="activo" ${d.activo ? "checked" : ""} /><span>${label}</span></label>
        <div class="horario-pair"><input type="time" class="input" data-hf="t1_ini" value="${esc(d.t1_ini || "")}" /><span>a</span><input type="time" class="input" data-hf="t1_fin" value="${esc(d.t1_fin || "")}" /></div>
        <div class="horario-pair"><input type="time" class="input" data-hf="t2_ini" value="${esc(d.t2_ini || "")}" /><span>a</span><input type="time" class="input" data-hf="t2_fin" value="${esc(d.t2_fin || "")}" /></div>
      </div>`;
    }).join("");
  };

  const fmtOpenStatusLabel = ({ bodOpen, helOpen, bebOpen = true, envOn = true, retOn = true }) => {
    const chan = envOn && retOn ? "Retiro y Envío" : envOn ? "Solo Envío" : retOn ? "Solo Retiro" : "Solo carta";
    if (bodOpen && helOpen && bebOpen) return `🟢 Abierto ahora · ${chan}`;
    if (!bodOpen && helOpen && bebOpen) return `🟢 Bebidas y Postres · ${chan}`;
    if (!bodOpen && helOpen && !bebOpen) return `🟢 Helados y Postres · ${chan}`;
    if (bodOpen && !helOpen) return `🟢 Bodegón abierto · ${chan}`;
    if (!bodOpen && !helOpen && bebOpen) return `🟢 Bebidas y Extras · ${chan}`;
    return "🔴 Cerrado ahora · Podés ver la carta";
  };

  return {
    DEFAULT_DAY_HORARIO,
    DIAS_ORDER,
    makeDefaultHorarios,
    getArNowParts,
    getDayHorario,
    isLocalOpenNow,
    fmtTodayScheduleText,
    renderHorariosEditor,
    fmtOpenStatusLabel,
  };
})();
