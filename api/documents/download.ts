import type { VercelRequest, VercelResponse } from '@vercel/node';
import { get } from '@vercel/blob';
import { Readable } from 'node:stream';
import { sql, ensureDb } from '../_lib/db.js';
import { getUser, json } from '../_lib/http.js';

export const config = { api: { bodyParser: false } };

function contentTypeFor(pathname: string | null | undefined) {
  const p = (pathname || '').toLowerCase();
  if (p.endsWith('.png')) return 'image/png';
  if (p.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

function parseRange(range: string | undefined, size: number) {
  if (!range || !range.startsWith('bytes=')) return null;
  const [startRaw, endRaw] = range.replace('bytes=', '').split('-', 2);
  if (startRaw === '') {
    const suffix = Number(endRaw);
    if (!Number.isFinite(suffix) || suffix <= 0) return null;
    const start = Math.max(size - suffix, 0);
    return { start, end: size - 1 };
  }
  const start = Number(startRaw);
  const end = endRaw ? Number(endRaw) : size - 1;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start || start >= size) return null;
  return { start, end: Math.min(end, size - 1) };
}

async function sendBlob(blobUrl: string, res: VercelResponse, rangeHeader?: string) {
  const result = await get(blobUrl, { access: 'private' });
  if (!result || result.statusCode !== 200 || !result.stream) throw new Error('Blob niet beschikbaar');

  // Fast path: no range -> stream directly.
  if (!rangeHeader) {
    res.status(200);
    Readable.fromWeb(result.stream as unknown as import('stream/web').ReadableStream).pipe(res);
    return;
  }

  // Range path: buffer (Vercel Blob SDK has no range read). Kept for compatibility.
  const chunks: Buffer[] = [];
  for await (const chunk of result.stream as unknown as AsyncIterable<Uint8Array>) {
    chunks.push(Buffer.from(chunk));
  }
  const data = Buffer.concat(chunks);
  const total = data.length;
  const range = parseRange(rangeHeader, total);
  res.setHeader('Accept-Ranges', 'bytes');
  if (range) {
    const slice = data.subarray(range.start, range.end + 1);
    res.status(206);
    res.setHeader('Content-Range', `bytes ${range.start}-${range.end}/${total}`);
    res.setHeader('Content-Length', String(slice.length));
    res.end(slice);
    return;
  }
  res.setHeader('Content-Length', String(total));
  res.status(200);
  res.end(data);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  await ensureDb();
  const id = String(req.query.id || '');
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
      await sendBlob(doc.cover_blob_url, res); // no range for images
      return;
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(doc.title.replace(/\.pdf$/i, '') + '.pdf')}`);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('Accept-Ranges', 'bytes');
    await sendBlob(doc.blob_url, res, req.headers.range);
  } catch {
    if (!res.headersSent) return json(res, 502, { error: 'Kon het bestand niet laden.' });
  }
}
