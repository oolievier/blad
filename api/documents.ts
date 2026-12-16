import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql, ensureDb } from './_lib/db.js';
import { auth, json } from './_lib/http.js';
import { deletePdf } from './_lib/blob.js';

type Doc = {
  id: string; owner_id: string; title: string; description: string; blob_url: string;
  blob_pathname: string; visibility: 'private' | 'public'; share_id: string; category: string; author: string;
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const action = String(req.query.action || 'list');
  const user = await auth(req, res);
  if (!user) return;
  await ensureDb();

  if (action === 'list' && req.method === 'GET') {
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

  const id = String(req.query.id || '');

  if (action === 'progress' && req.method === 'POST') {
    const { documentId, page } = (req.body || {}) as { documentId?: string; page?: number };
    if (!documentId || !Number.isFinite(page) || Number(page) < 1) return json(res, 400, { error: 'Ongeldige voortgang.' });
    const target = String(documentId);
    const p = Math.round(Number(page));
    const doc = (await sql()`SELECT id FROM documents WHERE id = ${target}`)[0];
    if (!doc) return json(res, 404, { error: 'Document niet gevonden.' });
    await sql()`
      INSERT INTO reading_progress (user_id, document_id, last_page)
      VALUES (${user.id}, ${target}, ${p})
      ON CONFLICT (user_id, document_id) DO UPDATE SET last_page = EXCLUDED.last_page, updated_at = now()
    `;
    await sql()`UPDATE documents SET last_page = ${p} WHERE id = ${target} AND owner_id = ${user.id}`;
    return json(res, 200, { ok: true });
  }

  if (action === 'share' && req.method === 'POST') {
    const { documentId, email, revoke } = (req.body || {}) as { documentId?: string; email?: string; revoke?: boolean };
    if (!documentId) return json(res, 400, { error: 'Document ontbreekt.' });
    const doc = (await sql()`SELECT id, owner_id FROM documents WHERE id = ${documentId}`)[0] as { id: string; owner_id: string } | undefined;
    if (!doc || doc.owner_id !== user.id) return json(res, 403, { error: 'Alleen de eigenaar kan dit delen.' });
    const normalEmail = email?.trim().toLowerCase();
    const target = normalEmail ? (await sql()`SELECT id, name, email FROM users WHERE email = ${normalEmail}`)[0] as { id: string; name: string; email: string } | undefined : undefined;
    if (revoke) {
      if (target) await sql()`DELETE FROM document_access WHERE document_id = ${documentId} AND user_id = ${target.id}`;
      return json(res, 200, { ok: true });
    }
    if (!normalEmail) return json(res, 400, { error: 'Vul een e-mailadres in.' });
    if (!target) return json(res, 404, { error: 'Geen gebruiker gevonden met dat e-mailadres.' });
    await sql()`INSERT INTO document_access (document_id, user_id) VALUES (${documentId}, ${target.id}) ON CONFLICT DO NOTHING`;
    return json(res, 200, { user: target });
  }

  if (!id) return json(res, 400, { error: 'Document ontbreekt.' });
  const rows = await sql()`SELECT * FROM documents WHERE id = ${id}`;
  const doc = rows[0] as Doc | undefined;
  if (!doc) return json(res, 404, { error: 'Document niet gevonden.' });

  const access = await sql()`SELECT 1 FROM document_access WHERE document_id = ${id} AND user_id = ${user.id}`;
  const readable = doc.owner_id === user.id || doc.visibility === 'public' || access.length > 0;
  if (!readable) return json(res, 403, { error: 'Geen toegang tot dit document.' });

  if (action === 'get' && req.method === 'GET') return json(res, 200, { document: doc });

  if (action === 'save' && req.method === 'PATCH') {
    if (doc.owner_id !== user.id) return json(res, 403, { error: 'Alleen de eigenaar kan dit wijzigen.' });
    const { title, description, visibility, category, author } = (req.body || {}) as Record<string, unknown>;
    if (visibility && visibility !== 'private' && visibility !== 'public') return json(res, 400, { error: 'Ongeldige zichtbaarheid.' });
    const updated = await sql()`
      UPDATE documents
      SET title = ${title === undefined ? doc.title : String(title).slice(0, 120)},
          description = ${description === undefined ? doc.description : String(description).slice(0, 300)},
          category = ${category === undefined ? doc.category : String(category).slice(0, 40)},
          author = ${author === undefined ? doc.author : String(author).slice(0, 60)},
          visibility = ${visibility === undefined ? doc.visibility : String(visibility)},
          updated_at = now()
      WHERE id = ${id}
      RETURNING *
    `;
    return json(res, 200, { document: updated[0] });
  }

  if (action === 'delete' && req.method === 'DELETE') {
    if (doc.owner_id !== user.id) return json(res, 403, { error: 'Alleen de eigenaar kan dit verwijderen.' });
    await deletePdf(doc.blob_pathname);
    await sql()`DELETE FROM documents WHERE id = ${id}`;
    return json(res, 200, { ok: true });
  }

  return json(res, 405, { error: 'Methode niet toegestaan.' });
}
