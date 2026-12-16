import { useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { api } from '../api';
import type { Bookmark, Document, Highlight } from '../api';
import { useAuth } from '../auth';
import { navigate } from '../router';
import { Button, Modal } from '../components/UI';
import { Book, ChevronLeft, ChevronRight, Close, Download, Link, Minus, Plus, Search, Share } from '../components/Icons';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

type Props = { id?: string; shareId?: string };
type Mode = 'white' | 'warm' | 'night' | 'book';
type OutlineItem = { title: string; page: number; items?: OutlineItem[] };

function getPageFromUrl() {
  const p = Number(new URLSearchParams(window.location.search).get('page'));
  return Number.isFinite(p) && p >= 1 ? Math.round(p) : null;
}

async function getOutlineItems(pdf: pdfjs.PDFDocumentProxy): Promise<OutlineItem[]> {
  const outline = await pdf.getOutline();
  if (!outline) return [];
  const mapItem = async (item: { title: string; dest: unknown; items?: unknown[] }): Promise<OutlineItem | null> => {
    try {
      let dest = item.dest;
      if (typeof dest === 'string') dest = await pdf.getDestination(dest);
      const ref = Array.isArray(dest) ? (dest[0] as { num?: number; gen?: number }) : null;
      let page = 1;
      if (ref && typeof ref === 'object') {
        // @ts-expect-error pdfjs internal ref typing
        page = ((await pdf.getPageIndex(ref)) as number) + 1;
      }
      const children = Array.isArray(item.items) ? (await Promise.all(item.items.map((c) => mapItem(c as { title: string; dest: unknown; items?: unknown[] })))).filter(Boolean) as OutlineItem[] : [];
      return { title: item.title || 'Sectie', page, items: children };
    } catch { return null; }
  };
  return (await Promise.all(outline.map((i) => mapItem(i as { title: string; dest: unknown; items?: unknown[] })))).filter(Boolean) as OutlineItem[];
}

export function Reader({ id, shareId }: Props) {
  const { user } = useAuth();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const canvasRef2 = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const renderTask = useRef<{ cancel: () => void; promise: Promise<unknown> } | null>(null);
  const renderTask2 = useRef<{ cancel: () => void; promise: Promise<unknown> } | null>(null);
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
  const [mode, setMode] = useState<Mode>(() => (localStorage.getItem('blad-mode') as Mode) || 'white');
  const [panel, setPanel] = useState<'outline' | 'bookmarks' | 'highlights' | null>(null);
  const [outline, setOutline] = useState<OutlineItem[]>([]);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [showSearch, setShowSearch] = useState(false);
  const [search, setSearch] = useState('');
  const [searchHits, setSearchHits] = useState<number[]>([]);
  const [searchIndex, setSearchIndex] = useState(0);
  const [showHelp, setShowHelp] = useState(false);
  const [note, setNote] = useState('');
  const [markPos, setMarkPos] = useState<{ x: number; y: number; text: string; rects: { left: number; top: number; width: number; height: number }[] } | null>(null);
  const [activeHighlightId, setActiveHighlightId] = useState<string | null>(null);
  const pageTexts = useRef<Map<number, string>>(new Map());
  const initialPage = useRef<number | null>(getPageFromUrl());

  const pageUrl = shareId ? `/api/share?action=file&id=${shareId}` : `/api/documents/download?id=${id}`;

  useEffect(() => { localStorage.setItem('blad-mode', mode); }, [mode]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true); setError('');
      try {
        if (shareId) {
          const data = await api<{ document: { title: string } }>(`/api/share?action=info&id=${shareId}`);
          if (!cancelled) {
            setTitle(data.document.title);
            if (initialPage.current) setPage(initialPage.current);
          }
        } else if (id) {
          const data = await api<{ document: Document }>(`/api/documents?action=get&id=${id}`);
          if (!cancelled) { setDoc(data.document); setTitle(data.document.title); setPage(initialPage.current || data.document.progress_page || data.document.last_page || 1); }
        }
        const task = pdfjs.getDocument({ url: pageUrl, withCredentials: true });
        const loaded = await task.promise;
        if (cancelled) return;
        setPdf(loaded);
        // Non-blocking extras
        void getOutlineItems(loaded).then((items) => { if (!cancelled) setOutline(items); }).catch(() => {});
        if (id && user) {
          void Promise.all([
            api<{ bookmarks: Bookmark[] }>(`/api/documents?action=bookmarks&id=${id}`).then((d) => { if (!cancelled) setBookmarks(d.bookmarks); }).catch(() => {}),
            api<{ highlights: Highlight[] }>(`/api/documents?action=highlights&id=${id}`).then((d) => { if (!cancelled) setHighlights(d.highlights); }).catch(() => {}),
          ]);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Kon deze pdf niet laden.');
      } finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [id, shareId, pageUrl, user]);

  const doRender = async (p: number, canvas: HTMLCanvasElement | null, taskRef: typeof renderTask) => {
    if (!pdf || !canvas) return;
    const pdfPage = await pdf.getPage(p);
    const viewport = pdfPage.getViewport({ scale });
    const context = canvas.getContext('2d');
    if (!context) return;
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    canvas.style.width = `${Math.floor(viewport.width)}px`;
    canvas.style.height = `${Math.floor(viewport.height)}px`;
    taskRef.current?.cancel();
    const task = pdfPage.render({ canvasContext: context, viewport });
    taskRef.current = task as unknown as { cancel: () => void; promise: Promise<unknown> };
    try { await task.promise; } catch { /* cancelled */ }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!pdf) return;
      const p = Math.min(page, pdf.numPages);
      await doRender(p, canvasRef.current, renderTask);
      if (mode === 'book' && p + 1 <= pdf.numPages && !cancelled) {
        await doRender(p + 1, canvasRef2.current, renderTask2);
      }
      // text layer for selection/highlighting
      if (textLayerRef.current && !cancelled) {
        const pdfPage = await pdf.getPage(p);
        const viewport = pdfPage.getViewport({ scale });
        const container = textLayerRef.current;
        container.innerHTML = '';
        container.style.width = `${Math.floor(viewport.width)}px`;
        container.style.height = `${Math.floor(viewport.height)}px`;
        container.style.setProperty('--scale-factor', String(scale));
        const textContent = await pdfPage.getTextContent();
        const items = textContent.items as Array<{ str: string; transform: number[]; width: number; height: number; dir?: string; fontName?: string; hasEOL?: boolean }>;
        for (const item of items) {
          if (!item.str) continue;
          const span = document.createElement('span');
          const tx = pdfjs.Util.transform(viewport.transform, item.transform);
          const fontHeight = Math.hypot(tx[2], tx[3]);
          const angle = Math.atan2(tx[1], tx[0]);
          const fontAscent = fontHeight * 0.8;
          span.textContent = item.str + (item.hasEOL ? '\n' : '');
          span.style.left = `${tx[4]}px`;
          span.style.top = `${tx[5] - fontAscent}px`;
          span.style.fontSize = `${fontHeight}px`;
          span.style.fontFamily = 'sans-serif';
          span.style.transform = `rotate(${angle}rad)`;
          container.appendChild(span);
        }
      }
    })();
    return () => { cancelled = true; taskRefCancel(renderTask); taskRefCancel(renderTask2); };
  }, [pdf, page, scale, mode]);

  function taskRefCancel(ref: typeof renderTask) { try { ref.current?.cancel(); } catch { /* */ } }

  useEffect(() => {
    if (!id || !user || !pdf) return;
    const timer = setTimeout(() => {
      void api(`/api/documents?action=progress`, { method: 'POST', body: JSON.stringify({ documentId: id, page, pageCount: pdf.numPages }) }).catch(() => {});
    }, 500);
    return () => clearTimeout(timer);
  }, [id, user, page, pdf]);

  // build page text index lazily for search
  const ensurePageText = async (p: number) => {
    if (!pdf || pageTexts.current.has(p)) return pageTexts.current.get(p) || '';
    const pg = await pdf.getPage(p);
    const content = await pg.getTextContent();
    const text = content.items.map((it) => ('str' in it ? it.str : '')).join(' ');
    pageTexts.current.set(p, text);
    return text;
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!pdf || !search.trim()) { setSearchHits([]); setSearchIndex(0); return; }
      const q = search.toLowerCase();
      const hits: number[] = [];
      for (let p = 1; p <= pdf.numPages; p++) {
        const t = (await ensurePageText(p)).toLowerCase();
        if (t.includes(q)) hits.push(p);
      }
      if (!cancelled) { setSearchHits(hits); setSearchIndex(0); if (hits.length) setPage(hits[0]); }
    })();
    return () => { cancelled = true; };
  }, [search, pdf]);

  const goSearch = (dir: 1 | -1) => {
    if (!searchHits.length) return;
    const next = (searchIndex + dir + searchHits.length) % searchHits.length;
    setSearchIndex(next);
    setPage(searchHits[next]);
  };

  const isBookmarked = useMemo(() => bookmarks.some((b) => b.page_number === page), [bookmarks, page]);

  const toggleBookmark = async () => {
    if (!id || !user) return;
    const existing = bookmarks.find((b) => b.page_number === page);
    if (existing) {
      await api(`/api/documents?action=bookmarks&id=${id}&bookmarkId=${existing.id}`, { method: 'DELETE' });
      setBookmarks((prev) => prev.filter((b) => b.id !== existing.id));
    } else {
      const data = await api<{ bookmark: Bookmark }>(`/api/documents?action=bookmarks&id=${id}`, { method: 'POST', body: JSON.stringify({ pageNumber: page, note }) });
      setBookmarks((prev) => [...prev.filter((b) => b.page_number !== page), data.bookmark].sort((a,b)=>a.page_number-b.page_number));
      setNote('');
    }
  };

  const addHighlight = async () => {
    if (!id || !user || !markPos) return;
    const data = await api<{ highlight: Highlight }>(`/api/documents?action=highlights&id=${id}`, {
      method: 'POST',
      body: JSON.stringify({ pageNumber: page, selectedText: markPos.text, rects: markPos.rects, color: '#cfe3d5' }),
    });
    setHighlights((prev) => [...prev, data.highlight]);
    window.getSelection()?.removeAllRanges();
    setMarkPos(null);
  };

  const removeHighlight = async (h: Highlight) => {
    if (!id) return;
    await api(`/api/documents?action=highlights&id=${id}&highlightId=${h.id}`, { method: 'DELETE' });
    setHighlights((prev) => prev.filter((x) => x.id !== h.id));
  };

  const onMouseUp = () => {
    if (!id || !user) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !textLayerRef.current) { setMarkPos(null); return; }
    const text = sel.toString().trim();
    if (!text) { setMarkPos(null); return; }
    const range = sel.getRangeAt(0);
    const containerRect = textLayerRef.current.getBoundingClientRect();
    const rects = Array.from(range.getClientRects()).map((r) => ({
      left: ((r.left - containerRect.left) / containerRect.width) * 100,
      top: ((r.top - containerRect.top) / containerRect.height) * 100,
      width: (r.width / containerRect.width) * 100,
      height: (r.height / containerRect.height) * 100,
    })).filter((r) => r.width > 0 && r.height > 0);
    if (!rects.length) { setMarkPos(null); return; }
    const last = rects[rects.length - 1];
    setMarkPos({ x: last.left + last.width / 2, y: last.top, text: text.slice(0, 500), rects });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); setShowSearch(true); return; }
      if (e.key === 'ArrowRight') setPage((p) => Math.min(pdf?.numPages || p, p + (mode === 'book' ? 2 : 1)));
      if (e.key === 'ArrowLeft') setPage((p) => Math.max(1, p - (mode === 'book' ? 2 : 1)));
      if (e.key === '+' || e.key === '=') setScale((s) => Math.min(2.8, +(s + 0.1).toFixed(2)));
      if (e.key === '-') setScale((s) => Math.max(0.7, +(s - 0.1).toFixed(2)));
      if (e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.metaKey) setFocus((v) => !v);
      if (e.key.toLowerCase() === 'b') void toggleBookmark();
      if (e.key === 'Escape') { setShowSearch(false); setFocus(false); setShowHelp(false); setShowShare(false); setMarkPos(null); }
      if (e.key === '?') setShowHelp(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pdf, mode, isBookmarked, id, user, page]);

  const copyPageLink = async (withPage: boolean) => {
    const base = shareId ? `${window.location.origin}/d/${shareId}/lees` : `${window.location.origin}/app/lees/${id}`;
    const url = withPage ? `${base}?page=${page}` : base;
    await navigator.clipboard.writeText(url);
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  };

  const pageHighlights = highlights.filter((h) => h.page_number === page);

  const back = () => navigate(shareId ? `/d/${shareId}` : '/app');

  if (error) return <main className="reader-error"><p>{error}</p><Button onClick={back}>Terug</Button></main>;

  return (
    <main className={`reader ${focus ? 'focus' : ''} theme-${mode}`}>
      {!focus && (
        <div className="reader-topbar">
          <div className="reader-topbar-inner reader-topbar-compact">
            <div className="left">
              <button className="icon-btn" onClick={back} title="Terug"><Close size={20} /></button>
              <div className="reader-title">
                <span>Blad</span>
                <strong>{title || 'Document laden…'}</strong>
              </div>
            </div>
            <div className="right">
              <span className="reader-page-badge">{pdf ? `Pagina ${page} / ${pdf.numPages}` : 'Laden…'}</span>
            </div>
          </div>
        </div>
      )}

      {showSearch && !focus && (
        <div className="search-bar">
          <input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Zoek in dit document…" onKeyDown={(e) => { if (e.key === 'Enter') goSearch(e.shiftKey ? -1 : 1); if (e.key === 'Escape') setShowSearch(false); }} />
          <span className="search-meta">{searchHits.length ? `${searchIndex + 1} van ${searchHits.length}` : (search ? '0 resultaten' : '')}</span>
          <Button variant="soft" onClick={() => goSearch(-1)}>Vorige</Button>
          <Button variant="soft" onClick={() => goSearch(1)}>Volgende</Button>
        </div>
      )}

      <div className={`reader-shell ${panel && !focus ? '' : 'panel-closed'}`}>
        {panel && !focus && (
          <aside className="reader-side">
            <div className="reader-side-head">
              {(['outline','bookmarks','highlights'] as const).map((t) => (
                <button key={t} className={`side-tab ${panel===t?'active':''}`} onClick={() => setPanel(t)}>{t === 'outline' ? 'Inhoud' : t === 'bookmarks' ? 'Bladwijzers' : 'Markeringen'}</button>
              ))}
            </div>
            {panel === 'outline' && (
              <div className="side-list">
                {outline.length ? outline.map((o, i) => (
                  <button key={i} className="side-item" onClick={() => setPage(o.page)}><span>{o.title}</span><small>p. {o.page}</small></button>
                )) : <p className="side-empty">Geen inhoudsopgave gevonden in deze pdf.</p>}
              </div>
            )}
            {panel === 'bookmarks' && (
              <div className="side-list">
                {id && user && <div className="side-note-add"><input className="note-input" value={note} onChange={(e)=>setNote(e.target.value)} placeholder="Korte notitie (optioneel)" /><Button variant="soft" onClick={() => void toggleBookmark()}>{isBookmarked ? 'Bladwijzer verwijderen' : `Bladwijzer op p. ${page}`}</Button></div>}
                {bookmarks.length ? bookmarks.map((b) => (
                  <button key={b.id} className="side-item" onClick={() => setPage(b.page_number)}><span>Pagina {b.page_number}</span><small>{b.note || 'Geen notitie'}</small></button>
                )) : <p className="side-empty">Nog geen bladwijzers. Druk op B of gebruik de knop.</p>}
              </div>
            )}
            {panel === 'highlights' && (
              <div className="side-list">
                {highlights.length ? highlights.map((h) => (
                  <div key={h.id} className="side-item">
                    <button className="side-item-main" onClick={() => { setPage(h.page_number); setActiveHighlightId(h.id); }}><span>“{h.selected_text.slice(0, 80)}{h.selected_text.length>80?'…':''}”</span><small>p. {h.page_number}</small></button>
                    <button className="icon-btn danger" onClick={() => void removeHighlight(h)} title="Verwijderen">×</button>
                  </div>
                )) : <p className="side-empty">Selecteer tekst in de pdf en klik op “Markeren”. Klik op een markering om te ontmarkeren.</p>}
              </div>
            )}
          </aside>
        )}

        <div className="reader-main">
          <div className={`reader-stage theme-${mode}`}>
            {loading && <div className="loading light">Pdf laden…</div>}
            <div className={`page-wrap ${mode === 'book' ? 'book' : ''}`}>
              <div className="page-container" style={{ position: 'relative' }}>
                <canvas ref={canvasRef} className="reader-page" />
                <div ref={textLayerRef} className="textLayer" onMouseUp={onMouseUp} />
                <div className="highlight-layer">
                  {pageHighlights.map((h) => {
                    let rects: {left:number;top:number;width:number;height:number}[] = [];
                    try { rects = JSON.parse(h.rects_json); } catch { rects = []; }
                    return rects.map((r, i) => (
                      <span
                        key={h.id + i}
                        className={`highlight-rect ${activeHighlightId === h.id ? 'active' : ''}`}
                        style={{ left: `${r.left}%`, top: `${r.top}%`, width: `${r.width}%`, height: `${r.height}%` }}
                        onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setActiveHighlightId((cur) => cur === h.id ? null : h.id); }}
                      />
                    ));
                  })}
                </div>
                {markPos && <button className="mark-btn" style={{ left: `${markPos.x}%`, top: `${markPos.y}%` }} onMouseDown={(e) => e.preventDefault()} onClick={() => void addHighlight()}>Markeren</button>}
                {activeHighlightId && !markPos && (() => {
                  const h = pageHighlights.find((x) => x.id === activeHighlightId);
                  if (!h) return null;
                  let rects: {left:number;top:number;width:number;height:number}[] = [];
                  try { rects = JSON.parse(h.rects_json); } catch { rects = []; }
                  const last = rects[rects.length - 1] || { left: 50, top: 10, width: 0, height: 0 };
                  return <button className="mark-btn danger" style={{ left: `${last.left + last.width / 2}%`, top: `${last.top}%` }} onMouseDown={(e)=>e.preventDefault()} onClick={() => { void removeHighlight(h); setActiveHighlightId(null); }}>Markering verwijderen</button>;
                })()}
              </div>
              {mode === 'book' && pdf && page + 1 <= pdf.numPages && (
                <div className="page-container" style={{ position: 'relative' }}>
                  <canvas ref={canvasRef2} className="reader-page" />
                </div>
              )}
            </div>
          </div>

          {!focus && pdf && (
            <div className="reader-dock-wrap">
              <div className="reader-dock">
                <div className="dock-group">
                  <button className={`icon-btn ${panel ? 'active-mark' : ''}`} onClick={() => setPanel((p) => p ? null : 'outline')} title="Paneel"><Book size={18} /></button>
                  <button className={`icon-btn ${showSearch ? 'active-mark' : ''}`} onClick={() => setShowSearch((v)=>!v)} title="Zoeken"><Search size={18} /></button>
                  {id && user && <button className={`icon-btn ${isBookmarked ? 'active-mark' : ''}`} onClick={() => void toggleBookmark()} title="Bladwijzer">🔖</button>}
                </div>
                <div className="dock-divider" />
                <div className="dock-group dock-pages">
                  <button className="icon-btn" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - (mode==='book'?2:1)))}><ChevronLeft size={20} /></button>
                  <div className="page-indicator compact"><span>Pagina</span><input type="number" min={1} max={pdf.numPages} value={page} onChange={(e) => setPage(Math.min(pdf.numPages, Math.max(1, Number(e.target.value) || 1)))} /><span>van {pdf.numPages}</span></div>
                  <button className="icon-btn" disabled={page >= pdf.numPages} onClick={() => setPage((p) => Math.min(pdf.numPages, p + (mode==='book'?2:1)))}><ChevronRight size={20} /></button>
                </div>
                <div className="dock-divider" />
                <div className="dock-group">
                  <button className="icon-btn" onClick={() => setScale((s) => Math.max(0.7, +(s - 0.1).toFixed(2)))} title="Uitzoomen"><Minus size={18} /></button>
                  <span className="zoom">{Math.round(scale * 100)}%</span>
                  <button className="icon-btn" onClick={() => setScale((s) => Math.min(2.8, +(s + 0.1).toFixed(2)))} title="Inzoomen"><Plus size={18} /></button>
                </div>
                <div className="dock-divider" />
                <div className="dock-group mode-switch dock-modes">
                  {([['white','Helder'],['warm','Warm'],['night','Nacht'],['book','Boek']] as [Mode,string][]).map(([m,label]) => (
                    <button key={m} className={mode===m?'active':''} onClick={() => setMode(m)}>{label}</button>
                  ))}
                </div>
                <div className="dock-divider" />
                <div className="dock-group">
                  <a className="icon-btn" href={pageUrl} download title="Downloaden"><Download size={18} /></a>
                  <button className="share-pill" onClick={() => { setShowShare(true); setCopied(false); }}><Share size={16} /> Delen</button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {focus && <button className="focus-exit" onClick={() => setFocus(false)}>Focusmodus · Esc om te sluiten</button>}

      {showShare && (
        <Modal title="Deel dit document" onClose={() => setShowShare(false)}>
          <p className="muted">Kopieer een link naar het document of naar de huidige pagina.</p>
          <div className="share-link">
            <div><span>Documentlink</span><code>{shareId ? `${window.location.origin}/d/${shareId}/lees` : `${window.location.origin}/app/lees/${id}`}</code></div>
            <Button variant="soft" onClick={() => void copyPageLink(false)}>{copied ? 'Gekopieerd' : 'Kopieer'}</Button>
          </div>
          <div className="share-link">
            <div><span>Link naar pagina {page}</span><code>{(shareId ? `${window.location.origin}/d/${shareId}/lees` : `${window.location.origin}/app/lees/${id}`)}?page=${page}</code></div>
            <Button variant="soft" onClick={() => void copyPageLink(true)}><Link size={16} /> Kopieer paginalink</Button>
          </div>
        </Modal>
      )}

      {showHelp && (
        <Modal title="Sneltoetsen" onClose={() => setShowHelp(false)}>
          <div className="shortcuts">
            {[['← / →','Vorige / volgende pagina'],['+ / -','In- / uitzoomen'],['F','Focusmodus aan/uit'],['B','Bladwijzer op huidige pagina'],['Ctrl/Cmd + F','Zoeken in pdf'],['Esc','Sluiten / focus uit'],['?','Deze hulp']].map(([k,v]) => (
              <div key={k} className="shortcut-row"><kbd>{k}</kbd><span>{v}</span></div>
            ))}
          </div>
        </Modal>
      )}
    </main>
  );
}
