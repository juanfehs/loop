/**
 * Respaldo en un repositorio privado de GitHub con la API REST de contenidos.
 * El token nunca se registra en consola ni sale en mensajes de error.
 */
import { toB64 } from './crypto';

const API = 'https://api.github.com';

export interface Repo {
  owner: string;
  repo: string;
  token: string;
}

export class GitHubError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'GitHubError';
  }
}

function explain(status: number): string {
  if (status === 401) return 'GitHub rechazó el token (401). Revisa que esté bien copiado y no haya vencido.';
  if (status === 403)
    return 'El token no tiene permiso (403). Debe tener "Contents: Read and write" sobre el repositorio.';
  if (status === 404)
    return 'No se encontró el repositorio o el archivo (404). Revisa usuario, nombre del repositorio y que el token tenga acceso a él.';
  if (status === 409 || status === 422) return `GitHub no aceptó el archivo (${status}). Intenta de nuevo.`;
  return `Error de GitHub (${status}).`;
}

async function gh(r: Repo, path: string, init: RequestInit = {}, accept = 'application/vnd.github+json') {
  let res: Response;
  try {
    res = await fetch(`${API}/repos/${encodeURIComponent(r.owner)}/${encodeURIComponent(r.repo)}${path}`, {
      ...init,
      headers: {
        Accept: accept,
        Authorization: `Bearer ${r.token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
      cache: 'no-store',
    });
  } catch {
    throw new GitHubError(0, 'Sin conexión con GitHub. Revisa tu internet.');
  }
  if (!res.ok) throw new GitHubError(res.status, explain(res.status));
  return res;
}

const encPath = (p: string) => p.split('/').map(encodeURIComponent).join('/');

async function shaOf(r: Repo, path: string): Promise<string | undefined> {
  try {
    const res = await gh(r, `/contents/${encPath(path)}`);
    const j = (await res.json()) as { sha?: string };
    return j.sha;
  } catch (e) {
    if (e instanceof GitHubError && e.status === 404) return undefined;
    throw e;
  }
}

export async function putFile(r: Repo, path: string, text: string, message: string) {
  const sha = await shaOf(r, path);
  const body = JSON.stringify({
    message,
    content: toB64(new TextEncoder().encode(text)),
    ...(sha ? { sha } : {}),
  });
  await gh(r, `/contents/${encPath(path)}`, { method: 'PUT', body });
}

export async function checkRepo(r: Repo): Promise<{ private: boolean }> {
  const res = await gh(r, '');
  const j = (await res.json()) as { private?: boolean };
  return { private: !!j.private };
}

export interface RemoteBackup {
  name: string;
  path: string;
  size: number;
}

export async function listBackups(r: Repo): Promise<RemoteBackup[]> {
  try {
    const res = await gh(r, '/contents/backups');
    const j = (await res.json()) as { name: string; path: string; size: number; type: string }[];
    return j
      .filter((f) => f.type === 'file' && f.name.endsWith('.json.enc'))
      .sort((a, b) =>
        a.name === 'latest.json.enc' ? -1 : b.name === 'latest.json.enc' ? 1 : b.name.localeCompare(a.name),
      );
  } catch (e) {
    if (e instanceof GitHubError && e.status === 404) return [];
    throw e;
  }
}

export async function getFile(r: Repo, path: string): Promise<string> {
  // "raw" devuelve el contenido directo, también para archivos de más de 1 MB.
  const res = await gh(r, `/contents/${encPath(path)}`, {}, 'application/vnd.github.raw+json');
  return res.text();
}
