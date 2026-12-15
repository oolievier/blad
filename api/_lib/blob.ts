import { put, del } from '@vercel/blob';

export async function uploadPdf(file: File, ownerId: string) {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const pathname = `${ownerId}/${Date.now()}-${safeName}`;
  const blob = await put(pathname, file, {
    access: 'private',
    contentType: 'application/pdf',
  });
  return { url: blob.url, pathname: blob.pathname };
}

export async function deletePdf(pathname: string) {
  try {
    await del(pathname);
  } catch {
    // bestand kan al weg zijn; metadata wordt toch verwijderd
  }
}
