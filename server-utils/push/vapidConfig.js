/**
 * VAPID identity for Web Push. Read from the environment on every call (cheap)
 * so a key rotation needs only a redeploy. Null when push is not configured:
 * every caller treats that as "push off", never as an error to surface.
 *
 *   VAPID_PUBLIC_KEY   base64url, handed to browsers (not secret)
 *   VAPID_PRIVATE_KEY  base64url, server only — never logged, never returned
 *   VAPID_SUBJECT      https:// or mailto: contact for the push services
 */
export const DEFAULT_VAPID_SUBJECT = "https://footy-predictor-pro.vercel.app";

export function getVapidConfig(env = process.env) {
  const publicKey = String(env.VAPID_PUBLIC_KEY || "").trim();
  const privateKey = String(env.VAPID_PRIVATE_KEY || "").trim();
  if (!publicKey || !privateKey) return null;
  const subject = String(env.VAPID_SUBJECT || "").trim() || DEFAULT_VAPID_SUBJECT;
  return { publicKey, privateKey, subject };
}
