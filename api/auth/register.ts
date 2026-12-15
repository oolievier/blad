import type { VercelRequest, VercelResponse } from '@vercel/node';
import bcrypt from 'bcryptjs';
import { sql, ensureDb } from '../_lib/db';
import { json, setSession } from '../_lib/http';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Methode niet toegestaan.' });
  const { name, email, password } = (req.body || {}) as Record<string, string>;
  if (!name?.trim() || !email?.trim() || !password || password.length < 8) {
    return json(res, 400, { error: 'Vul naam, e-mail en een wachtwoord van minimaal 8 tekens in.' });
  }
  await ensureDb();
  const normalEmail = email.trim().toLowerCase();
  const existing = await sql()`SELECT id FROM users WHERE email = ${normalEmail}`;
  if (existing.length) return json(res, 409, { error: 'Dit e-mailadres is al geregistreerd.' });
  const hash = await bcrypt.hash(password, 12);
  const rows = await sql()`
    INSERT INTO users (name, email, password_hash)
    VALUES (${name.trim()}, ${normalEmail}, ${hash})
    RETURNING id, name, email
  `;
  const user = rows[0] as { id: string; name: string; email: string };
  setSession(res, user.id);
  return json(res, 201, { user });
}
