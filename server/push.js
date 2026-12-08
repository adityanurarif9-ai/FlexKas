import { timingSafeEqual } from "node:crypto";

export function authorizedCron(header, secret = process.env.CRON_SECRET) {
  if (!secret || secret.length < 32 || typeof header !== "string") return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(header);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function allowedEndpoint(endpoint) {
  try {
    const url = new URL(endpoint);
    const host = url.hostname;
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      (host === "fcm.googleapis.com" ||
        host === "updates.push.services.mozilla.com" ||
        host === "web.push.apple.com" ||
        host.endsWith(".push.apple.com") ||
        /^[a-z0-9-]+\.notify\.windows\.com$/i.test(host))
    );
  } catch {
    return false;
  }
}
