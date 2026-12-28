import { expect, it } from 'vitest';
import { validEmail } from './email';

it('acepta vacío o un correo bien escrito', () => {
  for (const x of ['', '  ', 'ana@example.com', ' ana.p+1@mail.example.co '])
    expect(validEmail(x)).toBe(true);
  for (const x of ['ana', 'ana@', 'ana@example', 'a b@example.com', '@example.com'])
    expect(validEmail(x)).toBe(false);
});
