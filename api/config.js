// Public settings the page needs at runtime, read from Vercel environment variables.
// CARTO_API_KEY is a browser map-tile key: it ends up in tile URLs anyway, so
// restrict it to your site's domains in the CARTO dashboard.
module.exports = function handler(req, res) {
  res.setHeader("Cache-Control", "public, max-age=300");
  res.status(200).json({ cartoKey: process.env.CARTO_API_KEY || null });
};
