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
  await db`ALTER TABLE documents ADD COLUMN IF NOT EXISTS cover_blob_url TEXT`;
  await db`ALTER TABLE documents ADD COLUMN IF NOT EXISTS cover_blob_pathname TEXT`;
  await db`ALTER TABLE documents ADD COLUMN IF NOT EXISTS cover_type TEXT NOT NULL DEFAULT 'none'`;
  await db`ALTER TABLE documents ADD COLUMN IF NOT EXISTS page_count INTEGER`;

  await db`ALTER TABLE users ADD COLUMN IF NOT EXISTS last_read_date DATE`;
  await db`ALTER TABLE users ADD COLUMN IF NOT EXISTS current_streak INTEGER NOT NULL DEFAULT 0`;
  await db`ALTER TABLE users ADD COLUMN IF NOT EXISTS longest_streak INTEGER NOT NULL DEFAULT 0`;

  await db`
    CREATE TABLE IF NOT EXISTS bookmarks (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      page_number INTEGER NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE (document_id, user_id, page_number)
    );
  `;
  await db`
    CREATE TABLE IF NOT EXISTS highlights (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      page_number INTEGER NOT NULL,
      selected_text TEXT NOT NULL DEFAULT '',
      rects_json TEXT NOT NULL DEFAULT '[]',
      color TEXT NOT NULL DEFAULT '#cfe3d5',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `;
  await db`
    CREATE TABLE IF NOT EXISTS shelves (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `;
  await db`
    CREATE TABLE IF NOT EXISTS shelf_documents (
      shelf_id UUID NOT NULL REFERENCES shelves(id) ON DELETE CASCADE,
      document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      added_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (shelf_id, document_id)
    );
  `;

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
