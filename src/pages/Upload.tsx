import { useRef, useState } from 'react';
import type { Document } from '../api';
import { useAuth } from '../auth';
import { navigate } from '../router';
import { Button, Field } from '../components/UI';
import { Book, Upload as UploadIcon } from '../components/Icons';

const SUGGESTIONS = ['Studie', 'Werk', 'Recepten', 'Handleiding', 'Boek', 'Administratie', 'Persoonlijk'];

export function UploadPage() {
  const { user, loading } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [category, setCategory] = useState('');
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!loading && !user) { navigate('/login'); return null; }

  const pick = (f?: File) => {
    if (!f) return;
    if (f.type !== 'application/pdf' && !f.name.toLowerCase().endsWith('.pdf')) { setError('Kies een pdf-bestand.'); return; }
    if (f.size > 25 * 1024 * 1024) { setError('Een pdf mag maximaal 25 MB zijn.'); return; }
    setFile(f); setError('');
    if (!title) setTitle(f.name.replace(/\.pdf$/i, '').replace(/[-_]+/g, ' ').trim());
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
      if (!response.ok) throw new Error(data.error || 'Uploaden mislukt.');
      navigate(`/app/lees/${(data as { document: Document }).document.id}`);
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
        onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files[0]); }}
        onClick={() => inputRef.current?.click()}
        role="button" tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && inputRef.current?.click()}
      >
        <input ref={inputRef} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => pick(e.target.files?.[0] || undefined)} />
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
        <Field label="Naam / titel" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Bijv. Wiskunde samenvatting" />
        <Field label="Auteur of naam (optioneel)" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Bijv. Jan Jansen" />
        <label className="field">
          <span>Categorie (optioneel)</span>
          <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Bijv. Studie" list="category-suggestions" />
          <datalist id="category-suggestions">{SUGGESTIONS.map((s) => <option key={s} value={s} />)}</datalist>
        </label>
        <div className="suggestions">{SUGGESTIONS.map((s) => <button key={s} type="button" className={`chip ${category === s ? 'active' : ''}`} onClick={() => setCategory(s)}>{s}</button>)}</div>
      </div>

      {error && <div className="notice error">{error}</div>}
      <div className="upload-actions">
        <Button variant="ghost" onClick={() => navigate('/app')}>Annuleren</Button>
        <Button onClick={() => void submit()} disabled={!file || busy}>{busy ? 'Uploaden…' : 'Uploaden & lezen'}</Button>
      </div>
    </main>
  );
}
