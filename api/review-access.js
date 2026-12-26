// Acceso para el equipo de revisión de Google Play. Los revisores no pueden
// comprar ni usar pruebas gratis, así que la app Android ofrece un campo
// "código de acceso" en la pantalla de membresía y lo valida acá.
//
// El código vive SOLO en la variable de entorno REVIEW_ACCESS_CODE (Vercel).
// Si no está configurada (o tiene menos de 10 caracteres), el acceso queda
// apagado: responde { ok: false } a todo, y la app quita el acceso a quien ya
// lo tuviera la próxima vez que se abra. Para desactivarlo: borrar la variable
// y volver a desplegar.
//
// Ruta: POST /api/review-access · Body: { code } · Responde: { ok: boolean }
const crypto = require("crypto");

const WINDOW_MS = 60 * 60 * 1000;
const MAX_FAILS = 10; // intentos fallidos por IP y hora (mejor esfuerzo, por instancia)
const fails = new Map();

function clientIp(req) {
  return String(req.headers["x-real-ip"] || String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown");
}

function sameSecret(a, b) {
  const h = function (v) { return crypto.createHash("sha256").update(String(v)).digest(); };
  return crypto.timingSafeEqual(h(a), h(b));
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.status(405).json({ error: "method_not_allowed" });
    return;
  }
  const now = Date.now();
  const ip = clientIp(req);
  if (fails.size > 5000) fails.clear();
  let entry = fails.get(ip);
  if (!entry || now >= entry.resetAt) entry = { count: 0, resetAt: now + WINDOW_MS };
  if (entry.count >= MAX_FAILS) {
    res.status(429).json({ error: "rate_limited" });
    return;
  }
  const expected = (process.env.REVIEW_ACCESS_CODE || "").trim();
  const code = req.body && typeof req.body.code === "string" ? req.body.code.trim().slice(0, 100) : "";
  const ok = expected.length >= 10 && code.length > 0 && sameSecret(code, expected);
  if (!ok) {
    entry.count += 1;
    fails.set(ip, entry);
  }
  res.status(200).json({ ok: ok });
};
