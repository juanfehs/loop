import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { programSchema } from './programSchema';
import { db, defaultSettings } from './db';
import { decryptText, encryptText, fromB64, toB64, WrongPassphraseError } from './crypto';
import { csvFor, exportAll, importAll, parseExport, toCsv } from './dataio';
import { backupToGitHub, decryptExport } from './backup';
import { clearDemo, hasRealData, loadDemo } from './demo';

const program = programSchema.parse(
  JSON.parse(readFileSync(new URL('../../public/programa_plantilla.json', import.meta.url), 'utf8')),
);
const FAST = 1000; // iteraciones reducidas solo para pruebas rápidas; la app usa 600 000

async function seed() {
  await db.settings.put({
    ...defaultSettings('2026-10-26'),
    onboarded: true,
    backup: { owner: 'yo', repo: 'loop-data', tokenPlain: 'github_pat_SECRETO', includePhotos: false },
  });
  const sid = await db.sessions.add({
    date: '2026-11-02',
    week: 2,
    day: 'A',
    status: 'done',
    startedAt: 1,
    endedAt: 2,
    rpe: 8,
    substitutions: { 3: 'press_banca' },
  });
  await db.sets.bulkAdd([
    {
      sessionId: sid,
      date: '2026-11-02',
      week: 2,
      exerciseId: 'back_squat',
      rowIndex: 0,
      setIndex: 0,
      role: 'straight',
      kg: 100,
      reps: 8,
      rir: 2,
      ts: 3,
      e1rm: 133.3,
      targetRir: [2, 3],
    },
    {
      sessionId: sid,
      date: '2026-11-02',
      week: 2,
      exerciseId: 'back_squat',
      rowIndex: 0,
      setIndex: 1,
      role: 'straight',
      kg: 100,
      reps: null,
      rir: null,
      ts: 4,
      e1rm: null,
    },
  ]);
  await db.dailyLogs.bulkPut([
    { date: '2026-11-02', weightKg: 82.6, waterEvents: [{ ts: 5, ml: 500 }], sleepH: 7.5, creatine: true },
    { date: '2026-11-03', weightKg: 82.4, fatPct: 12, fatMethod: 'espejo', waistCm: 81.2 },
  ]);
  const fid = await db.foods.add({
    name: 'Arepa, "con queso"; grande',
    portion: '1 und',
    proteinG: 9,
    source: 'propio',
    createdAt: 6,
    favorite: true,
  });
  await db.foodEntries.add({
    date: '2026-11-02',
    ts: 7,
    foodId: fid,
    text: 'Arepa',
    qty: 1.5,
    proteinG: 13.5,
  });
  await db.checkins.put({
    date: '2026-11-02',
    answers: {
      sleepH: 7.5,
      sleepQuality: 4,
      soreness: 2,
      stress: 2,
      motivation: 4,
      knee: 1,
      lowBack: 0,
      hardSparringYesterday: false,
    },
    score: 82,
    color: 'verde',
    recommendation: 'x',
    ts: 8,
  });
  await db.kickboxing.add({ date: '2026-11-03', minutes: 75, rpe: 7, sparring: true, srpe: 525 });
  await db.calendarAdjustments.add({ kind: 'pause', monday: '2026-11-09', createdAt: 9 } as never);
  await db.loadAdjustments.add({
    exerciseId: 'press_inclinado',
    fromWeek: 2,
    toWeek: 4,
    deltaKg: 2.5,
    reason: 'r',
    createdAt: 10,
  } as never);
  await db.suggestions.add({
    kind: 'increase',
    status: 'aceptada',
    week: 2,
    text: 't',
    detail: 'd',
    createdAt: 11,
  });
  await db.photos.add({
    date: '2026-11-02',
    pose: 'frente',
    blob: new Blob([new Uint8Array([1, 2, 3, 250])], { type: 'image/jpeg' }),
  });
}

const strip = (f: Awaited<ReturnType<typeof exportAll>>) => ({ ...f, exportedAt: '' });

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('cifrado', () => {
  it('base64 ida y vuelta, incluso con bytes altos y archivos grandes', () => {
    const b = new Uint8Array(100_000).map((_, i) => (i * 7) % 256);
    expect(fromB64(toB64(b))).toEqual(b);
  });

  it('cifra y descifra con la misma frase; formato { v, kdf, salt, iv, ciphertext }', async () => {
    const f = await encryptText('hola, mundo – ñ', 'frase larga', FAST);
    expect(Object.keys(f).sort()).toEqual(['ciphertext', 'iv', 'kdf', 'salt', 'v']);
    expect(fromB64(f.salt)).toHaveLength(16);
    expect(fromB64(f.iv)).toHaveLength(12);
    expect(f.kdf).toEqual({ name: 'PBKDF2', hash: 'SHA-256', iterations: FAST });
    expect(await decryptText(f, 'frase larga')).toBe('hola, mundo – ñ');
  });

  it('usa 600 000 iteraciones por defecto', async () => {
    const f = await encryptText('x', 'p');
    expect(f.kdf.iterations).toBe(600_000);
  }, 20_000);

  it('frase errada falla limpio con un error claro', async () => {
    const f = await encryptText('secreto', 'correcta', FAST);
    await expect(decryptText(f, 'otra')).rejects.toBeInstanceOf(WrongPassphraseError);
  });

  it('sal e IV distintos en cada cifrado', async () => {
    const a = await encryptText('x', 'p', FAST);
    const b = await encryptText('x', 'p', FAST);
    expect(a.salt).not.toBe(b.salt);
    expect(a.iv).not.toBe(b.iv);
  });
});

describe('exportar e importar', () => {
  it('la exportación nunca incluye el token ni el usuario de GitHub', async () => {
    await seed();
    const f = await exportAll({ includePhotos: true });
    const text = JSON.stringify(f);
    expect(text).not.toContain('github_pat_SECRETO');
    expect(f.tables.settings?.[0]).not.toHaveProperty('backup.owner');
  });

  it('ida y vuelta respaldo → restauración deja los datos idénticos (prueba profunda)', async () => {
    await seed();
    const before = await exportAll({ includePhotos: true });
    const enc = JSON.stringify(await encryptText(JSON.stringify(before), 'mi frase', FAST));
    await db.delete();
    await db.open();
    // dispositivo nuevo con su propio token
    await db.settings.put({
      ...defaultSettings('2027-01-18'),
      backup: { owner: 'yo', repo: 'loop-data', tokenPlain: 'TOKEN_NUEVO', includePhotos: false },
    });
    const restored = await decryptExport(enc, 'mi frase');
    await importAll(restored, 'replace');
    const after = await exportAll({ includePhotos: true });
    expect(strip(after)).toEqual(strip(before));
    // el token del dispositivo se conserva
    expect((await db.settings.get('main'))?.backup.tokenPlain).toBe('TOKEN_NUEVO');
    const photo = (await db.photos.toArray())[0];
    expect(new Uint8Array(await photo.blob.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 250]));
  });

  it('frase errada al restaurar no toca los datos', async () => {
    await seed();
    const enc = JSON.stringify(
      await encryptText(JSON.stringify(await exportAll({ includePhotos: false })), 'buena', FAST),
    );
    const n = await db.sets.count();
    await expect(decryptExport(enc, 'mala')).rejects.toThrow(/frase/);
    expect(await db.sets.count()).toBe(n);
  });

  it('fusionar agrega sin borrar lo existente', async () => {
    await seed();
    const f = await exportAll({ includePhotos: false });
    await db.dailyLogs.clear();
    await db.dailyLogs.put({ date: '2026-12-01', weightKg: 83 });
    await importAll(f, 'merge');
    expect((await db.dailyLogs.toArray()).map((d) => d.date)).toEqual([
      '2026-11-02',
      '2026-11-03',
      '2026-12-01',
    ]);
  });

  it('Zod rechaza archivos inválidos con un mensaje claro', () => {
    expect(() => parseExport({ schema: 'otra' })).toThrow(/no es una exportación válida/);
    expect(() =>
      parseExport({
        schema: 'loop.export/1',
        exportedAt: '',
        app: '',
        includesPhotos: false,
        tables: { dailyLogs: [{ date: '2-11-2026' }] },
      }),
    ).toThrow(/dailyLogs/);
  });

  it('CSV escapa comillas, comas y punto y coma', async () => {
    await seed();
    expect(toCsv([{ a: 'x, "y"', b: 1 }], ['a', 'b'])).toBe('a,b\r\n"x, ""y""",1\r\n');
    const diario = await csvFor('diario');
    expect(diario.split('\r\n')[0]).toBe(
      'date,weightKg,fatPct,fatMethod,waistCm,armCm,waterMl,sleepH,sleepQuality,creatine,readiness',
    );
    expect(diario).toContain('2026-11-02,82.6,,,,,500,7.5,,true,82');
    expect((await csvFor('series')).split('\r\n')).toHaveLength(4);
  });
});

describe('respaldo en GitHub', () => {
  it('sube el archivo con fecha y latest.json.enc, cifrados, sin el token en el contenido', async () => {
    await seed();
    const calls: { url: string; init?: RequestInit }[] = [];
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      if (!init?.method) return new Response('{}', { status: 404 });
      return new Response('{}', { status: 201 });
    });
    vi.stubGlobal('fetch', fetchMock);
    const s = (await db.settings.get('main'))!;
    const r = await backupToGitHub(s, 'frase');
    vi.unstubAllGlobals();
    const puts = calls.filter((c) => c.init?.method === 'PUT');
    expect(puts.map((p) => p.url)).toEqual([
      expect.stringMatching(
        /^https:\/\/api\.github\.com\/repos\/yo\/loop-data\/contents\/backups\/\d{4}-\d{2}-\d{2}_\d{4}\.json\.enc$/,
      ),
      'https://api.github.com/repos/yo/loop-data/contents/backups/latest.json.enc',
    ]);
    const body = JSON.parse(String(puts[0].init!.body)) as { content: string };
    const file = new TextDecoder().decode(fromB64(body.content));
    expect(file).not.toContain('github_pat_SECRETO');
    expect(file).not.toContain('82.6');
    expect(JSON.parse(file)).toHaveProperty('ciphertext');
    expect(r.path).toMatch(/^backups\//);
    expect((await db.backups.toArray())[0].result).toBe('ok');
  }, 20_000);
});

describe('demo', () => {
  it('genera 6 semanas y los días de esta, marcadas como demo y se borra sin tocar datos reales', async () => {
    await db.settings.put({ ...defaultSettings('2026-10-26'), onboarded: true });
    await db.dailyLogs.put({ date: '2026-11-20', weightKg: 90 });
    await loadDemo(program, '2026-12-03');
    const sessions = await db.sessions.toArray();
    expect(sessions.length).toBe(20);
    // Llega hasta ayer (jueves 3 de diciembre: lunes y miércoles de esta semana incluidos).
    expect((await db.checkins.orderBy('date').last())!.date).toBe('2026-12-02');
    expect(sessions.every((s) => s.demo === 1)).toBe(true);
    expect(await db.sets.where('demo').equals(1).count()).toBeGreaterThan(300);
    const prot = await db.foodEntries.toArray();
    const byDay = new Map<string, number>();
    for (const e of prot) byDay.set(e.date, (byDay.get(e.date) ?? 0) + e.proteinG);
    for (const v of byDay.values()) expect(v).toBeGreaterThanOrEqual(128);
    expect((await db.dailyLogs.get('2026-11-20'))?.weightKg).toBe(90);
    expect(await hasRealData()).toBe(true);
    await clearDemo();
    expect(await db.sessions.count()).toBe(0);
    expect(await db.sets.count()).toBe(0);
    expect(await db.dailyLogs.count()).toBe(1);
  });
});
