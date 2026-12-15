import type { VercelRequest, VercelResponse } from '@vercel/node';
import { json, getUser } from '../_lib/http';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const user = await getUser(req);
  return json(res, 200, { user });
}
