import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql, ensureDb } from '../_lib/db';
import { auth, json } from '../_lib/http';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const user = await auth(req, res);
  if (!user) return;
  if (req.method !== 'PATCH') return json(res, 405, { error: 'Methode niet toegestaan.' });
  const { name } = (req.body || {}) as { name?: string };
  if (!name?.trim()) return json(res, 400, { error: 'Vul een naam in.' });
  await ensureDb();
  const rows = await sql()`UPDATE users SET name = ${name.trim()} WHERE id = ${user.id} RETURNING id, name, email`;
  return json(res, 200, { user: rows[0] });
}
