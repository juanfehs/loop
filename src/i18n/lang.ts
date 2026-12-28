import { setDictionary, type Lang } from './t';

const KEY = 'loop.lang';

const read = (): Lang | null => {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'es' || v === 'en' ? v : null;
  } catch {
    return null;
  }
};

/** Quien ya usaba Loop lo sigue viendo en español hasta que elija otra cosa. */
async function usedBefore() {
  try {
    return (await indexedDB.databases()).some((d) => d.name === 'loop');
  } catch {
    return true;
  }
}

/** El idioma elegido o, la primera vez, el del teléfono. */
async function pick(): Promise<Lang> {
  const saved = read();
  if (saved) return saved;
  return (await usedBefore()) || /^es\b/i.test(navigator.language) ? 'es' : 'en';
}

/** Antes de cargar la app: sus textos se leen una sola vez, al empezar. */
export async function prepareLanguage() {
  const chosen = read();
  const lang = await pick();
  document.documentElement.lang = lang === 'en' ? 'en' : 'es-CO';
  if (lang === 'en') document.title = 'Loop – Your training';
  // En español solo hace falta si alguna vez se usó en inglés: para leer lo que quedó escrito así.
  if (lang === 'en' || chosen) setDictionary(lang, (await import('./en.json')).default);
  save(lang, chosen);
}

function save(lang: Lang, chosen: Lang | null) {
  if (chosen || lang === 'es') return;
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // Sin almacenamiento se vuelve a elegir al abrir.
  }
}

/** Cambia el idioma y vuelve a abrir la app. No toca los datos. */
export function changeLanguage(lang: Lang) {
  localStorage.setItem(KEY, lang);
  location.reload();
}
