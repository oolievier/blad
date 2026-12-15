import type { VercelResponse } from '@vercel/node';
import { del, get } from '@vercel/blob';
import { Readable } from 'node:stream';

export async function deletePdf(pathname: string) {
  try {
    await del(pathname);
  } catch {
    // bestand kan al weg zijn; metadata wordt toch verwijderd
  }
}

export async function streamPdf(blobUrl: string, res: VercelResponse) {
  const result = await get(blobUrl, { access: 'private' });
  if (!result || result.statusCode !== 200 || !result.stream) {
    throw new Error('Blob niet beschikbaar');
  }
  Readable.fromWeb(result.stream as never).pipe(res);
}
