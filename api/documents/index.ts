import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql, ensureDb } from '../_lib/db';
import { auth, json } from '../_lib/http';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const user = await auth(req, res);
  if (!user) return;
  await ensureDb();

  if (req.method === 'GET') {
    const rows = await sql()`
      SELECT d.*,
        (SELECT last_page FROM reading_progress rp WHERE rp.document_id = d.id AND rp.user_id = ${user.id}) AS progress_page,
        EXISTS(SELECT 1 FROM document_access da WHERE da.document_id = d.id AND da.user_id = ${user.id}) AS shared_with_me
      FROM documents d
      WHERE d.owner_id = ${user.id}
         OR d.visibility = 'public'
         OR EXISTS(SELECT 1 FROM document_access da WHERE da.document_id = d.id AND da.user_id = ${user.id})
      ORDER BY d.updated_at DESC
    `;
    return json(res, 200, { documents: rows });
  }

  return json(res, 405, { error: 'Methode niet toegestaan.' });
}
