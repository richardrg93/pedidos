// Vercel Serverless Function — Generador seguro de imágenes para Arte-Sano Pedidos
// Verifica la sesión de Supabase del usuario logueado antes de llamar a Gemini
// con la variable de entorno GEMINI_API_KEY (nunca expuesta en el frontend).

const SUPABASE_URL = process.env.SUPABASE_URL || "https://pvuswnitydashmuwrwah.supabase.co";
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || "sb_publishable_tTngtQdW54MB55Q4mLvXHg_tzUnTxoA";
const GEMINI_IMAGE_MODEL = process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";

module.exports = async (req, res) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Método no permitido." });
  }

  const geminiKey = process.env.GEMINI_API_KEY;
  if (!geminiKey) {
    return res.status(503).json({
      error: "Falta configurar GEMINI_API_KEY en Vercel → Settings → Environment Variables.",
    });
  }

  // 1. Verificar sesión válida de Supabase
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return res.status(401).json({ error: "Iniciá sesión en el local para generar imágenes." });
  }

  try {
    const authRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: SUPABASE_KEY,
      },
    });
    if (!authRes.ok) {
      return res.status(401).json({ error: "Sesión vencida o inválida. Volvé a iniciar sesión." });
    }
  } catch (_) {
    return res.status(502).json({ error: "No se pudo validar tu sesión con Supabase." });
  }

  // 2. Validar payload
  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch (_) { body = null; }
  }
  const nombre = String(body?.nombre || "").trim();
  const descripcion = String(body?.descripcion || "").trim();
  const categoria = String(body?.categoria || "").trim();
  if (!nombre) {
    return res.status(400).json({ error: "Escribí el nombre del producto antes de generar la imagen." });
  }

  const prompt = [
    `Fotografía gastronómica profesional y apetitosa de "${nombre}"`,
    categoria ? `(categoría: ${categoria})` : "",
    descripcion ? `con: ${descripcion}.` : ".",
    "Estilo bodegón argentino casero y abundante, servida sobre mesa de madera rústica, iluminación natural cálida, fondo desenfocado, encuadre horizontal 4:3, sin texto, sin logos, sin marcas de agua, lista para carta digital de restaurante.",
  ].filter(Boolean).join(" ");

  // 3. Llamar a Gemini (con fallback si el modelo principal da 404/429/503)
  const models = [GEMINI_IMAGE_MODEL, "gemini-2.0-flash-exp-image-generation"].filter(
    (m, i, a) => m && a.indexOf(m) === i
  );
  let lastStatus = 502;
  let lastDetail = "No se pudo generar la imagen.";
  for (const model of models) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`;
      const gemRes = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseModalities: ["IMAGE", "TEXT"] },
        }),
      });
      const data = await gemRes.json().catch(() => ({}));
      if (gemRes.ok) {
        const parts = data?.candidates?.[0]?.content?.parts || [];
        const imgPart = parts.find((p) => p.inlineData?.data);
        if (imgPart) {
          return res.status(200).json({
            imageBase64: imgPart.inlineData.data,
            mimeType: imgPart.inlineData.mimeType || "image/png",
            model,
          });
        }
        lastStatus = 502;
        lastDetail = "Gemini respondió sin imagen.";
        continue;
      }
      lastStatus = gemRes.status;
      lastDetail = data?.error?.message || `HTTP ${gemRes.status}`;
      if (![404, 429, 500, 503].includes(gemRes.status)) break;
    } catch (err) {
      lastStatus = 502;
      lastDetail = `Error al consultar Gemini: ${err.message}`;
    }
  }

  console.error("Gemini image error:", lastStatus, lastDetail);
  const spanishMsg =
    lastStatus === 429
      ? "Se alcanzó el límite de cuota de generación de imágenes en Gemini. Probá más tarde."
      : lastStatus === 503
        ? "El servicio de IA está momentáneamente saturado. Probá en unos segundos."
        : lastStatus === 401 || lastStatus === 403
          ? "La clave GEMINI_API_KEY no es válida o no tiene permisos."
          : lastStatus === 404
            ? "El modelo de generación de imágenes no está disponible con esta clave."
            : "No se pudo generar la imagen en este momento. Intentá de nuevo.";
  return res.status(lastStatus).json({ error: spanishMsg });
};
