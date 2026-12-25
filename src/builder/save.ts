import { db, defaultSettings } from '../data/db';
import { patchSettings } from '../data/repo';
import { saveUserFile } from '../data/userProgram';
import type { Answers } from './answers';
import type { BuildResult } from './build';

/**
 * Saves a built routine as the person's program. `saveUserFile` takes a safety copy first when a
 * program was already there. The week plan comes from the routine, so a week saved by hand for the
 * old program is cleared.
 */
export async function saveBuiltRoutine(r: BuildResult, a: Answers, firstTime: boolean) {
  await saveUserFile('program', r.program, 'creador');
  const start = r.program.meta.defaultStartDate;
  const sportName = a.sport?.name.trim() ?? '';
  if (firstTime) {
    const s = defaultSettings(start);
    s.onboarded = true;
    s.sportName = sportName;
    await db.settings.put(s);
    try {
      await navigator.storage?.persist?.();
    } catch {
      /* not supported */
    }
  } else {
    await patchSettings({ schedule: undefined, startDate: start, sportName });
  }
}
