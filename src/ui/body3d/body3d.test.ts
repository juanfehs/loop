import fs from 'node:fs';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { MUSCLES } from '../../domain/training';
import { decode } from './engine';
import { nearest, SHOTS } from './stage';

const file = fs.readFileSync('public/body3d.bin');
const { head, verts, index } = decode(new Uint8Array(inflateSync(file)));

describe('cuerpo en 3D', () => {
  it('trae todos los músculos de la app, y cada uno tiene su ángulo', () => {
    const v = new Uint8Array(verts);
    const tris = new Map<string, number>();
    for (let i = 0; i < head.muscles; i += 3) {
      const g = head.groups[v[index[i] * 12 + 6]];
      tris.set(g, (tris.get(g) ?? 0) + 1);
    }
    for (const m of MUSCLES) {
      expect(tris.get(m), m).toBeGreaterThan(400);
      expect(SHOTS[m], m).toBeDefined();
    }
  });

  it('los índices apuntan a vértices que existen y el archivo es ligero', () => {
    expect(index).toHaveLength(head.muscles + head.skin);
    expect(index.reduce((a, b) => Math.max(a, b), 0)).toBe(head.vertices - 1);
    expect(file.length).toBeLessThan(400 * 1024);
  });

  it('mide como una persona y solo guarda el lado derecho de los músculos', () => {
    const d = new DataView(verts);
    const y = Array.from({ length: head.vertices }, (_, i) => d.getInt16(i * 12 + 2, true) * head.scale);
    const height = y.reduce((a, b) => Math.max(a, b)) - y.reduce((a, b) => Math.min(a, b));
    expect(height).toBeGreaterThan(1.6);
    expect(height).toBeLessThan(1.8);
    let left = 0;
    for (let i = 0; i < head.muscles; i++)
      left = Math.max(left, d.getInt16(index[i] * 12, true) * head.scale);
    expect(left).toBeLessThan(0.03);
  });

  it('gira por el camino más corto', () => {
    expect(nearest(Math.PI, 0.3 - 2 * Math.PI)).toBeCloseTo(-Math.PI);
    expect(nearest(0.3, 6)).toBeCloseTo(0.3 + 2 * Math.PI);
  });
});
