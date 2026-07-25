/**
 * Demo request guards — lightweight only.
 * Google API key stays server-side for Gemini; never required from browser.
 */

export function requestLogger(req, _res, next) {
  if (req.path.startsWith("/assets") || req.path.endsWith(".css") || req.path.endsWith(".js")) {
    return next();
  }
  console.log(`${req.method} ${req.path}`);
  next();
}
