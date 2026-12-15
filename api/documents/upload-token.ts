import type { VercelRequest, VercelResponse } from '@vercel/node';
import { auth, json } from '../_lib/http';

// Client-side upload naar Vercel Blob (direct upload, server only seit token af).
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const user = await auth(req, res);
  if (!user) return;
  return json(res, 200, {
    token: process.env.BLOB_READ_WRITE_TOKEN ? 'configured' : 'missing',
    userId: user.id,
  });
}
