import type { VercelRequest, VercelResponse } from '@vercel/node';
import jwt from 'jsonwebtoken';
import { parse } from 'cookie';
import { randomBytes } from 'crypto';
import { sql, ensureDb } from './db.js';

export type User = { id: string; name: string; email: string };

export function json(res: VercelResponse, status: number, body: unknown) {
  res.status(status).json(body);
}

export function secret() {
  return process.env.SESSION_SECRET || 'blad-local-dev-secret-change-me';
}

export function signToken(userId: string) {
  return jwt.sign({ sub: userId }, secret(), { expiresIn: '30d' });
}

export function setSession(res: VercelResponse, userId: string) {
  const secure = process.env.VERCEL ? ' Secure;' : '';
  res.setHeader(
    'Set-Cookie',
    `blad_session=${signToken(userId)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30};${secure}`
  );
}

export function clearSession(res: VercelResponse) {
  res.setHeader('Set-Cookie', 'blad_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
}

export async function getUser(req: VercelRequest): Promise<User | null> {
  try {
    await ensureDb();
    const cookies = parse(req.headers.cookie || '');
    const token = cookies.blad_session;
    if (!token) return null;
    const decoded = jwt.verify(token, secret()) as { sub: string };
    const rows = await sql()`SELECT id, name, email FROM users WHERE id = ${decoded.sub} LIMIT 1`;
    return (rows[0] as User) || null;
  } catch {
    return null;
  }
}

export async function auth(req: VercelRequest, res: VercelResponse): Promise<User | null> {
  const user = await getUser(req);
  if (!user) {
    json(res, 401, { error: 'Je moet inloggen om dit te doen.' });
    return null;
  }
  return user;
}

export function randomShareId() {
  return randomBytes(12).toString('base64url');
}
