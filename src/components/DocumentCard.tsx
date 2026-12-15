import type { Document } from '../api';
import { formatBytes, formatDate } from '../api';
import { navigate } from '../router';
import { Book, Globe, Lock, Share, Trash } from './Icons';

export function DocumentCard({ doc, onDelete, onShare }: { doc: Document; onDelete: (d: Document) => void; onShare: (d: Document) => void }) {
  const owner = !doc.shared_with_me;
  const page = doc.progress_page || doc.last_page || 1;
  return (
    <article className="doc-card" onClick={() => navigate(`/app/lees/${doc.id}`)}>
      <div className="doc-cover">
        <div className="doc-cover-lines"><i /><i /><i /><i /><i /></div>
        <Book size={26} />
      </div>
      <div className="doc-body">
        <div className="doc-top">
          <span className={`pill ${doc.visibility === 'public' ? 'pill-green' : 'pill-muted'}`}>
            {doc.visibility === 'public' ? <Globe size={13} /> : <Lock size={13} />}
            {doc.visibility === 'public' ? 'Openbaar' : 'Privé'}
          </span>
          {doc.shared_with_me && <span className="pill pill-soft">Gedeeld met mij</span>}
        </div>
        <h3>{doc.title}</h3>
        <p>{doc.description || 'Geen beschrijving'}</p>
        <div className="doc-meta">{formatBytes(doc.size_bytes)} · {formatDate(doc.created_at)} · pagina {page}</div>
      </div>
      <div className="doc-actions" onClick={(e) => e.stopPropagation()}>
        <button className="icon-btn" title="Delen" onClick={() => onShare(doc)}><Share size={17} /></button>
        {owner && <button className="icon-btn danger" title="Verwijderen" onClick={() => onDelete(doc)}><Trash size={17} /></button>}
      </div>
    </article>
  );
}
