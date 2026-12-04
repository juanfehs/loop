# Loop

App web instalable (PWA) para seguir el **Macrociclo 2** (16 semanas, 3 días de gimnasio + kickboxing) y registrar entreno, comida, agua, peso, sueño, check-in y fotos. Funciona sin internet, guarda todo en el dispositivo y no tiene servidor, analítica ni rastreadores.

**URL:** https://juanfehs.github.io/loop/

## Instalar en el iPhone

1. Abre la URL en **Safari**.
2. Toca **Compartir** → **Agregar a pantalla de inicio** → **Agregar**.
3. Abre Loop siempre desde el ícono. Los datos del ícono y los de Safari están separados.

Después de la primera carga funciona en modo avión. Cuando hay versión nueva aparece "Nueva versión disponible – Actualizar"; nunca se recarga sola durante un entreno.

## Qué hace

- **Hoy:** tarjeta del día según el calendario real (festivos de Colombia, pausas, semanas repetidas, sesiones movidas), check-in con readiness, anillos de proteína, agua, sueño y creatina, sugerencias de progresión.
- **Entreno guiado:** calentamiento como checklist, series de 1 toque, editor rápido, temporizador por marcas de tiempo (sobrevive al segundo plano), Wake Lock, series de aproximación, calculadora de discos, sustituciones, resumen con récords y tarjeta para compartir.
- **Registro rápido (+):** agua, comida (plantillas, recientes, favoritos, biblioteca, propia, código de barras con Open Food Facts), peso, cintura, grasa, sueño, creatina, kickboxing.
- **Plan:** bloques, calendario de 16 semanas, metas, tablas de sesión idénticas al manual, ajustes de calendario y de carga reversibles.
- **Progreso:** e1RM real vs plan vs meta, récords, peso con tendencia y proyección, composición y FFMI, proteína, agua, sueño, readiness, sRPE y ACWR, volumen por músculo, hallazgos con n ≥ 6.
- **Revisión semanal** con botón "Copiar resumen para Claude".
- **Guía offline:** capítulos del manual, biblioteca de ejercicios, instalación, atajos de iOS y respaldo.
- **Tus datos:** exportar/importar JSON y CSV, respaldo cifrado en GitHub, calendario `.ics`, fotos con fantasma y comparador, datos de demostración, borrar todo.

## Actualizar el plan

El plan sale de [`public/programa_macrociclo2.json`](public/programa_macrociclo2.json) (esquema `forja.program/1`), validado con Zod al cargar ([`src/data/programSchema.ts`](src/data/programSchema.ts)). Para cambiarlo, edita el JSON, corre `npm run check` (incluye la prueba que compara las 48 sesiones con el texto `raw`) y haz push a `main`.

## Correr en local

Requiere Node 22 o superior.

```powershell
npm ci
npm run dev
```

Abre http://localhost:5173/loop/.

| Comando         | Qué hace                                                                                     |
| --------------- | -------------------------------------------------------------------------------------------- |
| `npm run check` | Tipos (TS estricto), lint y pruebas unitarias (Vitest + fake-indexeddb)                      |
| `npm run build` | Build de producción en `dist/` con service worker                                            |
| `npm run e2e`   | E2E con Playwright en iPhone 13 (WebKit) + axe; en Windows usa `$env:E2E_BROWSER='chromium'` |
| `npm run icons` | Regenera los PNG de íconos desde los SVG                                                     |

## Desplegar

Cada push a `main` corre el flujo [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml): `npm run check`, e2e en WebKit, build y publicación en GitHub Pages. Si algo falla, no se publica.

## Respaldo cifrado

Opcional, en un repositorio **privado** `loop-data` con un token fine-grained (solo _Contents: Read and write_ sobre ese repositorio). Se cifra en el dispositivo con AES-GCM 256 y PBKDF2-SHA-256 (600 000 iteraciones). Paso a paso en la Guía de la app (capítulo "Respaldo cifrado en GitHub").

## Documentos

- [DECISIONES.md](DECISIONES.md): decisiones técnicas y lo que encontré en el JSON.
- [CHANGELOG.md](CHANGELOG.md): versiones.
