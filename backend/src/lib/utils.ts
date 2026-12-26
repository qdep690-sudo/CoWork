import type { IncomingHttpHeaders } from "node:http";

export interface RequestLike {
  headers: IncomingHttpHeaders;
  protocol?: string;
}

/** Derive the public origin (`proto://host`) from proxy or host headers. */
export function getRequestOrigin(req: RequestLike): string | null {
  const rawHost = req.headers["x-forwarded-host"] || req.headers.host;
  const host = (Array.isArray(rawHost) ? rawHost[0] : rawHost)?.split(",")[0]?.trim();
  if (!host) return null;
  const rawProto = req.headers["x-forwarded-proto"];
  const proto =
    (Array.isArray(rawProto) ? rawProto[0] : rawProto)?.split(",")[0]?.trim() ||
    req.protocol ||
    "https";
  return `${proto}://${host}`;
}

export function formatInr(paise: number, showDecimals = false): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: showDecimals ? 2 : rupees % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export function generateCode(prefix: string): string {
  const now = new Date();
  const y = now.getFullYear().toString().slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${prefix}-${y}${m}${d}-${rand}`;
}
