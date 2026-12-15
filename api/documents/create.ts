import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql, ensureDb } from '../_lib/db';
import { auth, json, randomShareId } from '../_lib/http';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const user = await auth(req, res);
  if (!user) return;
  if (req.method !== 'POST') return json(res, 405, { error: 'Methode niet toegestaan.' });
  const { title, description, blobUrl, blobPathname, sizeBytes } = (req.body || {}) as Record<string, unknown>;
  if (!title || !blobUrl || !blobPathname) return json(res, 400, { error: 'Ontbrekende documentgegevens.' });
  await ensureDb();
  const rows = await sql()`
    INSERT INTO documents (owner_id, title, description, blob_url, blob_pathname, size_bytes, share_id)
    VALUES (${user.id}, ${String(title)}, ${String(description || '')}, ${String(blobUrl)}, ${String(blobPathname)}, ${Number(sizeBytes || 0)}, ${randomShareId()})
    RETURNING *
  `;
  return json(res, 201, { document: rows[0] });
}
