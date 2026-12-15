import type { VercelRequest, VercelResponse } from '@vercel/node';
import bcrypt from 'bcryptjs';
import { sql, ensureDb } from '../_lib/db';
import { json, setSession } from '../_lib/http';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Methode niet toegestaan.' });
  const { email, password } = (req.body || {}) as Record<string, string>;
  await ensureDb();
  const rows = await sql()`
    SELECT id, name, email, password_hash FROM users WHERE email = ${email?.trim().toLowerCase()}
  `;
  const user = rows[0] as { id: string; name: string; email: string; password_hash: string } | undefined;
  if (!user || !(await bcrypt.compare(password || '', user.password_hash))) {
    return json(res, 401, { error: 'Onjuiste e-mail of wachtwoord.' });
  }
  setSession(res, user.id);
  return json(res, 200, { user: { id: user.id, name: user.name, email: user.email } });
}
