import { neon } from '@neondatabase/serverless';

let initialized = false;

export function sql() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is niet ingesteld');
  const client = neon(url);
  return client;
}

export async function ensureDb() {
  if (initialized) return;
  const db = sql();
  await db`
    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `;
  await db`
    CREATE TABLE IF NOT EXISTS documents (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      blob_url TEXT NOT NULL,
      blob_pathname TEXT NOT NULL,
      size_bytes BIGINT NOT NULL DEFAULT 0,
      visibility TEXT NOT NULL DEFAULT 'private',
      share_id TEXT NOT NULL UNIQUE,
      last_page INTEGER NOT NULL DEFAULT 1,
      page_count INTEGER,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `;
  await db`ALTER TABLE documents ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT ''`;
  await db`ALTER TABLE documents ADD COLUMN IF NOT EXISTS author TEXT NOT NULL DEFAULT ''`;
  await db`
    CREATE TABLE IF NOT EXISTS document_access (
      document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (document_id, user_id)
    );
  `;
  await db`
    CREATE TABLE IF NOT EXISTS reading_progress (
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      last_page INTEGER NOT NULL DEFAULT 1,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (user_id, document_id)
    );
  `;
  initialized = true;
}
