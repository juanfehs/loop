import { startBlock } from '../data/block';
import { db, defaultSettings, type Settings } from '../data/db';
import type { Program } from '../data/programSchema';
import { saveUserFile } from '../data/userProgram';
import type { Answers } from './answers';
import { sportsIn, type BuildResult } from './build';

/** Answers that are settings of the person, not part of the routine. */
export interface About {
  name?: string;
  /** Kept on the phone. Nothing sends it. */
  email?: string;
  creatine: boolean;
  /** The sports they already have in Loop and their days, the main one first. */
  sports?: Answers['moreSports'];
  motive?: Settings['motive'];
  /** Every machine they added, the ones this routine does not use too. */
  machines?: Settings['machines'];
}

function settingsOf(r: BuildResult, a: Answers, about: About): Partial<Settings> {
  const teen = a.age === 'joven';
  return {
    startDate: r.program.meta.defaultStartDate,
    sportName: a.sport?.name.trim() ?? '',
    moreSports: sportsIn(a)
      .slice(1)
      .map((s) => s.name),
    noCreatine: !about.creatine || teen || undefined,
    ...(about.name?.trim() ? { name: about.name.trim() } : {}),
    // Both can be cleared in the form, so an empty one is saved too.
    ...(about.email !== undefined ? { email: about.email.trim() || undefined } : {}),
    ...(about.motive?.why.length || about.motive?.whyText.trim() ? { motive: about.motive } : {}),
    ...(about.machines?.length ? { machines: about.machines } : {}),
    ...(a.weightKg && !teen ? { targetWeightKg: a.weightKg } : {}),
  };
}

/** First routine, on the welcome screen. */
export async function saveFirstRoutine(r: BuildResult, a: Answers, about: About) {
  await saveUserFile('program', r.program, 'creador');
  await db.settings.put({
    ...defaultSettings(r.program.meta.defaultStartDate),
    onboarded: true,
    ...settingsOf(r, a, about),
  });
  try {
    await navigator.storage?.persist?.();
  } catch {
    /* not supported */
  }
}

/** Another routine for someone who already uses Loop: what they trained is filed, never deleted. */
export async function saveNextRoutine(r: BuildResult, a: Answers, about: About, current: Program) {
  const { targetWeightKg: _, ...patch } = settingsOf(r, a, about);
  await startBlock(r.program, current, patch);
}
