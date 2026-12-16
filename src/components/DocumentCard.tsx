import { useEffect, useState } from 'react';
import type { Document } from '../api';
import { estimateMinutesLeft, formatBytes, formatDate } from '../api';
import { navigate } from '../router';
import { Book, Globe, Lock, Share, Trash } from './Icons';

export function DocumentCard({ doc, onDelete, onShare, onEdit, onFilterAuthor, onFilterCategory }: {
  doc: Document; onDelete: (d: Document) => void; onShare: (d: Document) => void; onEdit: (d: Document) => void;
  onFilterAuthor: (v: string) => void; onFilterCategory: (v: string) => void;
}) {
  const owner = !doc.shared_with_me;
  const page = doc.progress_page || doc.last_page || 1;
  const total = doc.page_count || 0;
  const pct = total > 0 ? Math.min(100, Math.round((Math.min(page, total) / total) * 100)) : 0;
  const minsLeft = estimateMinutesLeft(total, page);
  const done = total > 0 && page >= total;
  const [coverFailed, setCoverFailed] = useState(false);
  const coverSrc = !coverFailed && doc.cover_blob_url ? `/api/documents/download?id=${encodeURIComponent(doc.id)}&kind=cover` : null;

  useEffect(() => { setCoverFailed(false); }, [doc.cover_blob_url, doc.id]);

  return (
    <article className="doc-card" onClick={(e) => {
      const target = e.target as HTMLElement;
      if (target.closest('.doc-actions')) return;
      navigate(`/app/lees/${doc.id}`);
    }}>
      <div className="doc-cover book-cover">
        {coverSrc ? (
          <img className="cover-image" src={coverSrc} alt="" loading="lazy" onError={() => setCoverFailed(true)} />
        ) : (
          <div className="cover-fallback">
            <div className="cover-fallback-inner">
              <span className="cover-kicker">{doc.category || 'Blad'}</span>
              <strong>{doc.title}</strong>
              <span className="cover-author">{doc.author || 'PDF-document'}</span>
            </div>
            <div className="doc-cover-lines"><i /><i /><i /><i /><i /></div>

          </div>
        )}
        <div className="book-spine" />
                {done && <span className="done-badge" title="Uitgelezen">Uitgelezen</span>}
      </div>
      <div className="doc-body">
        <div className="doc-top">
          <span className={`pill ${doc.visibility === 'public' ? 'pill-green' : 'pill-muted'}`}>
            {doc.visibility === 'public' ? <Globe size={13} /> : <Lock size={13} />}
            {doc.visibility === 'public' ? 'Openbaar' : 'Privé'}
          </span>
          {doc.category && <button className="pill pill-sage pill-btn" onClick={(e) => { e.stopPropagation(); onFilterCategory(doc.category); }}>{doc.category}</button>}
          {doc.shared_with_me && <span className="pill pill-soft">Gedeeld met mij</span>}
        </div>
        <h3>{doc.title}</h3>
        <p>
          {doc.author ? <button className="inline-link" onClick={(e) => { e.stopPropagation(); onFilterAuthor(doc.author); }}>Door {doc.author}</button> : (doc.description || 'Geen beschrijving')}
        </p>
        <div className="doc-meta">{formatBytes(doc.size_bytes)} · {formatDate(doc.created_at)} · pagina {page}{total ? `/${total}` : ''}</div>
        <div className="progress-row">
          <div className="progress-track" aria-label="Leesvoortgang"><span style={{ width: `${pct}%` }} /></div>
          <span className="progress-text">{done ? 'Uitgelezen' : minsLeft ? `~${minsLeft} min over` : total ? `${pct}%` : 'Bezig'}</span>
        </div>
      </div>
      <div className="doc-actions" onClick={(e) => { e.stopPropagation(); }} onMouseDown={(e) => e.stopPropagation()}>
        {owner && <button type="button" className="icon-btn" title="Bewerken" onClick={(e) => { e.preventDefault(); e.stopPropagation(); onEdit(doc); }}>✎</button>}
        <button type="button" className="icon-btn" title="Delen" onClick={(e) => { e.preventDefault(); e.stopPropagation(); onShare(doc); }}><Share size={17} /></button>
        {owner && <button type="button" className="icon-btn danger" title="Verwijderen" onClick={(e) => { e.preventDefault(); e.stopPropagation(); onDelete(doc); }}><Trash size={17} /></button>}
      </div>
    </article>
  );
}
