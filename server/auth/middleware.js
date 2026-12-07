import { readCookie } from "./session.js";

export function cookies(req, _res, next) {
  const out = {};
  const header = req.headers.cookie;
  if (typeof header === "string") {
    for (const part of header.split(";")) {
      const index = part.indexOf("=");
      if (index < 0) continue;
      const name = part.slice(0, index).trim();
      if (!name || name in out) continue;
      try {
        out[name] = decodeURIComponent(part.slice(index + 1).trim());
      } catch {
        out[name] = "";
      }
    }
  }
  req.cookies = out;
  next();
}

export function loadSession({ pool, sessionUser }) {
  return async function (req, res, next) {
    try {
      req.sessionToken = readCookie(req.headers.cookie);
      req.profile = req.sessionToken
        ? await sessionUser(pool, req.sessionToken)
        : null;
      next();
    } catch (error) {
      next(error);
    }
  };
}