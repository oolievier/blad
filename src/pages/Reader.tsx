import { useEffect, useRef, useState } from 'react';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { api, formatBytes } from '../api';
import type { Document } from '../api';
import { useAuth } from '../auth';
import { navigate } from '../router';
import { Button, Modal } from '../components/UI';
import { Book, ChevronLeft, ChevronRight, Close, Download, Link, Minus, Plus, Share } from '../components/Icons';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

type Props = { id?: string; shareId?: string };

export function Reader({ id, shareId }: Props) {
  const { user } = useAuth();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderTask = useRef<{ cancel: () => void } | null>(null);
  const [doc, setDoc] = useState<Document | null>(null);
  const [title, setTitle] = useState('');
  const [pdf, setPdf] = useState<pdfjs.PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [scale, setScale] = useState(1.25);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [focus, setFocus] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [copied, setCopied] = useState(false);

  const fileUrl = shareId ? `/api/share?action=file&id=${shareId}` : `/api/documents/download?id=${id}`;

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError('');
    (async () => {
      try {
        const source = shareId
          ? await api<{ document: { id: string; title: string; created_at: string } }>(`/api/share?action=info&id=${shareId}`)
          : await api<{ document: Document }>(`/api/documents?action=get&id=${id}`);
        if (cancelled) return;
        const d = source.document as Document;
        setDoc(d); setTitle(d.title);
        setPage(d.progress_page || d.last_page || 1);
        const task = pdfjs.getDocument({ url: fileUrl, withCredentials: true });
        const loaded = await task.promise;
        if (cancelled) { void loaded.destroy(); return; }
        setPdf(loaded);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Kon de pdf niet openen.');
      } finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [id, shareId, fileUrl]);

  useEffect(() => {
    if (!pdf || !canvasRef.current) return;
    let cancelled = false;
    (async () => {
      renderTask.current?.cancel();
      try {
        const p = await pdf.getPage(page);
        if (cancelled) return;
        const viewport = p.getViewport({ scale });
        const canvas = canvasRef.current!;
        const context = canvas.getContext('2d');
        if (!context) return;
        const ratio = window.devicePixelRatio || 1;
        canvas.width = viewport.width * ratio;
        canvas.height = viewport.height * ratio;
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;
        context.scale(ratio, ratio);
        const task = p.render({ canvasContext: context, viewport });
        renderTask.current = task as unknown as { cancel: () => void };
        await task.promise;
      } catch {
        // rendering geannuleerd door pagina-/zoomwissel
      }
    })();
    return () => { cancelled = true; };
  }, [pdf, page, scale]);

  useEffect(() => {
    if (!user || !id || !doc) return;
    const timer = setTimeout(() => {
      void api('/api/documents?action=progress', { method: 'POST', body: JSON.stringify({ documentId: id, page }) }).catch(() => {});
    }, 800);
    return () => clearTimeout(timer);
  }, [page, id, user, doc]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && focus) setFocus(false);
      if (!pdf) return;
      if (e.key === 'ArrowRight' && page < pdf.numPages) setPage((p) => Math.min(p + 1, pdf.numPages));
      if (e.key === 'ArrowLeft' && page > 1) setPage((p) => Math.max(p - 1, 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pdf, page, focus]);

  const back = () => navigate(shareId ? `/d/${shareId}` : '/app');

  if (error) return <main className="reader-page"><div className="reader-error"><h1>Oeps.</h1><p>{error}</p><Button onClick={() => navigate('/app')}>Terug naar mijn boekenkast</Button></div></main>;

  return (
    <main className={`reader-page ${focus ? 'focus' : ''}`}>
      {!focus && (
        <header className="reader-bar">
          <button className="reader-back" onClick={back}><ChevronLeft size={18} /> {shareId ? 'Terug' : 'Boekenkast'}</button>
          <div className="reader-title"><Book size={17} /><span>{title}</span></div>
          <div className="reader-tools">
            {!shareId && <button className="icon-btn" title="Delen" onClick={() => setShowShare(true)}><Share size={18} /></button>}
            <a className="icon-btn" title="Downloaden" href={fileUrl} download><Download size={18} /></a>
            <button className="btn btn-soft small" onClick={() => setFocus(true)}>Leesmodus</button>
          </div>
        </header>
      )}

      {focus && <button className="exit-focus" onClick={() => setFocus(false)}><Close size={17} /> Leesmodus sluiten</button>}

      <div className="reader-stage">
        {loading ? (
          <div className="reader-loading"><div className="spinner" /><p>Blad opent je pdf…</p></div>
        ) : (
          <>
            <div className="pdf-page"><canvas ref={canvasRef} /></div>
            {pdf && (
              <div className="page-float">
                <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1} aria-label="Vorige pagina"><ChevronLeft size={18} /></button>
                <span>{page} / {pdf.numPages}</span>
                <button onClick={() => setPage((p) => Math.min(pdf.numPages, p + 1))} disabled={page >= pdf.numPages} aria-label="Volgende pagina"><ChevronRight size={18} /></button>
                <i />
                <button onClick={() => setScale((s) => Math.max(0.6, +(s - 0.15).toFixed(2)))} aria-label="Uitzoomen"><Minus size={17} /></button>
                <span>{Math.round(scale * 100)}%</span>
                <button onClick={() => setScale((s) => Math.min(2.5, +(s + 0.15).toFixed(2)))} aria-label="Inzoomen"><Plus size={17} /></button>
                <i />
                <button className="fit" onClick={() => setScale(1.25)}>Passend</button>
              </div>
            )}
          </>
        )}
      </div>

      {showShare && doc && (
        <Modal title="Deel deze pdf" onClose={() => setShowShare(false)}>
          <p>Deel-link {doc.visibility === 'public' ? '(openbaar)' : '(alleen jij — zet openbaar om te delen)'}:</p>
          <div className="share-link"><code>{window.location.origin}/d/{doc.share_id}</code><Button variant="soft" onClick={async () => { await navigator.clipboard.writeText(`${window.location.origin}/d/${doc.share_id}`); setCopied(true); setTimeout(() => setCopied(false), 1800); }}>{copied ? 'Gekopieerd' : <Link size={17} />}</Button></div>
          <div className="share-row"><div><strong>Openbaar</strong><p>Elke persoon met de link kan lezen.</p></div><button className={`switch ${doc.visibility === 'public' ? 'on' : ''}`} onClick={async () => { const data = await api<{ document: Document }>(`/api/documents?action=save&id=${doc.id}`, { method: 'PATCH', body: JSON.stringify({ visibility: doc.visibility === 'public' ? 'private' : 'public' }) }); setDoc(data.document); }} aria-label="Zichtbaarheid wisselen"><span /></button></div>
          <p className="tiny">{formatBytes(doc.size_bytes)} · geüpload op {new Date(doc.created_at).toLocaleDateString('nl-NL')}</p>
        </Modal>
      )}
    </main>
  );
}
