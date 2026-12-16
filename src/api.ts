export type User = { id: string; name: string; email: string };
export type Document = {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  category: string;
  author: string;
  blob_url: string;
  blob_pathname: string;
  cover_blob_url?: string | null;
  cover_blob_pathname?: string | null;
  cover_type?: 'auto' | 'custom' | 'none';
  page_count?: number | null;
  size_bytes: number;
  visibility: 'private' | 'public';
  share_id: string;
  last_page: number;
  created_at: string;
  updated_at: string;
  progress_page?: number | null;
  shared_with_me?: boolean;
};
export type Shelf = { id: string; name: string; created_at: string };
export type ShelfItem = { shelf_id: string; document_id: string };
export type Bookmark = { id: string; page_number: number; note: string; created_at: string };
export type Highlight = { id: string; page_number: number; selected_text: string; rects_json: string; color: string; created_at: string };
export type Streak = { current_streak: number; longest_streak: number; last_read_date: string | null };

export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
    ...options,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error((data as { error?: string }).error || 'Er ging iets mis.');
  return data as T;
}

export function formatBytes(bytes: number) {
  if (!bytes) return '—';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} kB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDate(value: string) {
  return new Date(value).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function estimateMinutesLeft(pageCount?: number | null, progressPage?: number | null) {
  if (!pageCount || pageCount < 1) return null;
  const left = Math.max(pageCount - (progressPage || 1) + 1, 0);
  if (left === 0) return 0;
  return Math.max(1, Math.round((left * 2))); // ~2 min/page rough
}
