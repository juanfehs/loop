/**
 * Every combination of answers, one part per process (about a minute with four):
 *   for i in 0 1 2 3; do npx vite-node scripts/everyone.ts $i 4 & done; wait
 */
import { readFileSync } from 'node:fs';
import {
  AREAS,
  EXTRAS,
  GOALS,
  LEVELS,
  MINUTES,
  PLACES,
  SKILLS,
  STYLES,
  type Answers,
} from '../src/builder/answers';
import { buildProgram } from '../src/builder/build';
import { MACHINES, problems, rng, someone } from '../src/builder/people';
import { parseProgram } from '../src/data/userProgram';

const [part, parts] = process.argv.slice(2).map(Number);
const template = parseProgram(JSON.parse(readFileSync('public/programa_plantilla.json', 'utf8')));
const found = new Map<string, { n: number; a: Answers }>();
let done = 0;
let i = 0;
const DAYS = [
  [2, 5],
  [1, 3, 5],
  [1, 2, 4, 5],
  [1, 2, 3, 5, 6],
  [1, 2, 3, 4, 5, 6],
];

function check(make: () => Answers) {
  if (i++ % parts !== part) return;
  const a = make();
  let list: string[];
  try {
    list = problems(a, buildProgram(a, template, '2027-01-06', MACHINES));
  } catch (e) {
    list = [`crash ${(e as Error).message.slice(0, 80)}`];
  }
  for (const x of list) {
    const k = x.replace(/[\d.]+/g, '#');
    const old = found.get(k);
    found.set(k, { n: (old?.n ?? 0) + 1, a: old?.a ?? a });
  }
  done++;
}
const r = rng(7 + part);
const extras = [[], [...EXTRAS]] as Answers['extras'][];
// 1. The whole grid of the questions that shape the week, with the rest at random.
for (const style of STYLES)
  for (const skill of style === 'calistenia' ? [undefined, ...SKILLS] : [undefined])
    for (const goal of GOALS)
      for (const level of LEVELS)
        for (const weekdays of DAYS)
          for (const minutes of MINUTES)
            for (const place of PLACES)
              for (const extra of skill ? [extras[1]] : extras)
                for (const health of [[], ['articular']] as Answers['health'][])
                  check(() =>
                    someone(r, {
                      style,
                      skill,
                      goal,
                      level,
                      weekdays,
                      minutes,
                      place,
                      extras: extra,
                      health,
                    }),
                  );
// 2. Every set of areas to look after or get back to.
for (let m = 0; m < 1 << AREAS.length; m++) {
  const areas = AREAS.filter((_, k) => m & (1 << k));
  check(() => someone(r, { avoid: areas, recover: [] }));
  check(() => someone(r, { avoid: [], recover: areas, cleared: true }));
}
console.log(`part ${part}: ${done} routines, ${found.size} kinds of problem`);
for (const [k, { n, a }] of [...found].sort((x, y) => y[1].n - x[1].n).slice(0, 12))
  console.log(`  ${n}× ${k}\n     ${JSON.stringify(a)}`);
if (found.size) process.exitCode = 1;
