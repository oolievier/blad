import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import type { Document } from '../api';
import { useAuth } from '../auth';
import { navigate } from '../router';
import { Button, Empty, Modal } from '../components/UI';
import { DocumentCard } from '../components/DocumentCard';
import { Check, Link, Search, Upload } from '../components/Icons';

type Filter = 'all' | 'mine' | 'public' | 'shared';

export function Library() {
  const { user, loading } = useAuth();
  const [docs, setDocs] = useState<Document[]>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [fetching, setFetching] = useState(true);
  const [error, setError] = useState('');
  const [toDelete, setToDelete] = useState<Document | null>(null);
  const [toShare, setToShare] = useState<Document | null>(null);
  const [shareEmail, setShareEmail] = useState('');
  const [copied, setCopied] = useState(false);

  const load = async () => {
    setFetching(true); setError('');
    try {
      const data = await api<{ documents: Document[] }>('/api/documents?action=list');
      setDocs(data.documents);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kon je boekenkast niet laden.');
    } finally { setFetching(false); }
  };

  useEffect(() => {
    if (!loading && !user) { navigate('/login'); return; }
    if (user) void load();
  }, [loading, user]);

  const visible = useMemo(() => docs.filter((d) => {
    const matches = d.title.toLowerCase().includes(query.toLowerCase()) || d.description.toLowerCase().includes(query.toLowerCase());
    if (!matches) return false;
    if (filter === 'mine') return !d.shared_with_me;
    if (filter === 'public') return d.visibility === 'public';
    if (filter === 'shared') return d.shared_with_me;
    return true;
  }), [docs, query, filter]);

  const remove = async () => {
    if (!toDelete) return;
    try {
      await api(`/api/documents?action=delete&id=${toDelete.id}`, { method: 'DELETE' });
      setDocs((prev) => prev.filter((d) => d.id !== toDelete.id));
      setToDelete(null);
    } catch (err) { setError(err instanceof Error ? err.message : 'Verwijderen mislukt.'); }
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

  if (loading || fetching) return <main className="app-main"><div className="loading">Blad bladert even…</div></main>;

  return (
    <main className="app-main">
      <div className="page-head">
        <div><span className="eyebrow">Jouw leesplek</span><h1>Hoi {user?.name.split(' ')[0] || 'lezer'} 👋</h1><p>Wat wil je vandaag lezen?</p></div>
        <Button onClick={() => navigate('/app/upload')}><Upload size={18} /> Pdf uploaden</Button>
      </div>

      <div className="toolbar">
        <div className="search-box"><Search size={18} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Zoek in je boekenkast…" /></div>
        <div className="filters">
          {([['all','Alles'],['mine','Mijn pdf’s'],['public','Openbaar'],['shared','Gedeeld met mij']] as [Filter,string][]).map(([key, label]) => (
            <button key={key} className={filter === key ? 'active' : ''} onClick={() => setFilter(key)}>{label}</button>
          ))}
        </div>
      </div>

      {error && <div className="notice error">{error}</div>}

      {visible.length === 0 ? (
        <Empty title={docs.length ? 'Niets gevonden' : 'Je boekenkast is nog leeg'} body={docs.length ? 'Probeer een andere zoekterm of filter.' : 'Upload je eerste pdf. Daarna staat hij hier klaar om te lezen.'} action={!docs.length && <Button onClick={() => navigate('/app/upload')}><Upload size={17} /> Upload je eerste pdf</Button>} />
      ) : (
        <div className="doc-grid">{visible.map((doc) => <DocumentCard key={doc.id} doc={doc} onDelete={setToDelete} onShare={(d) => { setToShare(d); setCopied(false); }} />)}</div>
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
          <div className="share-user">
            <strong>Deel met een gebruiker</strong>
            <p>De persoon ziet de pdf in ‘Gedeeld met mij’. Let op: de link werkt alleen als het document openbaar is.</p>
            <div className="inline-form"><input value={shareEmail} onChange={(e) => setShareEmail(e.target.value)} placeholder="E-mailadres" type="email" /><Button variant="soft" onClick={() => void addAccess()}>Toevoegen</Button></div>
          </div>
          {error && <div className="form-error">{error}</div>}
        </Modal>
      )}
    </main>
  );
}
