import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql, ensureDb } from '../_lib/db.js';
import { getUser, json } from '../_lib/http.js';
import { streamPdf } from '../_lib/blob.js';

export const config = { api: { bodyParser: false } };

function contentTypeFor(pathname: string | null | undefined) {
  const p = (pathname || '').toLowerCase();
  if (p.endsWith('.png')) return 'image/png';
  if (p.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  await ensureDb();
  const id = String(req.query.id);
  const rows = await sql()`SELECT * FROM documents WHERE id = ${id}`;
  const doc = rows[0] as { id: string; owner_id: string; title: string; blob_url: string; cover_blob_url: string | null; cover_blob_pathname: string | null; visibility: string } | undefined;
  if (!doc) return json(res, 404, { error: 'Document niet gevonden.' });

  const user = await getUser(req);
  let allowed = doc.visibility === 'public' || (user && doc.owner_id === user.id);
  if (!allowed && user) {
    const access = await sql()`SELECT 1 FROM document_access WHERE document_id = ${doc.id} AND user_id = ${user.id}`;
    allowed = access.length > 0;
  }
  if (!allowed) return json(res, 403, { error: 'Geen toegang tot dit document.' });

  const kind = String(req.query.kind || 'file');
  try {
    if (kind === 'cover') {
      if (!doc.cover_blob_url) return json(res, 404, { error: 'Geen voorblad.' });
      res.setHeader('Content-Type', contentTypeFor(doc.cover_blob_pathname));
      res.setHeader('Cache-Control', 'private, max-age=86400');
      await streamPdf(doc.cover_blob_url, res, req.headers.range);
      return;
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(doc.title.replace(/\.pdf$/i, '') + '.pdf')}`);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('Accept-Ranges', 'bytes');
    await streamPdf(doc.blob_url, res, req.headers.range);
  } catch {
    if (!res.headersSent) return json(res, 502, { error: 'Kon het bestand niet laden.' });
  }
}
