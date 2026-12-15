import type { VercelRequest, VercelResponse } from '@vercel/node';
import { json, clearSession } from '../_lib/http';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  clearSession(res);
  return json(res, 200, { ok: true });
}
