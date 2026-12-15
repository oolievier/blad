import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql, ensureDb } from '../../_lib/db';
import { json } from '../../_lib/http';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  await ensureDb();
  const shareId = String(req.query.id);
  const rows = await sql()`SELECT * FROM documents WHERE share_id = ${shareId} AND visibility = 'public'`;
  const doc = rows[0] as { title: string; blob_url: string } | undefined;
  if (!doc) return json(res, 404, { error: 'Bestand niet beschikbaar.' });
  try {
    const upstream = await fetch(doc.blob_url);
    if (!upstream.ok || !upstream.body) return json(res, 502, { error: 'Kon pdf niet laden.' });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(doc.title.replace(/\.pdf$/i, '') + '.pdf')}`);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    // @ts-expect-error Node stream
    upstream.body.pipe(res);
  } catch {
    return json(res, 502, { error: 'Kon pdf niet laden.' });
  }
}
