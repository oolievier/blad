import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql, ensureDb } from '../_lib/db';
import { auth, json } from '../_lib/http';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const user = await auth(req, res);
  if (!user) return;
  if (req.method !== 'POST') return json(res, 405, { error: 'Methode niet toegestaan.' });
  const { documentId, page } = (req.body || {}) as { documentId?: string; page?: number };
  if (!documentId || !Number.isFinite(page) || Number(page) < 1) {
    return json(res, 400, { error: 'Ongeldige voortgang.' });
  }
  await ensureDb();
  await sql()`
    INSERT INTO reading_progress (user_id, document_id, last_page)
    VALUES (${user.id}, ${documentId}, ${Math.round(Number(page))})
    ON CONFLICT (user_id, document_id) DO UPDATE SET last_page = EXCLUDED.last_page, updated_at = now()
  `;
  await sql()`UPDATE documents SET last_page = ${Math.round(Number(page))} WHERE id = ${documentId} AND owner_id = ${user.id}`;
  return json(res, 200, { ok: true });
}
