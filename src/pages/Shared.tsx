import { useEffect, useState } from 'react';
import { api, formatDate } from '../api';
import { navigate } from '../router';
import { Button, Empty } from '../components/UI';
import { Book, Download, Leaf } from '../components/Icons';

export function Shared({ shareId }: { shareId: string }) {
  const [info, setInfo] = useState<{ title: string; description: string; created_at: string; viewer: string | null } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    api<{ document: { title: string; description: string; created_at: string }; viewer: string | null }>(`/api/share?action=info&id=${shareId}`)
      .then((data) => setInfo({ ...data.document, viewer: data.viewer }))
      .catch((err) => setError(err instanceof Error ? err.message : 'Deze link werkt niet.'))
      .finally(() => setLoading(false));
  }, [shareId]);

  if (loading) return <main className="app-main"><div className="loading">Even kijken of deze link werkt…</div></main>;
  if (error || !info) return <main className="app-main"><Empty title="Link niet beschikbaar" body={error || 'Deze pdf is niet (meer) openbaar gedeeld.'} action={<Button onClick={() => navigate('/')}>Naar Blad</Button>} /></main>;

  return (
    <main className="shared-page">
      <div className="shared-card">
        <div className="shared-top"><span className="brand-mark"><Leaf size={20} /></span><span className="pill pill-green">Gedeeld via Blad</span></div>
        <div className="shared-cover"><Book size={36} /><div className="shared-lines"><i /><i /><i /><i /></div></div>
        <h1>{info.title}</h1>
        <p>{info.description || 'Iemand heeft deze pdf met je gedeeld. Je kunt hem hier rustig lezen.'}</p>
        <div className="shared-meta">Toegevoegd op {formatDate(info.created_at)}{info.viewer ? ` · ingelogd als ${info.viewer}` : ''}</div>
        <div className="shared-actions">
          <Button className="big" onClick={() => navigate(`/d/${shareId}/lees`)}><Book size={18} /> Lees de pdf</Button>
          <a className="btn btn-soft big" href={`/api/share?action=file&id=${shareId}`} download><Download size={18} /> Download</a>
        </div>
      </div>
      <p className="shared-foot">Zelf ook pdf’s rustig lezen? <button onClick={() => navigate('/register')}>Maak je eigen Blad</button></p>
    </main>
  );
}
