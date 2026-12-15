import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql, ensureDb } from '../_lib/db.js';
import { getUser, json } from '../_lib/http.js';

export const config = { api: { bodyParser: false } };

export default async function handler(req: VercelRequest, res: VercelResponse) {
  await ensureDb();
  const id = String(req.query.id);
  const rows = await sql()`SELECT * FROM documents WHERE id = ${id}`;
  const doc = rows[0] as { id: string; owner_id: string; title: string; blob_url: string; visibility: string; allow_download: boolean } | undefined;
  if (!doc) return json(res, 404, { error: 'Document niet gevonden.' });

  const user = await getUser(req);
  let allowed = doc.visibility === 'public' || (user && doc.owner_id === user.id);
  if (!allowed && user) {
    const access = await sql()`SELECT 1 FROM document_access WHERE document_id = ${doc.id} AND user_id = ${user.id}`;
    allowed = access.length > 0;
  }
  if (!allowed) return json(res, 403, { error: 'Geen toegang tot dit document.' });

  try {
    const upstream = await fetch(doc.blob_url);
    if (!upstream.ok || !upstream.body) return json(res, 502, { error: 'Kon het bestand niet laden.' });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(doc.title.replace(/\.pdf$/i, '') + '.pdf')}`);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    // @ts-expect-error Node stream pipe is available in the Node runtime
    upstream.body.pipe(res);
  } catch {
    return json(res, 502, { error: 'Kon het bestand niet laden.' });
  }
}
