import { changeLanguage } from '../i18n/lang';
import { language, type Lang } from '../i18n/t';

/** Cada idioma con su propio nombre: quien no lee el otro encuentra el suyo. */
const NAMES: [Lang, string][] = [
  ['es', 'Espa\u00f1ol'],
  ['en', 'English'],
];

export function LanguagePicker({ disabled }: { disabled?: boolean }) {
  return (
    <div className="flex gap-2" role="radiogroup" aria-label="Idioma / Language">
      {NAMES.map(([l, name]) => (
        <button
          key={l}
          lang={l}
          role="radio"
          aria-checked={language() === l}
          className="chip flex-1"
          disabled={disabled}
          onClick={() => language() !== l && changeLanguage(l)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
