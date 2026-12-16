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
  size_bytes: number;
  visibility: 'private' | 'public';
  share_id: string;
  last_page: number;
  created_at: string;
  updated_at: string;
  progress_page?: number | null;
  shared_with_me?: boolean;
};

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
