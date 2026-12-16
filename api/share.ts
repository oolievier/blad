import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql, ensureDb } from './_lib/db.js';
import { getUser, json } from './_lib/http.js';
import { streamPdf } from './_lib/blob.js';

export const config = { api: { bodyParser: false } };

export default async function handler(req: VercelRequest, res: VercelResponse) {
  await ensureDb();
  const id = String(req.query.id || '');
  const rows = await sql()`SELECT * FROM documents WHERE share_id = ${id} AND visibility = 'public'`;
  const doc = rows[0] as { id: string; title: string; description: string; visibility: string; created_at: string; blob_url: string; author: string; category: string; cover_blob_url: string | null } | undefined;
  if (!doc) return json(res, 404, { error: 'Deze deel-link is niet beschikbaar.' });

  if (String(req.query.action || 'info') === 'file') {
    try {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(doc.title.replace(/\.pdf$/i, '') + '.pdf')}`);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      await streamPdf(doc.blob_url, res, req.headers.range);
    } catch {
      if (!res.headersSent) return json(res, 502, { error: 'Kon pdf niet laden.' });
    }
    return;
  }

  const user = await getUser(req);
  return json(res, 200, {
    document: { id: doc.id, title: doc.title, description: doc.description, visibility: doc.visibility, created_at: doc.created_at, author: doc.author, category: doc.category },
    canDownload: true,
    viewer: user?.name || null,
  });
}
