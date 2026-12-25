import type { Request, Response } from "express";
import { SignJWT, jwtVerify } from "jose";

export const ADMIN_COOKIE_NAME = "cwm_admin_session";

export interface AdminSession {
  id: string;
  email: string;
  name: string;
  role: "OWNER" | "STAFF";
}

function getAdminSecret(): Uint8Array {
  const secret =
    process.env.ADMIN_JWT_SECRET ||
    process.env.AUTH_JWT_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    "dev-fallback-admin-secret-change-me";
  return new TextEncoder().encode(secret);
}

export async function signAdminToken(payload: AdminSession): Promise<string> {
  return new SignJWT({
    id: payload.id,
    email: payload.email,
    name: payload.name,
    role: payload.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("24h")
    .sign(getAdminSecret());
}

export async function verifyAdminToken(
  token: string
): Promise<AdminSession | null> {
  try {
    const { payload } = await jwtVerify(token, getAdminSecret());
    if (!payload.id || !payload.email || !payload.role) return null;
    return {
      id: String(payload.id),
      email: String(payload.email),
      name: String(payload.name || "Admin"),
      role: payload.role === "OWNER" ? "OWNER" : "STAFF",
    };
  } catch {
    return null;
  }
}

export async function getAdminSession(
  req: Request
): Promise<AdminSession | null> {
  const token = req.cookies?.[ADMIN_COOKIE_NAME];
  if (!token) return null;
  return verifyAdminToken(token);
}

export async function requireAdminSession(
  req: Request,
  requiredRole?: "OWNER"
): Promise<AdminSession> {
  const session = await getAdminSession(req);
  if (!session) {
    throw new Error("UNAUTHORIZED");
  }
  if (requiredRole && session.role !== requiredRole) {
    throw new Error("FORBIDDEN");
  }
  return session;
}

export function setAdminSessionCookie(res: Response, token: string): void {
  res.cookie(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 24 * 60 * 60 * 1000,
  });
}

export function clearAdminSessionCookie(res: Response): void {
  res.clearCookie(ADMIN_COOKIE_NAME, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
}
