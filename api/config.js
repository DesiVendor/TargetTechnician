// Public settings the page needs at runtime, read from Vercel environment variables.
// CARTO_API_KEY is a browser map-tile key: it ends up in tile URLs anyway, so
// restrict it to your site's domains in the CARTO dashboard.

// Accepts the bare key, or a pasted CARTO tile URL ending in ?key=..., and
// ignores the YOUR_KEY placeholder from CARTO's docs.
function cartoKey(raw) {
  let v = String(raw || "").trim();
  if (!v) return null;
  const m = v.match(/[?&]key=([^&\s]+)/);
  if (m) v = decodeURIComponent(m[1]);
  if (/^your[_-]?key$/i.test(v) || /[\s/:{}]/.test(v)) return null;
  return v;
}

module.exports = function handler(req, res) {
  res.setHeader("Cache-Control", "public, max-age=300");
  res.status(200).json({ cartoKey: cartoKey(process.env.CARTO_API_KEY) });
};
module.exports.cartoKey = cartoKey;
