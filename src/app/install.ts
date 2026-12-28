import { useSyncExternalStore } from 'react';

/** Donde está publicada: lo que se comparte, también al abrirla desde otro lado. */
export const APP_URL = 'https://juanfehs.github.io/loop/';

export function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function isIOS() {
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export const isAndroid = () => /Android/.test(navigator.userAgent);

/** El navegador de dentro de Instagram, Facebook y parecidos no puede instalar nada. */
export const isInApp = (ua = navigator.userAgent) =>
  /; wv\)|FBAN|FBAV|Instagram|Line\/|MicroMessenger|musical_ly|TikTok|Snapchat/.test(ua);

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let event: InstallEvent | null = null;
let installed = false;
let state: 'no' | 'ready' | 'installed' = 'no';
const listeners = new Set<() => void>();
const changed = () => {
  state = installed ? 'installed' : event ? 'ready' : 'no';
  listeners.forEach((f) => f());
};

/** Chrome avisa una sola vez, a veces antes de que React pinte: se escucha desde el arranque. */
export function listenInstall() {
  window.addEventListener('beforeinstallprompt', (e) => {
    if (!isAndroid()) return;
    e.preventDefault();
    event = e as InstallEvent;
    changed();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    event = null;
    changed();
  });
}

export function useInstall() {
  return useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => state,
  );
}

/** Abre el aviso del sistema. Solo sirve una vez: después quedan las instrucciones. */
export async function promptInstall() {
  const e = event;
  if (!e) return;
  event = null;
  await e.prompt();
  await e.userChoice;
  changed();
}

export async function copyLink(): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(APP_URL);
    return true;
  } catch {
    return false;
  }
}
