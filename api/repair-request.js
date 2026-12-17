// Vercel serverless function: emails a repair request to the shop.
//
// It only sends when both settings exist in the Vercel project:
//   RESEND_API_KEY   an API key from https://resend.com
//   REPAIR_TO_EMAIL  where requests go, e.g. technicianshop@gmail.com
//   REPAIR_FROM_EMAIL (optional) a sender on a domain verified in Resend
// Without them it answers 501, and the page falls back to opening the
// customer's own email app with the request filled in.

const SHOPS = {
  "ile-perrot": "Île-Perrot (115 Boul. Perrot)",
  dorion: "Dorion (478 Av. Saint-Charles)",
  valleyfield: "Valleyfield (955-A Boul. Monseigneur-Langlois)",
};

function clean(v, max) {
  return String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
}
function esc(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { return res.status(400).json({ error: "Invalid JSON" }); }
  }
  body = body || {};

  // Spam trap: people never see this field.
  if (body.company) return res.status(200).json({ ok: true });

  const isAppt = body.type === "appointment";
  const r = {
    type: isAppt ? "appointment" : "inquiry",
    apptDate: isAppt ? clean(body.apptDate, 10) : "",
    apptTime: isAppt ? clean(body.apptTime, 5) : "",
    apptLabel: isAppt ? clean(body.apptLabel, 80) : "",
    shop: SHOPS[body.shop] ? body.shop : null,
    device: clean(body.device, 20),
    brand: clean(body.brand, 60),
    model: clean(body.model, 80),
    issues: Array.isArray(body.issues) ? body.issues.map((i) => clean(i, 40)).slice(0, 8) : [],
    details: clean(body.details, 1000),
    name: clean(body.name, 80),
    phone: clean(body.phone, 30),
    email: clean(body.email, 120),
    lang: body.lang === "fr" ? "fr" : "en",
  };
  if (!r.shop || !r.brand || !r.model || !r.name || r.phone.replace(/\D/g, "").length < 10 || !r.issues.length) {
    return res.status(422).json({ error: "Missing required fields" });
  }
  if (isAppt && (!/^\d{4}-\d{2}-\d{2}$/.test(r.apptDate) || !/^\d{2}:\d{2}$/.test(r.apptTime))) {
    return res.status(422).json({ error: "Missing appointment day or time" });
  }
  if (r.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email)) {
    return res.status(422).json({ error: "Invalid email" });
  }

  const key = process.env.RESEND_API_KEY;
  const to = process.env.REPAIR_TO_EMAIL;
  if (!key || !to) return res.status(501).json({ error: "Email delivery not configured" });

  const when = isAppt ? r.apptLabel || `${r.apptDate} ${r.apptTime}` : "";
  const lines = [
    ["Request", isAppt ? "APPOINTMENT" : "Inquiry (call back)"],
    ...(isAppt ? [["Requested time", `${when} (please confirm with the customer)`]] : []),
    ["Shop", SHOPS[r.shop]],
    ["Device", `${r.device} · ${r.brand} ${r.model}`],
    ["Issue", r.issues.join(", ")],
    ["Details", r.details || "—"],
    ["Name", r.name],
    ["Phone", r.phone],
    ["Email", r.email || "—"],
    ["Language", r.lang === "fr" ? "Français" : "English"],
  ];
  const text = lines.map(([k, v]) => `${k}: ${v}`).join("\n");
  const html = `<table cellpadding="6" style="font-family:sans-serif;font-size:15px">${lines
    .map(([k, v]) => `<tr><td><b>${esc(k)}</b></td><td>${esc(v)}</td></tr>`)
    .join("")}</table>`;

  try {
    const resp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.REPAIR_FROM_EMAIL || "Target Technician website <onboarding@resend.dev>",
        to: to.split(",").map((s) => s.trim()),
        reply_to: r.email || undefined,
        subject: isAppt
          ? `Appointment request: ${when} · ${SHOPS[r.shop].split(" (")[0]} · ${r.brand} ${r.model} · ${r.name}`
          : `Repair inquiry: ${r.brand} ${r.model} · ${r.name}`,
        text,
        html,
      }),
    });
    if (!resp.ok) return res.status(502).json({ error: "Email service error" });
    return res.status(200).json({ ok: true });
  } catch {
    return res.status(502).json({ error: "Email service unreachable" });
  }
};
