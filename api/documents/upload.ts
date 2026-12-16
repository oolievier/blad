import type { VercelRequest, VercelResponse } from '@vercel/node';
import { put } from '@vercel/blob';
import { auth, json } from '../_lib/http.js';
import { readRawBody } from '../_lib/upload.js';
import { sql, ensureDb } from '../_lib/db.js';
import { randomShareId } from '../_lib/http.js';

export const config = { api: { bodyParser: false } };

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const user = await auth(req, res);
  if (!user) return;
  if (req.method !== 'POST') return json(res, 405, { error: 'Methode niet toegestaan.' });

  const filename = decodeURIComponent(String(req.query.filename || 'document.pdf')).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const category = String(req.query.category || '').slice(0, 40).trim();
  const author = String(req.query.author || '').slice(0, 60).trim();
  const requestedTitle = String(req.query.title || '').slice(0, 120).trim();
  const bytes = await readRawBody(req);
  if (!bytes.length) return json(res, 400, { error: 'Geen bestand ontvangen.' });
  if (bytes.length > 25 * 1024 * 1024) return json(res, 413, { error: 'Pdf is groter dan 25 MB.' });
  if (bytes.subarray(0, 5).toString() !== '%PDF-') return json(res, 400, { error: 'Dit is geen geldige pdf.' });

  const pathname = `${user.id}/${Date.now()}-${filename}`;
  const blob = await put(pathname, bytes, { access: 'private', contentType: 'application/pdf' });

  await ensureDb();
  const title = requestedTitle || filename.replace(/\.pdf$/i, '').replace(/[-_]+/g, ' ').trim() || 'Naamloze pdf';
  const rows = await sql()`
    INSERT INTO documents (owner_id, title, description, category, author, blob_url, blob_pathname, size_bytes, share_id)
    VALUES (${user.id}, ${title}, '', ${category}, ${author}, ${blob.url}, ${blob.pathname}, ${bytes.length}, ${randomShareId()})
    RETURNING *
  `;
  return json(res, 201, { document: rows[0] });
}
