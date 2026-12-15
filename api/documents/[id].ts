import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql, ensureDb } from '../_lib/db';
import { auth, json } from '../_lib/http';
import { deletePdf } from '../_lib/blob';

type Doc = {
  id: string; owner_id: string; title: string; description: string; blob_url: string;
  blob_pathname: string; visibility: 'private' | 'public'; share_id: string;
};

async function getDoc(id: string) {
  const rows = await sql()`SELECT * FROM documents WHERE id = ${id}`;
  return rows[0] as Doc | undefined;
}

async function canRead(doc: Doc, userId: string | null) {
  if (doc.visibility === 'public') return true;
  if (!userId) return false;
  if (doc.owner_id === userId) return true;
  const access = await sql()`SELECT 1 FROM document_access WHERE document_id = ${doc.id} AND user_id = ${userId}`;
  return access.length > 0;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  await ensureDb();
  const id = String(req.query.id);
  const doc = await getDoc(id);
  if (!doc) return json(res, 404, { error: 'Document niet gevonden.' });

  const user = await auth(req, res);
  if (!user) return;
  if (!(await canRead(doc, user.id))) return json(res, 403, { error: 'Geen toegang tot dit document.' });

  if (req.method === 'GET') {
    return json(res, 200, { document: doc });
  }

  if (req.method === 'PATCH') {
    if (doc.owner_id !== user.id) return json(res, 403, { error: 'Alleen de eigenaar kan dit wijzigen.' });
    const { title, description, visibility } = (req.body || {}) as Record<string, unknown>;
    if (visibility && visibility !== 'private' && visibility !== 'public') {
      return json(res, 400, { error: 'Ongeldige zichtbaarheid.' });
    }
    const rows = await sql()`
      UPDATE documents
      SET title = ${title === undefined ? doc.title : String(title)},
          description = ${description === undefined ? doc.description : String(description)},
          visibility = ${visibility === undefined ? doc.visibility : String(visibility)},
          updated_at = now()
      WHERE id = ${id}
      RETURNING *
    `;
    return json(res, 200, { document: rows[0] });
  }

  if (req.method === 'DELETE') {
    if (doc.owner_id !== user.id) return json(res, 403, { error: 'Alleen de eigenaar kan dit verwijderen.' });
    await deletePdf(doc.blob_pathname);
    await sql()`DELETE FROM documents WHERE id = ${id}`;
    return json(res, 200, { ok: true });
  }

  return json(res, 405, { error: 'Methode niet toegestaan.' });
}
