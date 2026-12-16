import { useEffect, useMemo, useState } from 'react';
import { api, estimateMinutesLeft } from '../api';
import type { Document, Shelf, ShelfItem, Streak } from '../api';
import { useAuth } from '../auth';
import { navigate } from '../router';
import { Button, Empty, Field, Modal } from '../components/UI';
import { DocumentCard } from '../components/DocumentCard';
import { Check, Link, Search, Upload } from '../components/Icons';

type Filter = 'all' | 'mine' | 'public' | 'shared' | 'shelf';

export function Library() {
  const { user, loading } = useAuth();
  const [docs, setDocs] = useState<Document[]>([]);
  const [shelves, setShelves] = useState<Shelf[]>([]);
  const [shelfItems, setShelfItems] = useState<ShelfItem[]>([]);
  const [streak, setStreak] = useState<Streak | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [activeShelf, setActiveShelf] = useState<string>('');
  const [category, setCategory] = useState('all');
  const [fetching, setFetching] = useState(true);
  const [error, setError] = useState('');
  const [toDelete, setToDelete] = useState<Document | null>(null);
  const [toShare, setToShare] = useState<Document | null>(null);
  const [toEdit, setToEdit] = useState<Document | null>(null);
  const [editForm, setEditForm] = useState({ title: '', author: '', category: '', description: '' });
  const [editCoverDataUrl, setEditCoverDataUrl] = useState<string | null>(null);
  const [editCoverBusy, setEditCoverBusy] = useState(false);
  const [shareEmail, setShareEmail] = useState('');
  const [copied, setCopied] = useState(false);
  const [newShelfName, setNewShelfName] = useState('');

  const load = async () => {
    setFetching(true); setError('');
    try {
      const [data, shelfData] = await Promise.all([
        api<{ documents: Document[]; shelfItems?: ShelfItem[]; streak?: Streak }>('/api/documents?action=list'),
        api<{ shelves: Shelf[]; items: ShelfItem[] }>('/api/documents?action=shelves'),
      ]);
      setDocs(data.documents);
      setShelfItems(shelfData.items || data.shelfItems || []);
      setStreak(data.streak || null);
      setShelves(shelfData.shelves);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kon je boekenkast niet laden.');
    } finally { setFetching(false); }
  };

  useEffect(() => {
    if (!loading && !user) { navigate('/login'); return; }
    if (user) void load();
  }, [loading, user]);

  const categories = useMemo(() => ['all', ...Array.from(new Set(docs.map((d) => d.category).filter(Boolean))).sort((a,b)=>a.localeCompare(b,'nl'))], [docs]);

  const visible = useMemo(() => docs.filter((d) => {
    const q = query.toLowerCase();
    const matches = d.title.toLowerCase().includes(q) || d.description.toLowerCase().includes(q) || (d.author||'').toLowerCase().includes(q) || (d.category||'').toLowerCase().includes(q);
    if (!matches) return false;
    if (filter === 'mine' && d.shared_with_me) return false;
    if (filter === 'public' && d.visibility !== 'public') return false;
    if (filter === 'shared' && !d.shared_with_me) return false;
    if (filter === 'shelf' && activeShelf) {
      const inShelf = shelfItems.some((si) => si.shelf_id === activeShelf && si.document_id === d.id);
      if (!inShelf) return false;
    }
    if (category !== 'all' && d.category !== category) return false;
    return true;
  }), [docs, query, filter, category, activeShelf, shelfItems]);

  const remove = async () => {
    if (!toDelete) return;
    try {
      await api(`/api/documents?action=delete&id=${toDelete.id}`, { method: 'DELETE' });
      setDocs((prev) => prev.filter((d) => d.id !== toDelete.id));
      setToDelete(null);
    } catch (err) { setError(err instanceof Error ? err.message : 'Verwijderen mislukt.'); }
  };

  const openEdit = (doc: Document) => {
    setError('');
    setEditCoverDataUrl(null);
    setToEdit(doc);
    setEditForm({ title: doc.title, author: doc.author || '', category: doc.category || '', description: doc.description || '' });
  };

  const pickEditCover = async (file?: File) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { setError('Kies een JPG, PNG of WebP afbeelding.'); return; }
    if (file.size > 5 * 1024 * 1024) { setError('Voorblad mag max 5 MB zijn.'); return; }
    setEditCoverBusy(true);
    const reader = new FileReader();
    reader.onload = () => { setEditCoverDataUrl(String(reader.result)); setEditCoverBusy(false); };
    reader.onerror = () => { setError('Kon afbeelding niet lezen.'); setEditCoverBusy(false); };
    reader.readAsDataURL(file);
  };

  const saveCover = async () => {
    if (!toEdit || !editCoverDataUrl) return;
    setEditCoverBusy(true); setError('');
    try {
      await api(`/api/documents?action=cover&id=${toEdit.id}`, { method: 'POST', body: JSON.stringify({ dataUrl: editCoverDataUrl, type: 'custom' }) });
      const fresh = await api<{ document: Document }>(`/api/documents?action=get&id=${toEdit.id}`);
      setDocs((prev) => prev.map((d) => d.id === toEdit.id ? { ...d, ...fresh.document } : d));
      setToEdit((prev) => prev && prev.id === toEdit.id ? { ...prev, ...fresh.document } : prev);
      setEditCoverDataUrl(null);
    } catch (err) { setError(err instanceof Error ? err.message : 'Voorblad opslaan mislukt.'); }
    finally { setEditCoverBusy(false); }
  };

  const removeCover = async () => {
    if (!toEdit) return;
    setEditCoverBusy(true); setError('');
    try {
      await api(`/api/documents?action=cover&id=${toEdit.id}`, { method: 'DELETE' });
      setDocs((prev) => prev.map((d) => d.id === toEdit.id ? { ...d, cover_blob_url: null, cover_blob_pathname: null, cover_type: 'none' } : d));
      setToEdit((prev) => prev ? { ...prev, cover_blob_url: null, cover_blob_pathname: null, cover_type: 'none' } : prev);
      setEditCoverDataUrl(null);
    } catch (err) { setError(err instanceof Error ? err.message : 'Voorblad verwijderen mislukt.'); }
    finally { setEditCoverBusy(false); }
  };

  const addShelf = async () => {
    const name = newShelfName.trim();
    if (!name) return;
    const data = await api<{ shelf: Shelf }>('/api/documents?action=shelves', { method: 'POST', body: JSON.stringify({ name }) });
    setShelves((p) => [...p, data.shelf]);
    setNewShelfName('');
  };

  const toggleShelfItem = async (docId: string, shelfId: string) => {
    const has = shelfItems.some((i) => i.shelf_id === shelfId && i.document_id === docId);
    await api('/api/documents?action=shelf-item', { method: 'POST', body: JSON.stringify({ shelfId, documentId: docId, add: !has }) });
    setShelfItems((prev) => has ? prev.filter((i) => !(i.shelf_id === shelfId && i.document_id === docId)) : [...prev, { shelf_id: shelfId, document_id: docId }]);
  };

  const saveEdit = async () => {
    if (!toEdit) return;
    setError('');
    try {
      if (editCoverDataUrl) {
        await api(`/api/documents?action=cover&id=${toEdit.id}`, { method: 'POST', body: JSON.stringify({ dataUrl: editCoverDataUrl, type: 'custom' }) });
      }
      const data = await api<{ document: Document }>(`/api/documents?action=save&id=${toEdit.id}`, { method: 'PATCH', body: JSON.stringify(editForm) });
      const fresh = await api<{ document: Document }>(`/api/documents?action=get&id=${toEdit.id}`);
      const merged = { ...data.document, ...fresh.document };
      setDocs((prev) => prev.map((d) => d.id === toEdit.id ? { ...d, ...merged } : d));
      setToEdit(null);
      setEditCoverDataUrl(null);
    } catch (err) { setError(err instanceof Error ? err.message : 'Opslaan mislukt.'); }
  };

  const toggleVisibility = async (doc: Document) => {
    const visibility = doc.visibility === 'public' ? 'private' : 'public';
    try {
      const data = await api<{ document: Document }>(`/api/documents?action=save&id=${doc.id}`, { method: 'PATCH', body: JSON.stringify({ visibility }) });
      setDocs((prev) => prev.map((d) => d.id === doc.id ? data.document : d));
      setToShare((prev) => prev && prev.id === doc.id ? data.document : prev);
    } catch (err) { setError(err instanceof Error ? err.message : 'Wijzigen mislukt.'); }
  };

  const addAccess = async () => {
    if (!toShare || !shareEmail.trim()) return;
    try {
      await api('/api/documents?action=share', { method: 'POST', body: JSON.stringify({ documentId: toShare.id, email: shareEmail }) });
      setShareEmail(''); setError('');
    } catch (err) { setError(err instanceof Error ? err.message : 'Delen mislukt.'); }
  };

  const copyLink = async () => {
    if (!toShare) return;
    await navigator.clipboard.writeText(`${window.location.origin}/d/${toShare.share_id}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  if (loading || fetching) return <main className="app-main"><div className="loading">🍃 Blad bladert even door je boekenkast…</div></main>;

  return (
    <main className="app-main">
      <div className="page-head">
        <div>
          <span className="eyebrow">Jouw leesplek</span>
          <h1>Hoi {user?.name.split(' ')[0] || 'lezer'} 🌿</h1>
          <p>Wat wil je vandaag lezen? Sla een bladzijde om en kom tot rust.</p>
          {streak && streak.current_streak > 0 && <div className="streak-pill" title="Je leesstreep">🍃 {streak.current_streak} {streak.current_streak === 1 ? 'dag' : 'dagen'} op rij gelezen · blijf bladeren</div>}
        </div>
        <Button onClick={() => navigate('/app/upload')}><Upload size={18} /> Pdf uploaden</Button>
      </div>

      <div className="toolbar">
        <div className="search-box"><Search size={18} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Zoek op naam, auteur of categorie…" /></div>
        <div className="filters">
          {([['all','Alles'],['mine','Mijn pdf’s'],['public','Openbaar'],['shared','Gedeeld met mij']] as [Filter,string][]).map(([key, label]) => (
            <button key={key} className={filter === key ? 'active' : ''} onClick={() => setFilter(key)}>{label}</button>
          ))}
        </div>
      </div>
      <div className="shelf-create">
        <input value={newShelfName} onChange={(e) => setNewShelfName(e.target.value)} placeholder="Nieuwe plank (bijv. Studie, Natuur, Recepten)" />
        <Button variant="soft" onClick={() => void addShelf()}>Nieuwe plank</Button>
      </div>
      {categories.length > 2 && (
        <div className="category-chips">
          {categories.map((c) => <button key={c} className={`chip ${category === c ? 'active' : ''}`} onClick={() => setCategory(c)}>{c === 'all' ? 'Alle categorieën' : c}</button>)}
        </div>
      )}

      {error && <div className="notice error">{error}</div>}

      {visible.length === 0 ? (
        <Empty title={docs.length ? 'Geen blaadjes gevonden' : 'Je boekenkast is nog leeg'} body={docs.length ? 'Probeer een andere zoekterm, categorie of plank.' : 'Upload je eerste pdf en laat je collectie groeien, blad voor blad.'} action={!docs.length && <Button onClick={() => navigate('/app/upload')}><Upload size={17} /> Upload je eerste pdf</Button>} />
      ) : (
        <div className="doc-grid">{visible.map((doc) => <DocumentCard key={doc.id} doc={doc} onDelete={setToDelete} onShare={(d) => { setToShare(d); setCopied(false); }} onEdit={openEdit} onFilterAuthor={(v)=>{setQuery(v);}} onFilterCategory={(v)=>{setCategory(v);}} />)}</div>
      )}

      {toDelete && (
        <Modal title="Pdf verwijderen?" onClose={() => setToDelete(null)}>
          <p>‘{toDelete.title}’ wordt definitief verwijderd, ook voor mensen met een deel-link.</p>
          <div className="modal-actions"><Button variant="ghost" onClick={() => setToDelete(null)}>Annuleren</Button><Button variant="danger" onClick={() => void remove()}>Verwijderen</Button></div>
        </Modal>
      )}

      {toShare && (
        <Modal title="Delen & zichtbaarheid" onClose={() => setToShare(null)}>
          <div className="share-row">
            <div><strong>{toShare.visibility === 'public' ? 'Openbaar' : 'Privé'}</strong><p>{toShare.visibility === 'public' ? 'Iedereen met de link kan lezen.' : 'Alleen jij (en mensen die je toevoegt) kunnen lezen.'}</p></div>
            <button className={`switch ${toShare.visibility === 'public' ? 'on' : ''}`} onClick={() => void toggleVisibility(toShare)} aria-label="Zichtbaarheid wisselen"><span /></button>
          </div>
          <div className="share-link">
            <div><span>Deel-link</span><code>{window.location.origin}/d/{toShare.share_id}</code></div>
            <Button variant="soft" onClick={() => void copyLink()}>{copied ? <Check size={17} /> : <Link size={17} />}{copied ? 'Gekopieerd' : 'Kopieer'}</Button>
          </div>
          <div className="share-link">
            <div><span>Link naar huidige pagina</span><code>{window.location.origin}/d/{toShare.share_id}/lees?page={toShare.last_page || 1}</code></div>
            <Button variant="soft" onClick={() => { void navigator.clipboard.writeText(`${window.location.origin}/d/${toShare.share_id}/lees?page=${toShare.last_page || 1}`); setCopied(true); }}>Kopieer paginalink</Button>
          </div>
          <div className="share-user">
            <strong>Deel met een gebruiker</strong>
            <p>De persoon ziet de pdf in ‘Gedeeld met mij’. Openbare link nodig om mee te lezen zonder account.</p>
            <div className="inline-form"><input value={shareEmail} onChange={(e) => setShareEmail(e.target.value)} placeholder="E-mailadres" type="email" /><Button variant="soft" onClick={() => void addAccess()}>Toevoegen</Button></div>
          </div>
          {shelves.length > 0 && (
            <div className="share-user">
              <strong>Op planken</strong>
              <div className="shelf-pick-list">
                {shelves.map((s) => {
                  const has = shelfItems.some((i) => i.shelf_id === s.id && i.document_id === toShare.id);
                  return <label key={s.id} className="shelf-pick"><input type="checkbox" checked={has} onChange={() => void toggleShelfItem(toShare.id, s.id)} /> {s.name}</label>;
                })}
              </div>
            </div>
          )}
          {error && <div className="form-error">{error}</div>}
        </Modal>
      )}

      {toEdit && (
        <Modal title="Pdf bewerken" onClose={() => setToEdit(null)}>
          <div className="edit-grid">
            <div>
              <Field label="Naam / titel" value={editForm.title} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} />
              <Field label="Auteur of naam" value={editForm.author} onChange={(e) => setEditForm({ ...editForm, author: e.target.value })} placeholder="Bijv. Jan Jansen" />
              <Field label="Categorie" value={editForm.category} onChange={(e) => setEditForm({ ...editForm, category: e.target.value })} placeholder="Bijv. Studie" />
              <label className="field"><span>Beschrijving</span><input value={editForm.description} onChange={(e) => setEditForm({ ...editForm, description: e.target.value })} placeholder="Korte notitie (optioneel)" /></label>
            </div>
            <div className="cover-picker">
              <span className="field-label">Voorblad</span>
              <div className="cover-preview book-cover">
                {editCoverDataUrl ? <img className="cover-image" src={editCoverDataUrl} alt="Nieuw voorblad" /> : toEdit.cover_blob_url ? <img className="cover-image" src={`/api/documents/download?id=${encodeURIComponent(toEdit.id)}&kind=cover`} alt="Huidig voorblad" /> : <div className="cover-fallback"><div className="cover-fallback-inner"><span className="cover-kicker">{editForm.category || 'Blad'}</span><strong>{editForm.title || toEdit.title}</strong><span className="cover-author">{editForm.author || 'PDF-document'}</span></div></div>}
                <div className="book-spine" />
              </div>
              <input id="edit-cover-input" type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => void pickEditCover(e.target.files?.[0] || undefined)} />
              <div className="cover-picker-actions">
                <Button variant="soft" type="button" onClick={() => document.getElementById('edit-cover-input')?.click()}>Eigen voorblad kiezen</Button>
                {editCoverDataUrl && <Button variant="soft" type="button" onClick={() => void saveCover()}>{editCoverBusy ? 'Opslaan…' : 'Voorblad opslaan'}</Button>}
                {(toEdit.cover_blob_url || editCoverDataUrl) && <Button variant="ghost" type="button" onClick={() => { if (editCoverDataUrl) setEditCoverDataUrl(null); else void removeCover(); }}>{editCoverDataUrl ? 'Annuleer keuze' : 'Verwijder voorblad'}</Button>}
              </div>
              <p className="muted small">JPG, PNG of WebP, max 5 MB. Zo krijgt je pdf een eigen gezicht in de kast.</p>
            </div>
          </div>
          {error && <div className="form-error">{error}</div>}
          <div className="modal-actions"><Button variant="ghost" onClick={() => setToEdit(null)}>Sluiten</Button><Button onClick={() => void saveEdit()}>Gegevens opslaan</Button></div>
        </Modal>
      )}
    </main>
  );
}
