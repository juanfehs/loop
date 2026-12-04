import { db, type Settings } from './db';
import { decryptText, encryptText, isEncryptedFile } from './crypto';
import { exportAll, importAll, parseExport, stamp } from './dataio';
import { getFile, putFile, type Repo } from './github';

export async function getToken(s: Settings, tokenPassphrase?: string): Promise<string | undefined> {
  if (s.backup.tokenPlain) return s.backup.tokenPlain;
  if (s.backup.tokenEnc && tokenPassphrase)
    return decryptText(JSON.parse(s.backup.tokenEnc), tokenPassphrase);
  return undefined;
}

export async function repoFrom(s: Settings, tokenPassphrase?: string): Promise<Repo> {
  const token = await getToken(s, tokenPassphrase);
  if (!s.backup.owner || !token) throw new Error('Configura usuario y token de GitHub primero.');
  return { owner: s.backup.owner, repo: s.backup.repo || 'loop-data', token };
}

/** Exporta, cifra y sube a backups/AAAA-MM-DD_HHmm.json.enc y backups/latest.json.enc. */
export async function backupToGitHub(s: Settings, passphrase: string, tokenPassphrase?: string) {
  const ts = Date.now();
  let bytes = 0;
  const path = `backups/${stamp(new Date(ts))}.json.enc`;
  try {
    const r = await repoFrom(s, tokenPassphrase);
    const data = await exportAll({ includePhotos: s.backup.includePhotos });
    const enc = JSON.stringify(await encryptText(JSON.stringify(data), passphrase));
    bytes = enc.length;
    await putFile(r, path, enc, `Respaldo ${stamp(new Date(ts))}`);
    await putFile(r, 'backups/latest.json.enc', enc, `Respaldo ${stamp(new Date(ts))} (último)`);
    await db.backups.add({ ts, target: 'github', bytes, result: 'ok', path });
    await db.settings.update('main', { lastBackupAt: ts });
    return { path, bytes };
  } catch (e) {
    await db.backups.add({
      ts,
      target: 'github',
      bytes,
      result: 'error',
      message: (e as Error).message,
      path,
    });
    throw e;
  }
}

/** Descarga y descifra un respaldo; valida antes de tocar los datos. */
export async function fetchBackup(s: Settings, path: string, passphrase: string, tokenPassphrase?: string) {
  const r = await repoFrom(s, tokenPassphrase);
  const raw = await getFile(r, path);
  return decryptExport(raw, passphrase);
}

export async function decryptExport(raw: string, passphrase: string) {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('El archivo no es JSON.');
  }
  if (isEncryptedFile(parsed)) return parseExport(JSON.parse(await decryptText(parsed, passphrase)));
  return parseExport(parsed);
}

export { importAll };
