import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql, ensureDb } from './_lib/db.js';
import { addDays, auth, canReadDocument, getParam, getUser, json, todayDate } from './_lib/http.js';
import { deletePdf, uploadImage } from './_lib/blob.js';
import { readRawBody } from './_lib/upload.js';

type Doc = {
  id: string; owner_id: string; title: string; description: string; blob_url: string;
  blob_pathname: string; visibility: 'private' | 'public'; share_id: string; category: string; author: string;
  cover_blob_url: string | null; cover_blob_pathname: string | null; cover_type: string; page_count: number | null;
  size_bytes: number; last_page: number; created_at: string; updated_at: string;
};

function isOwner(doc: { owner_id: string }, userId: string) { return doc.owner_id === userId; }

export const config = { api: { bodyParser: true } };

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const action = getParam(req, 'action') || 'list';
  await ensureDb();

  if (action === 'shelves') {
    const user = await auth(req, res); if (!user) return;
    if (req.method === 'GET') {
      const shelves = await sql()`SELECT id, name, created_at FROM shelves WHERE user_id = ${user.id} ORDER BY created_at ASC`;
      const items = await sql()`SELECT shelf_id, document_id FROM shelf_documents WHERE shelf_id IN (SELECT id FROM shelves WHERE user_id = ${user.id})`;
      return json(res, 200, { shelves, items });
    }
    if (req.method === 'POST') {
      const { name } = (req.body || {}) as { name?: string };
      if (!name?.trim()) return json(res, 400, { error: 'Geef je plank een naam.' });
      const rows = await sql()`INSERT INTO shelves (user_id, name) VALUES (${user.id}, ${name.trim().slice(0, 40)}) RETURNING id, name, created_at`;
      return json(res, 201, { shelf: rows[0] });
    }
    if (req.method === 'PATCH') {
      const { id, name } = (req.body || {}) as { id?: string; name?: string };
      if (!id || !name?.trim()) return json(res, 400, { error: 'Ongeldige plank.' });
      const rows = await sql()`UPDATE shelves SET name = ${name.trim().slice(0, 40)} WHERE id = ${id} AND user_id = ${user.id} RETURNING id, name, created_at`;
      if (!rows.length) return json(res, 404, { error: 'Plank niet gevonden.' });
      return json(res, 200, { shelf: rows[0] });
    }
    if (req.method === 'DELETE') {
      const id = getParam(req, 'id');
      await sql()`DELETE FROM shelves WHERE id = ${id} AND user_id = ${user.id}`;
      return json(res, 200, { ok: true });
    }
  }

  if (action === 'shelf-item') {
    const user = await auth(req, res); if (!user) return;
    const { shelfId, documentId, add } = (req.body || {}) as { shelfId?: string; documentId?: string; add?: boolean };
    if (!shelfId || !documentId) return json(res, 400, { error: 'Ontbrekende gegevens.' });
    const shelf = (await sql()`SELECT id FROM shelves WHERE id = ${shelfId} AND user_id = ${user.id}`)[0];
    if (!shelf) return json(res, 404, { error: 'Plank niet gevonden.' });
    if (add) await sql()`INSERT INTO shelf_documents (shelf_id, document_id) VALUES (${shelfId}, ${documentId}) ON CONFLICT DO NOTHING`;
    else await sql()`DELETE FROM shelf_documents WHERE shelf_id = ${shelfId} AND document_id = ${documentId}`;
    return json(res, 200, { ok: true });
  }

  if (action === 'list') {
    const user = await auth(req, res); if (!user) return;
    if (req.method !== 'GET') return json(res, 405, { error: 'Methode niet toegestaan.' });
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
    const shelfItems = await sql()`SELECT shelf_id, document_id FROM shelf_documents sd JOIN shelves s ON s.id = sd.shelf_id WHERE s.user_id = ${user.id}`;
    const stats = (await sql()`SELECT current_streak, longest_streak, last_read_date FROM users WHERE id = ${user.id}`)[0] || { current_streak: 0, longest_streak: 0, last_read_date: null };
    return json(res, 200, { documents: rows, shelfItems, streak: stats });
  }

  if (action === 'progress') {
    const user = await auth(req, res); if (!user) return;
    if (req.method !== 'POST') return json(res, 405, { error: 'Methode niet toegestaan.' });
    const { documentId, page, pageCount } = (req.body || {}) as { documentId?: string; page?: number; pageCount?: number };
    if (!documentId || !Number.isFinite(page) || Number(page) < 1) return json(res, 400, { error: 'Ongeldige voortgang.' });
    const target = String(documentId);
    const p = Math.round(Number(page));
    const docRow = (await sql()`SELECT id, owner_id FROM documents WHERE id = ${target}`)[0] as { id: string; owner_id: string } | undefined;
    if (!docRow) return json(res, 404, { error: 'Document niet gevonden.' });
    const { allowed } = await canReadDocument(target, user.id);
    if (!allowed) return json(res, 403, { error: 'Geen toegang.' });
    await sql()`
      INSERT INTO reading_progress (user_id, document_id, last_page)
      VALUES (${user.id}, ${target}, ${p})
      ON CONFLICT (user_id, document_id) DO UPDATE SET last_page = EXCLUDED.last_page, updated_at = now()
    `;
    if (docRow.owner_id === user.id) {
      if (Number.isFinite(pageCount) && Number(pageCount) > 0) {
        await sql()`UPDATE documents SET last_page = ${p}, page_count = ${Math.round(Number(pageCount))} WHERE id = ${target}`;
      } else {
        await sql()`UPDATE documents SET last_page = ${p} WHERE id = ${target}`;
      }
    }
    const u = (await sql()`SELECT last_read_date, current_streak, longest_streak FROM users WHERE id = ${user.id}`)[0] as { last_read_date: string | null; current_streak: number; longest_streak: number } | undefined;
    const today = todayDate();
    if (u) {
      const last = u.last_read_date ? String(u.last_read_date).slice(0, 10) : null;
      let current = Number(u.current_streak || 0);
      if (last === today) { /* no-op */ }
      else if (last && last === addDays(today, -1)) current = current + 1;
      else current = 1;
      const longest = Math.max(Number(u.longest_streak || 0), current);
      await sql()`UPDATE users SET last_read_date = ${today}, current_streak = ${current}, longest_streak = ${longest} WHERE id = ${user.id}`;
      return json(res, 200, { ok: true, streak: { current_streak: current, longest_streak: longest, last_read_date: today } });
    }
    return json(res, 200, { ok: true });
  }

  if (action === 'share') {
    const user = await auth(req, res); if (!user) return;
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

  // document-specific
  const id = getParam(req, 'id');
  if (!id) return json(res, 400, { error: 'Document ontbreekt.' });
  const { doc, allowed } = await canReadDocument(id, (await getUser(req))?.id || null);
  const typed = doc as Doc | null;
  if (!typed) return json(res, 404, { error: 'Document niet gevonden.' });
  if (!allowed) return json(res, 403, { error: 'Geen toegang tot dit document.' });

  if (action === 'get') {
    if (req.method !== 'GET') return json(res, 405, { error: 'Methode niet toegestaan.' });
    return json(res, 200, { document: typed });
  }

  if (action === 'save') {
    const u = await auth(req, res); if (!u) return;
    if (!isOwner(typed, u.id)) return json(res, 403, { error: 'Alleen de eigenaar kan dit wijzigen.' });
    if (req.method !== 'PATCH') return json(res, 405, { error: 'Methode niet toegestaan.' });
    const { title, description, visibility, category, author, pageCount } = (req.body || {}) as Record<string, unknown>;
    if (visibility && visibility !== 'private' && visibility !== 'public') return json(res, 400, { error: 'Ongeldige zichtbaarheid.' });
    const updated = await sql()`
      UPDATE documents
      SET title = ${title === undefined ? typed.title : String(title).slice(0, 120)},
          description = ${description === undefined ? typed.description : String(description).slice(0, 300)},
          category = ${category === undefined ? typed.category : String(category).slice(0, 40)},
          author = ${author === undefined ? typed.author : String(author).slice(0, 60)},
          visibility = ${visibility === undefined ? typed.visibility : String(visibility)},
          page_count = ${pageCount !== undefined && Number.isFinite(Number(pageCount)) ? Math.round(Number(pageCount)) : typed.page_count},
          updated_at = now()
      WHERE id = ${id}
      RETURNING *
    `;
    return json(res, 200, { document: updated[0] });
  }

  if (action === 'delete') {
    const u = await auth(req, res); if (!u) return;
    if (!isOwner(typed, u.id)) return json(res, 403, { error: 'Alleen de eigenaar kan dit verwijderen.' });
    if (req.method !== 'DELETE') return json(res, 405, { error: 'Methode niet toegestaan.' });
    await deletePdf(typed.blob_pathname);
    if (typed.cover_blob_pathname) await deletePdf(typed.cover_blob_pathname);
    await sql()`DELETE FROM documents WHERE id = ${id}`;
    return json(res, 200, { ok: true });
  }

  if (action === 'cover') {
    const u = await auth(req, res); if (!u) return;
    if (!isOwner(typed, u.id)) return json(res, 403, { error: 'Alleen de eigenaar kan de cover aanpassen.' });
    if (req.method === 'DELETE') {
      if (typed.cover_blob_pathname) await deletePdf(typed.cover_blob_pathname);
      await sql()`UPDATE documents SET cover_blob_url = NULL, cover_blob_pathname = NULL, cover_type = 'none', updated_at = now() WHERE id = ${id}`;
      return json(res, 200, { ok: true });
    }
    if (req.method === 'POST') {
      const { dataUrl, type } = (req.body || {}) as { dataUrl?: string; type?: string };
      if (!dataUrl || !dataUrl.startsWith('data:image/')) return json(res, 400, { error: 'Geen geldige afbeelding.' });
      const match = dataUrl.match(/^data:(image\/jpeg|image\/png|image\/webp);base64,(.+)$/);
      if (!match) return json(res, 400, { error: 'Gebruik een JPG, PNG of WebP afbeelding.' });
      const bytes = Buffer.from(match[2], 'base64');
      if (bytes.length > 5 * 1024 * 1024) return json(res, 413, { error: 'Afbeelding is groter dan 5 MB.' });
      if (typed.cover_blob_pathname) await deletePdf(typed.cover_blob_pathname);
      const ext = match[1] === 'image/png' ? 'png' : match[1] === 'image/webp' ? 'webp' : 'jpg';
      const blob = await uploadImage(u.id, 'covers', `cover.${ext}`, bytes, match[1]);
      const coverType = type === 'auto' ? 'auto' : 'custom';
      const updated = await sql()`UPDATE documents SET cover_blob_url = ${blob.url}, cover_blob_pathname = ${blob.pathname}, cover_type = ${coverType}, updated_at = now() WHERE id = ${id} RETURNING cover_blob_url, cover_type`;
      return json(res, 200, { cover: updated[0] });
    }
  }

  if (action === 'bookmarks') {
    const u = await auth(req, res); if (!u) return;
    if (req.method === 'GET') {
      const rows = await sql()`SELECT id, page_number, note, created_at FROM bookmarks WHERE document_id = ${id} AND user_id = ${u.id} ORDER BY page_number ASC, created_at ASC`;
      return json(res, 200, { bookmarks: rows });
    }
    if (req.method === 'POST') {
      const { pageNumber, note } = (req.body || {}) as { pageNumber?: number; note?: string };
      const page = Math.round(Number(pageNumber));
      if (!Number.isFinite(page) || page < 1) return json(res, 400, { error: 'Ongeldige pagina.' });
      const rows = await sql()`
        INSERT INTO bookmarks (document_id, user_id, page_number, note) VALUES (${id}, ${u.id}, ${page}, ${String(note || '').slice(0, 200)})
        ON CONFLICT (document_id, user_id, page_number) DO UPDATE SET note = EXCLUDED.note
        RETURNING id, page_number, note, created_at
      `;
      return json(res, 201, { bookmark: rows[0] });
    }
    if (req.method === 'DELETE') {
      const bookmarkId = getParam(req, 'bookmarkId');
      await sql()`DELETE FROM bookmarks WHERE id = ${bookmarkId} AND user_id = ${u.id} AND document_id = ${id}`;
      return json(res, 200, { ok: true });
    }
  }

  if (action === 'highlights') {
    const u = await auth(req, res); if (!u) return;
    if (req.method === 'GET') {
      const rows = await sql()`SELECT id, page_number, selected_text, rects_json, color, created_at FROM highlights WHERE document_id = ${id} AND user_id = ${u.id} ORDER BY page_number ASC, created_at ASC`;
      return json(res, 200, { highlights: rows });
    }
    if (req.method === 'POST') {
      const { pageNumber, selectedText, rects, color } = (req.body || {}) as { pageNumber?: number; selectedText?: string; rects?: unknown; color?: string };
      const page = Math.round(Number(pageNumber));
      if (!Number.isFinite(page) || page < 1) return json(res, 400, { error: 'Ongeldige markering.' });
      const rows = await sql()`
        INSERT INTO highlights (document_id, user_id, page_number, selected_text, rects_json, color)
        VALUES (${id}, ${u.id}, ${page}, ${String(selectedText || '').slice(0, 1000)}, ${JSON.stringify(Array.isArray(rects) ? rects.slice(0, 30) : [])}, ${String(color || '#cfe3d5').slice(0, 20)})
        RETURNING id, page_number, selected_text, rects_json, color, created_at
      `;
      return json(res, 201, { highlight: rows[0] });
    }
    if (req.method === 'DELETE') {
      const highlightId = getParam(req, 'highlightId');
      await sql()`DELETE FROM highlights WHERE id = ${highlightId} AND user_id = ${u.id} AND document_id = ${id}`;
      return json(res, 200, { ok: true });
    }
  }

  return json(res, 405, { error: 'Methode niet toegestaan.' });
}
