import "server-only";

import { cache } from "react";
import { compare } from "bcryptjs";
import {
  getIronSession,
  type IronSession,
  type SessionOptions
} from "iron-session";
import { cookies } from "next/headers";
import {
  getAdminSessionSecret,
  parseAdminPasswordHash
} from "@/lib/server/env";
import { AuthenticationError } from "@/lib/server/errors";

export const ADMIN_SESSION_COOKIE_NAME = "kinggallery_admin_session";
export const ADMIN_SESSION_TTL_SECONDS = 8 * 60 * 60;

export type AdminSessionData = {
  authenticated?: true;
  expiresAt?: number;
};

export function getAdminSessionOptions(
  secret = getAdminSessionSecret()
): SessionOptions {
  return {
    cookieName: ADMIN_SESSION_COOKIE_NAME,
    password: secret,
    ttl: ADMIN_SESSION_TTL_SECONDS,
    cookieOptions: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/"
    }
  };
}

export const getAdminSession = cache(
  async (): Promise<IronSession<AdminSessionData>> => {
    return getIronSession<AdminSessionData>(
      await cookies(),
      getAdminSessionOptions()
    );
  }
);

export function isAdminPasswordConfigured(hash?: string): boolean {
  const raw = hash ?? process.env.ADMIN_PASSWORD_HASH ?? "";
  return parseAdminPasswordHash(raw) !== null;
}

/**
 * Compares a submitted staff password against the configured bcrypt hash.
 * Accepts both raw bcrypt hashes and `base64:`-encoded bcrypt hashes.
 * Fails closed when either input or hash is missing or malformed.
 */
export async function verifyAdminPassword(
  password: string,
  hash?: string
): Promise<boolean> {
  const resolvedHash = parseAdminPasswordHash(
    hash ?? process.env.ADMIN_PASSWORD_HASH ?? ""
  );

  if (!password || !resolvedHash) {
    return false;
  }

  try {
    return await compare(password, resolvedHash);
  } catch {
    return false;
  }
}

export function isAdminSessionValid(
  session: AdminSessionData,
  now = Date.now()
): boolean {
  return (
    session.authenticated === true &&
    typeof session.expiresAt === "number" &&
    session.expiresAt > now
  );
}

export async function establishAdminSession(
  session: IronSession<AdminSessionData>,
  now = Date.now()
): Promise<void> {
  session.authenticated = true;
  session.expiresAt = now + ADMIN_SESSION_TTL_SECONDS * 1000;
  await session.save();
}

export async function hasValidAdminSession(): Promise<boolean> {
  try {
    return isAdminSessionValid(await getAdminSession());
  } catch {
    return false;
  }
}

/**
 * Server-side authorization guard for privileged API route handlers.
 * Always verifies session independently of UI navigation or middleware.
 */
export async function requireAdminSession(): Promise<IronSession<AdminSessionData>> {
  try {
    const session = await getAdminSession();
    if (!isAdminSessionValid(session)) {
      throw new AuthenticationError("Staff authentication required.");
    }
    return session;
  } catch (error) {
    if (error instanceof AuthenticationError) {
      throw error;
    }
    throw new AuthenticationError("Staff authentication required.");
  }
}

export async function destroyAdminSession(): Promise<void> {
  const session = await getAdminSession();
  session.destroy();
}
