import type { VercelResponse } from '@vercel/node';
import { del, get, put } from '@vercel/blob';

export async function deletePdf(pathname: string) {
  try {
    await del(pathname);
  } catch {
    // bestand kan al weg zijn; metadata wordt toch verwijderd
  }
}

export async function uploadImage(ownerId: string, folder: string, filename: string, bytes: Buffer, contentType: string) {
  const safe = filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'image';
  const pathname = `${ownerId}/${folder}/${Date.now()}-${safe}`;
  const blob = await put(pathname, bytes, { access: 'private', contentType });
  return { url: blob.url, pathname: blob.pathname };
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

export async function streamPdf(blobUrl: string, res: VercelResponse, rangeHeader?: string) {
  const result = await get(blobUrl, { access: 'private' });
  if (!result || result.statusCode !== 200 || !result.stream) {
    throw new Error('Blob niet beschikbaar');
  }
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
