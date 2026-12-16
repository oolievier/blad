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

export function getParam(req: VercelRequest, key: string): string {
  const value = req.query[key];
  if (Array.isArray(value)) return String(value[0] || '');
  return value === undefined ? '' : String(value);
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

export async function canReadDocument(documentId: string, userId: string | null) {
  const rows = await sql()`
    SELECT d.id, d.owner_id, d.visibility, d.share_id, d.title, d.description, d.category, d.author, d.blob_url, d.blob_pathname,
           d.cover_blob_url, d.cover_blob_pathname, d.cover_type, d.page_count, d.last_page, d.size_bytes, d.created_at, d.updated_at
    FROM documents d WHERE d.id = ${documentId} LIMIT 1
  `;
  const doc = rows[0] as Record<string, unknown> | undefined;
  if (!doc) return { doc: null as null, allowed: false };
  if (doc.visibility === 'public') return { doc, allowed: true };
  if (!userId) return { doc, allowed: false };
  if (doc.owner_id === userId) return { doc, allowed: true };
  const access = await sql()`SELECT 1 FROM document_access WHERE document_id = ${documentId} AND user_id = ${userId} LIMIT 1`;
  return { doc, allowed: access.length > 0 };
}

export function todayDate() {
  return new Date().toISOString().slice(0, 10);
}

export function addDays(date: string, days: number) {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
