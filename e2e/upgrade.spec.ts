import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type Page } from '@playwright/test';
import { exampleRows, V3 } from '../src/data/fixtures/device';

/**
 * Opening Loop on a phone that already has data from 0.16: first a copy, then the update, and every row
 * stays the same. Runs on WebKit in CI, the engine of the iPhone.
 *
 * It needs a profile on disk: WebKit cannot store photos (blobs) in the temporary contexts Playwright
 * uses by default, and the write never ends. An empty path makes Playwright create and delete the folder.
 */
const test = base.extend({
  context: async ({ playwright, browserName, contextOptions, launchOptions, baseURL }, run, info) => {
    const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, locale, timezoneId } =
      info.project.use;
    const context = await playwright[browserName].launchPersistentContext('', {
      ...launchOptions,
      ...contextOptions,
      ...{ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, locale, timezoneId, baseURL },
    });
    await run(context);
    await context.close();
  },
});

const rows = exampleRows();
rows.photos = rows.photos.map(({ blob: _, ...p }) => p);
rows.files = []; // the example program is not a real one: the app uses the template

/** Creates the database as 0.16 left it, from a page of the same site that does not open the app. */
async function phoneWithV3(page: Page) {
  await page.goto('./programa_plantilla.json');
  await page.evaluate(
    async ({ stores, rows }) => {
      const db = await new Promise<IDBDatabase>((ok, no) => {
        const q = indexedDB.open('loop', 30);
        q.onerror = () => no(q.error);
        q.onsuccess = () => ok(q.result);
        q.onupgradeneeded = () => {
          for (const [name, def] of Object.entries(stores)) {
            const [key, ...indexes] = def.split(',').map((x) => x.trim());
            const store = q.result.createObjectStore(name, {
              keyPath: key.replace('++', ''),
              autoIncrement: key.startsWith('++'),
            });
            for (const i of indexes) store.createIndex(i, i.startsWith('[') ? i.slice(1, -1).split('+') : i);
          }
        };
      });
      const tx = db.transaction(Object.keys(stores), 'readwrite');
      for (const [t, list] of Object.entries(rows))
        for (const r of list)
          tx.objectStore(t).add(
            t === 'photos'
              ? { ...r, blob: new Blob([new Uint8Array([1, 2, 3, 250])], { type: 'image/jpeg' }) }
              : r,
          );
      await new Promise((ok, no) => {
        tx.oncomplete = ok;
        tx.onabort = () => no(tx.error);
      });
      db.close();
    },
    { stores: V3, rows },
  );
}

const read = (page: Page, name: string) =>
  page.evaluate(async (name) => {
    const db = await new Promise<IDBDatabase>((ok, no) => {
      const q = indexedDB.open(name);
      q.onsuccess = () => ok(q.result);
      q.onerror = () => no(q.error);
    });
    const tables: Record<string, Record<string, unknown>[]> = {};
    for (const s of db.objectStoreNames)
      tables[s] = await new Promise((ok) => {
        const q = db.transaction(s).objectStore(s).getAll();
        q.onsuccess = () => ok(q.result);
      });
    const version = db.version;
    db.close();
    for (const p of tables.photos ?? []) p.blob = [...new Uint8Array(await (p.blob as Blob).arrayBuffer())];
    for (const b of tables.bodies ?? [])
      for (const p of (b.tables as typeof tables).photos ?? [])
        p.bytes = [...new Uint8Array(p.bytes as ArrayBuffer)];
    return { version, tables };
  }, name);

test('al actualizar guarda una copia y no cambia ningún dato', async ({ page }) => {
  await phoneWithV3(page);
  const before = await read(page, 'loop');
  expect(before.version).toBe(30);

  await page.goto('./#/ajustes/datos');
  await expect(page.getByText('Antes de actualizar Loop')).toBeVisible();
  const after = await read(page, 'loop');
  expect(after.version).toBe(40);
  const { photos: beforePhotos, foods, ...rest } = before.tables;
  expect(after.tables).toMatchObject(rest);
  expect(after.tables.photos).toEqual(beforePhotos);
  // Opening the app adds the meal templates it lacks; the foods that were there do not change.
  expect(after.tables.foods.slice(0, foods.length)).toEqual(foods);

  const copy = (await read(page, 'loop-copias')).tables.bodies[0].tables as typeof before.tables;
  expect({ ...copy, photos: [] }).toEqual({ ...before.tables, photos: [] });
  expect(copy.photos[0]).toMatchObject({ pose: 'frente', bytes: [1, 2, 3, 250] });

  // Going back to the copy also works, once the open workout is finished.
  await page.getByRole('button', { name: /^Recuperar la copia/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Recuperar', exact: true }).click();
  await expect(page.getByText(/Termina el entreno en curso/)).toBeVisible();
});

test('si la copia falla no actualiza, y se puede guardar un archivo o reintentar', async ({ page }) => {
  await phoneWithV3(page);
  const before = await read(page, 'loop');
  await page.addInitScript(() => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...a: Parameters<typeof add>) {
      if (this.name === 'bodies' && !('roomNow' in window))
        throw new DOMException('Sin espacio', 'QuotaExceededError');
      return add.apply(this, a);
    };
  });
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Loop no se actualizó' })).toBeVisible();
  expect(await read(page, 'loop')).toEqual(before);
  await expect(page.getByRole('button', { name: /Ya guardé el archivo/ })).toBeHidden();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);

  await page.evaluate(() => Object.assign(window, { roomNow: true }));
  await page.getByRole('button', { name: 'Intentar de nuevo' }).click();
  await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeVisible();
  expect((await read(page, 'loop')).version).toBe(40);
});
