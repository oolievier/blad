import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql, ensureDb } from '../_lib/db';
import { auth, json } from '../_lib/http';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const user = await auth(req, res);
  if (!user) return;
  await ensureDb();
  const { documentId, email, revoke } = (req.body || {}) as { documentId?: string; email?: string; revoke?: boolean };
  if (!documentId) return json(res, 400, { error: 'Document ontbreekt.' });
  const doc = (await sql()`SELECT id, owner_id FROM documents WHERE id = ${documentId}`)[0] as { id: string; owner_id: string } | undefined;
  if (!doc || doc.owner_id !== user.id) return json(res, 403, { error: 'Alleen de eigenaar kan dit delen.' });

  if (revoke) {
    const target = (await sql()`SELECT id FROM users WHERE email = ${email?.trim().toLowerCase()}`)[0] as { id: string } | undefined;
    if (target) await sql()`DELETE FROM document_access WHERE document_id = ${documentId} AND user_id = ${target.id}`;
    return json(res, 200, { ok: true });
  }

  if (!email?.trim()) return json(res, 400, { error: 'Vul een e-mailadres in.' });
  const target = (await sql()`SELECT id, name, email FROM users WHERE email = ${email.trim().toLowerCase()}`)[0] as { id: string; name: string; email: string } | undefined;
  if (!target) return json(res, 404, { error: 'Geen gebruiker gevonden met dat e-mailadres.' });
  await sql()`INSERT INTO document_access (document_id, user_id) VALUES (${documentId}, ${target.id}) ON CONFLICT DO NOTHING`;
  return json(res, 200, { user: target });
}
