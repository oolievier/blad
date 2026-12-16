import { useEffect, useRef, useState } from 'react';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { Document } from '../api';
import { useAuth } from '../auth';
import { navigate } from '../router';
import { Button, Field } from '../components/UI';
import { Book, Upload as UploadIcon } from '../components/Icons';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const SUGGESTIONS = ['Studie', 'Werk', 'Recepten', 'Handleiding', 'Boek', 'Administratie', 'Persoonlijk'];

async function renderCover(file: File): Promise<{ dataUrl: string; pageCount: number; metaTitle?: string; metaAuthor?: string }> {
  const data = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data }).promise;
  const page = await pdf.getPage(1);
  const viewport = page.getViewport({ scale: 1.5 });
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas niet beschikbaar');
  await page.render({ canvasContext: ctx, viewport }).promise;
  const meta = await pdf.getMetadata().catch(() => null);
  const info = (meta?.info || {}) as Record<string, unknown>;
  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.82),
    pageCount: pdf.numPages,
    metaTitle: typeof info.Title === 'string' ? info.Title.trim() : '',
    metaAuthor: typeof info.Author === 'string' ? info.Author.trim() : '',
  };
}

async function readSharedFile(): Promise<File | null> {
  try {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('blad-share', 1);
      req.onupgradeneeded = () => { req.result.createObjectStore('files'); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const record = await new Promise<{ name: string; type: string; blob: Blob } | undefined>((resolve, reject) => {
      const tx = db.transaction('files', 'readonly');
      const req = tx.objectStore('files').get('shared-pdf');
      req.onsuccess = () => resolve(req.result as { name: string; type: string; blob: Blob } | undefined);
      req.onerror = () => reject(req.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('files', 'readwrite');
      tx.objectStore('files').delete('shared-pdf');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    if (!record?.blob) return null;
    return new File([record.blob], record.name || 'gedeeld.pdf', { type: record.type || 'application/pdf' });
  } catch { return null; }
}

export function UploadPage() {
  const { user, loading } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [category, setCategory] = useState('');
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [coverDataUrl, setCoverDataUrl] = useState<string | null>(null);
  const [coverType, setCoverType] = useState<'auto' | 'custom' | 'none'>('auto');
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [coverBusy, setCoverBusy] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('shared') !== '1') return;
    void (async () => {
      const shared = await readSharedFile();
      if (shared) await pick(shared);
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!loading && !user) { navigate('/login'); return null; }

  const pick = async (f?: File) => {
    if (!f) return;
    if (f.type !== 'application/pdf' && !f.name.toLowerCase().endsWith('.pdf')) { setError('Kies een pdf-bestand.'); return; }
    if (f.size > 25 * 1024 * 1024) { setError('Een pdf mag maximaal 25 MB zijn.'); return; }
    setFile(f); setError('');
    if (!title) setTitle(f.name.replace(/\.pdf$/i, '').replace(/[-_]+/g, ' ').trim());
    setCoverBusy(true);
    try {
      const cover = await renderCover(f);
      setPageCount(cover.pageCount);
      if (coverType !== 'custom') { setCoverDataUrl(cover.dataUrl); setCoverType('auto'); }
      if (!title && cover.metaTitle) setTitle(cover.metaTitle);
      if (!author && cover.metaAuthor) setAuthor(cover.metaAuthor);
    } catch {
      // cover generation is best-effort
    } finally { setCoverBusy(false); }
  };

  const pickCoverImage = async (f?: File) => {
    if (!f) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) { setError('Kies een JPG, PNG of WebP.'); return; }
    if (f.size > 5 * 1024 * 1024) { setError('Voorblad mag max 5 MB zijn.'); return; }
    const reader = new FileReader();
    reader.onload = () => { setCoverDataUrl(String(reader.result)); setCoverType('custom'); setError(''); };
    reader.readAsDataURL(f);
  };

  const submit = async () => {
    if (!file) return;
    setBusy(true); setError('');
    try {
      const params = new URLSearchParams({ filename: file.name, title, author, category });
      const response = await fetch(`/api/documents/upload?${params.toString()}`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/pdf' },
        body: file,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error((data as { error?: string }).error || 'Uploaden mislukt.');
      const doc = (data as { document: Document }).document;
      // save cover/pageCount best-effort
      if (pageCount) {
        await fetch(`/api/documents?action=save&id=${doc.id}`, { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pageCount }) }).catch(() => {});
      }
      if (coverDataUrl) {
        await fetch(`/api/documents?action=cover&id=${doc.id}`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dataUrl: coverDataUrl, type: coverType }) }).catch(() => {});
      }
      navigate(`/app/lees/${doc.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Uploaden mislukt.');
    } finally { setBusy(false); }
  };

  return (
    <main className="app-main narrow">
      <div className="page-head"><div><span className="eyebrow">Nieuw in je boekenkast</span><h1>Pdf uploaden</h1><p>Geef je pdf een naam en categorie. Je document staat standaard op privé.</p></div></div>
      <div
        className={`dropzone ${dragging ? 'dragging' : ''} ${file ? 'has-file' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); void pick(e.dataTransfer.files[0]); }}
        onClick={() => inputRef.current?.click()}
        role="button" tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && inputRef.current?.click()}
      >
        <input ref={inputRef} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => void pick(e.target.files?.[0] || undefined)} />
        {file ? (
          <>
            <span className="drop-icon selected"><Book size={30} /></span>
            <h2>{file.name}</h2>
            <p>{(file.size / (1024 * 1024)).toFixed(2)} MB · klik om een andere pdf te kiezen</p>
          </>
        ) : (
          <>
            <span className="drop-icon"><UploadIcon size={30} /></span>
            <h2>Sleep je pdf hierheen</h2>
            <p>Of klik om een bestand te kiezen · max 25 MB</p>
          </>
        )}
      </div>

      <div className="upload-form">
        <div className="upload-form-grid">
          <div>
            <Field label="Naam / titel" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Bijv. Wiskunde samenvatting" />
            <Field label="Auteur of naam (optioneel)" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Bijv. Jan Jansen" />
            <label className="field">
              <span>Categorie (optioneel)</span>
              <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Bijv. Studie" list="category-suggestions" />
              <datalist id="category-suggestions">{SUGGESTIONS.map((s) => <option key={s} value={s} />)}</datalist>
            </label>
            <div className="suggestions">{SUGGESTIONS.map((s) => <button key={s} type="button" className={`chip ${category === s ? 'active' : ''}`} onClick={() => setCategory(s)}>{s}</button>)}</div>
          </div>
          <div className="cover-picker">
            <span className="field-label">Voorblad</span>
            <div className="cover-preview book-cover">
              {coverDataUrl ? <img className="cover-image" src={coverDataUrl} alt="Voorblad voorbeeld" /> : <div className="cover-fallback"><div className="cover-fallback-inner"><span className="cover-kicker">Blad</span><strong>{title || 'Titel'}</strong><span className="cover-author">{author || 'Auteur'}</span></div></div>}
              <div className="book-spine" />
            </div>
            <div className="cover-picker-actions">
              <input ref={coverInputRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => void pickCoverImage(e.target.files?.[0] || undefined)} />
              <Button variant="soft" type="button" onClick={() => coverInputRef.current?.click()}>Eigen voorblad kiezen</Button>
              {file && <Button variant="ghost" type="button" onClick={() => { void pick(file); setCoverType('auto'); }}>Gebruik pagina 1</Button>}
            </div>
            <p className="muted small">{coverBusy ? 'Voorblad maken…' : coverType === 'custom' ? 'Eigen afbeelding geselecteerd.' : coverDataUrl ? 'Automatisch van pagina 1.' : 'Kies een pdf voor een automatisch voorblad.'}</p>
          </div>
        </div>
      </div>

      {error && <div className="notice error">{error}</div>}
      <div className="upload-actions">
        <Button variant="ghost" onClick={() => navigate('/app')}>Annuleren</Button>
        <Button onClick={() => void submit()} disabled={!file || busy}>{busy ? 'Uploaden…' : 'Uploaden & lezen'}</Button>
      </div>
    </main>
  );
}
