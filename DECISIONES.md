# Decisiones técnicas

Registro de decisiones y desviaciones respecto a la especificación, con su razón.

## Nombre y repositorios

- La app se llama **Loop** (no Forja), por decisión del usuario. Repositorio `juanfehs/loop`, base `/loop/`, URL https://juanfehs.github.io/loop/. El repositorio de respaldo se llama `loop-data` en lugar de `forja-data`.
- El esquema del JSON conserva su identificador `forja.program/1`: no se modificó el archivo del programa.

## Stack

- **Vite 6 + React 18 + TypeScript estricto + Tailwind 3**, HashRouter (GitHub Pages no reescribe rutas).
- **Dexie 4** sobre IndexedDB, **Zod 3** para el programa y las importaciones, **date-fns** solo donde hace falta.
- **uPlot** en lugar de Recharts: ~45 KB contra ~150 KB, y las gráficas de series de tiempo son su caso de uso.
- **Inter** autoalojada con `@fontsource-variable/inter` (sin CDNs de terceros).
- **Vitest 3** (la v2 traía su propio Vite 5 y chocaba con los tipos de Vite 6).
- npm 11 bloquea scripts de instalación: se aprobaron solo `esbuild` y `sharp` (`allowScripts`).
- Bundle inicial ~128 KB gzip (< 250 KB). Las pantallas y el lector de códigos (`@zxing/browser`) se cargan bajo demanda.

## Fechas

- Toda fecha local es una clave `AAAA-MM-DD` construida con getters locales (zona America/Bogota). Nunca `toISOString()` para fechas locales; hay una prueba de que las 20:30 siguen siendo el mismo día.
- Festivos de Colombia calculados (ley Emiliani + Pascua), sin servicio externo.

## Calendario

- Ajustes de calendario: **pausar** una semana, **repetir** una semana, **mover** una sesión de día y **adelantar descarga** (inserta el contenido de la semana 8 y corre el resto). Todos reversibles.
- Una semana con festivo no se mueve sola: se marca y el usuario decide (pausar o mover), porque no siempre cierra el gimnasio.

## Progresión

- Las cargas mostradas son las del JSON tal cual; solo cambian si el usuario **acepta** una sugerencia, y se guardan como ajuste (delta o absoluto por rango de semanas) que se puede deshacer.
- La regla general "top set a RIR 3 o más → +2.5 kg" **no** se aplica en la semana 1: es de reentrada y su RIR objetivo es 3-4. En su lugar se aplica la regla del manual para inclinado y militar: si en la semana 1 quedan a RIR 4 o más, se sugiere +2.5 kg de la semana 2 a la 4.
- El registro de 1 toque usa como RIR el primer valor del objetivo (`rirTarget[0]`).
- e1RM = carga × (1 + (reps + RIR) / 30), solo de 1 a 12 repeticiones. En la dominada lastrada se usa peso corporal (tendencia) + lastre y se muestra el equivalente en lastre.

## Readiness e insights

- Fórmula de la especificación (sueño 30, dolor 20, estrés 15, ganas 15, articulaciones 20, sparring −10). Rodilla o lumbar > 3/10 marcan los ejercicios afectados con aviso. Sin afirmaciones médicas.
- Los hallazgos solo aparecen con n ≥ 6 pares y al menos 3 en cada grupo. Diferencias menores a 1 % se dicen como "prácticamente igual", sin dirección, porque con pocos datos son ruido.

## Temporizador

- Basado en marcas de tiempo guardadas en `localStorage`, refrescado con `requestAnimationFrame` y un único `setTimeout` al final. Sin `setInterval` (lo prohíbe la lint). Sonido con Web Audio desbloqueado en el primer toque, vibración donde exista y destello de pantalla (el iPhone en silencio no suena).

## Respaldo y privacidad

- AES-GCM 256, PBKDF2-SHA-256 con 600 000 iteraciones, sal de 16 bytes, IV de 12 bytes; archivo `{ v, kdf, salt, iv, ciphertext }` en base64. Se sube a `backups/AAAA-MM-DD_HHmm.json.enc` y `backups/latest.json.enc`.
- El token solo vive en el dispositivo. Se puede guardar cifrado con **la misma frase del respaldo** (una sola frase que recordar). Nunca va en exportaciones ni mensajes de error.
- Las fotos solo se incluyen si se activa "Incluir fotos"; la app muestra cuánto ocupan.
- **Fusionar** al importar usa las claves de cada registro: un registro con la misma clave se actualiza. Restaurar en el mismo dispositivo o en uno nuevo funciona sin duplicados; fusionar datos de dos dispositivos distintos puede pisar registros con el mismo id. Por eso la opción recomendada para cambiar de iPhone es **Reemplazar**.
- Al reemplazar se conserva la conexión con GitHub del dispositivo actual.
- CSP en `index.html`: `connect-src 'self' https://api.github.com https://world.openfoodfacts.org`. Los enlaces a YouTube y Consensus son navegación, no conexiones.

## iPhone

- iOS no ofrece aviso de instalación: se muestra una guía para Safari y se advierte que los datos de Safari y del ícono están separados.
- **Atajos de iOS:** iOS abre las URLs en Safari, no en la app instalada, así que un atajo con "Abrir URLs" llevaría a datos distintos. La Guía propone una automatización a las 6:30 con **Mostrar notificación** y abrir Loop desde el ícono, donde la tarjeta de check-in aparece arriba. Los enlaces directos (`#/checkin`, `#/registro/agua?ml=500`…) funcionan dentro de la app y en otros sistemas.
- Sin notificaciones push (requieren servidor): los recordatorios salen del `.ics` (alarma 60 min antes) y de Atajos.

## Accesibilidad y diseño

- Contraste: el naranja de marca `#C4622D` con texto blanco da 4.09:1 (no cumple AA), así que el botón principal usa `#A84F1F` (5.52:1) y el texto naranja sobre fondo oscuro usa `#E07A45` (5.81:1). El naranja de marca queda solo decorativo.
- En el diagrama de bloques el nombre va en el color del texto con un punto de color, porque el texto naranja o verde sobre su fondo teñido no daba contraste.
- Las tablas de la guía que se desplazan de lado son enfocables con teclado.
- axe sin violaciones graves ni críticas en las 10 pantallas principales (prueba e2e).

### Diseño glass (v0.6.0)

- Material: fondo translúcido + `backdrop-filter: blur() saturate()`, borde de 1 px claro y brillo interior arriba, sobre una capa fija de luz ambiental (`body::before`, sin animación para no gastar batería). Sin soporte de `backdrop-filter` el vidrio pasa a opaco.
- Las superficies que llevan texto crítico (barra de pestañas, hojas, temporizador) usan el vidrio "fuerte" (88-90 % opaco) para que el contenido de atrás no compita con el texto.
- Botón principal: degradado `#B4501C` → `#9C4519`; texto blanco da 5.12:1 en el tono más claro.
- Contrastes de texto sobre el vidrio: oscuro, naranja `#FF9F5A` 7.92:1 y secundario `#98A2B3` 6.23:1; claro, secundario `#6E6E73` 4.78:1, naranja `#A84F1F` 5.21:1, ok `#1E7B3A` 5.02:1, aviso `#A85A00` 4.80:1, error `#C4281C` 5.40:1. Chip seleccionado (tinte 10 %): 4.62:1 en claro y 7.76:1 en oscuro.
- Fuente: pila del sistema (`-apple-system`, SF Pro) con Inter como respaldo local; no se descarga ninguna fuente externa.

### Error de registro con fecha futura (v0.6.0)

- Causa: cada pantalla consultaba los ajustes con su propio `useLiveQuery`, que arranca en `null`; la tarjeta de pretemporada de Hoy leía `settings.startDate` en ese primer render. Arreglo de raíz: un `DataProvider` carga ajustes, calendario y ajustes de carga una vez y muestra "Cargando…" hasta tenerlos; todas las pantallas leen de ahí.

## Pruebas

- Unitarias: calendario (todos los casos de 4.1), las 602 filas del JSON se muestran igual que `raw`, readiness, cuerpo, volumen, ACWR, insights, progresión, `.ics`, cifrado, ida y vuelta respaldo → restauración (prueba profunda), frase errada, CSV y demo.
- E2E (Playwright, iPhone 13): completar offline la sesión del lunes de la semana 5 y verla guardada tras recargar; temporizador correcto tras 60 s en segundo plano; registrar agua en 2 toques; axe.
- En CI (Linux) las e2e corren en **WebKit**. En el Windows de desarrollo WebKit de Playwright se cerraba al arrancar, así que localmente se corren con Chromium emulando el iPhone 13 (`E2E_BROWSER=chromium`).
- En la e2e de la sesión, el primer registro de 1 toque es un clic real; el resto de las series se marca con `dispatchEvent('click')` porque la barra fija del temporizador tapa los botones al final de la pantalla.

## Lo que encontré en el JSON (reportado, no cambiado)

- **22 filas de básicos sin `rirTarget` ni `effortTarget`**: el press inclinado y el press militar del día B en las semanas 5-7 y 9-16 (por ejemplo, S5 B "Press inclinado 3×6 · 75 kg"). La app las muestra tal cual, el registro de 1 toque las guarda sin RIR y las reglas de progresión que dependen del RIR no se disparan en esas filas. Si quieres que tengan RIR objetivo, agrégalo en el JSON.
- La regla "Faltaste a una sesión: haz solo los básicos" no está modelada como ajuste automático; se resuelve moviendo la sesión en el Plan.
