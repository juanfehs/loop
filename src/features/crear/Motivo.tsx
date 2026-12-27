import { WHY_NAMES, WHYS, type Answers } from '../../builder/answers';

export interface Motive {
  why: string[];
  whyText: string;
}

/** Why they train: some to choose from and, if they want, their own words. */
export function MotiveForm({ value, onChange }: { value: Motive; onChange: (m: Motive) => void }) {
  const has = (w: Answers['why'][number]) => value.why.includes(w);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Motivos">
        {WHYS.map((w) => (
          <button
            key={w}
            className="chip"
            aria-pressed={has(w)}
            onClick={() =>
              onChange({ ...value, why: has(w) ? value.why.filter((x) => x !== w) : [...value.why, w] })
            }
          >
            {WHY_NAMES[w]}
          </button>
        ))}
      </div>
      <div>
        <label htmlFor="motive-text" className="label">
          Con tus palabras
        </label>
        <input
          id="motive-text"
          className="field"
          placeholder="Opcional"
          maxLength={120}
          value={value.whyText}
          onChange={(e) => onChange({ ...value, whyText: e.target.value })}
        />
      </div>
    </div>
  );
}
