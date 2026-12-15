import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql, ensureDb } from '../_lib/db';
import { getUser, json } from '../_lib/http';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  await ensureDb();
  const shareId = String(req.query.id);
  const rows = await sql()`SELECT id, title, description, visibility, created_at FROM documents WHERE share_id = ${shareId}`;
  const doc = rows[0];
  if (!doc || doc.visibility !== 'public') return json(res, 404, { error: 'Deze deel-link is niet beschikbaar.' });
  const user = await getUser(req);
  return json(res, 200, { document: doc, canDownload: true, viewer: user?.name || null });
}
