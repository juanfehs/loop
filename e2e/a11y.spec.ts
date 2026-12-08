import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { dismissOverlays, onboard, W5_MONDAY } from './helpers';

const PAGES = [
  '#/',
  '#/plan',
  '#/progreso',
  '#/guia',
  '#/guia/protocolos',
  '#/guia/ejercicios',
  '#/ajustes',
  '#/revision',
  '#/checkin',
  '#/fotos',
];

test('axe: sin violaciones graves ni críticas en las pantallas principales', async ({ page }) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await dismissOverlays(page);
  const problems: string[] = [];
  for (const p of PAGES) {
    await page.goto(`./${p}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(400);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    for (const v of r.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical'))
      problems.push(
        `${p}: ${v.id} (${v.impact}) → ${v.nodes
          .map((n) => n.target.join(' '))
          .slice(0, 3)
          .join(' | ')}`,
      );
  }
  expect(problems, problems.join('\n')).toEqual([]);
});

test('el termo de 600 ml en 1 toque desde Hoy', async ({ page }) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await dismissOverlays(page);
  await page.getByRole('button', { name: /\+600 ml · termo/ }).click();
  await expect(page.getByRole('img', { name: /Agua: 0\.6 \// })).toBeVisible();
});

test('agua en 2 toques desde Hoy', async ({ page }) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await dismissOverlays(page);
  await page.getByRole('button', { name: /^Registrar agua/ }).click();
  await page.getByRole('button', { name: '+500', exact: true }).click();
  await expect(page.getByRole('img', { name: /Agua: 0\.5 \// })).toBeVisible();
});
