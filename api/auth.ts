import type { VercelRequest, VercelResponse } from '@vercel/node';
import bcrypt from 'bcryptjs';
import { sql, ensureDb } from './_lib/db.js';
import { auth, clearSession, getUser, json, setSession } from './_lib/http.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const action = String(req.query.action || 'me');
  await ensureDb();

  if (action === 'me' && req.method === 'GET') {
    return json(res, 200, { user: await getUser(req) });
  }

  if (action === 'logout' && req.method === 'POST') {
    clearSession(res);
    return json(res, 200, { ok: true });
  }

  if (action === 'register' && req.method === 'POST') {
    const { name, email, password } = (req.body || {}) as Record<string, string>;
    if (!name?.trim() || !email?.trim() || !password || password.length < 8) {
      return json(res, 400, { error: 'Vul naam, e-mail en een wachtwoord van minimaal 8 tekens in.' });
    }
    const normalEmail = email.trim().toLowerCase();
    if ((await sql()`SELECT id FROM users WHERE email = ${normalEmail}`).length) {
      return json(res, 409, { error: 'Dit e-mailadres is al geregistreerd.' });
    }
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

  if (action === 'login' && req.method === 'POST') {
    const { email, password } = (req.body || {}) as Record<string, string>;
    const rows = await sql()`SELECT id, name, email, password_hash FROM users WHERE email = ${email?.trim().toLowerCase()}`;
    const user = rows[0] as { id: string; name: string; email: string; password_hash: string } | undefined;
    if (!user || !(await bcrypt.compare(password || '', user.password_hash))) {
      return json(res, 401, { error: 'Onjuiste e-mail of wachtwoord.' });
    }
    setSession(res, user.id);
    return json(res, 200, { user: { id: user.id, name: user.name, email: user.email } });
  }

  if (action === 'profile') {
    const user = await auth(req, res);
    if (!user) return;
    if (req.method !== 'PATCH') return json(res, 405, { error: 'Methode niet toegestaan.' });
    const { name } = (req.body || {}) as { name?: string };
    if (!name?.trim()) return json(res, 400, { error: 'Vul een naam in.' });
    const rows = await sql()`UPDATE users SET name = ${name.trim()} WHERE id = ${user.id} RETURNING id, name, email`;
    return json(res, 200, { user: rows[0] });
  }

  return json(res, 405, { error: 'Methode niet toegestaan.' });
}
