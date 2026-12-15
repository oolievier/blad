import { del } from '@vercel/blob';

export async function deletePdf(pathname: string) {
  try {
    await del(pathname);
  } catch {
    // bestand kan al weg zijn; metadata wordt toch verwijderd
  }
}
