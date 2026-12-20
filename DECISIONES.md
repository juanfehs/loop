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

## v0.7.0: iPhone 17 Pro e historial del ciclo 1

### Seguridad de los datos (regla número uno)

- La base pasa a la **versión 2 de Dexie solo agregando**: tabla `cycles` e índices `cycleId`/`source`. La migración no borra ni reescribe nada: a las sesiones y series existentes solo les agrega `cycleId = macrociclo-2` y `source = registrado` (su semana y día se refieren al programa del ciclo 2). Hay una prueba con una base de v0.6.0 de ejemplo que compara todo antes y después.
- La importación del ciclo 1 solo agrega, es idempotente (sesiones por semana+día, marcas por sesión y ejercicio) y nunca toca un día con registro propio. "Deshacer" borra solo lo que vino del historial (incluido lo confirmado o corregido en la revisión) y conserva lo registrado en la app.
- El aviso de versión nueva recomienda exportar antes de actualizar y desactiva "Actualizar" durante un entreno (nunca recarga solo).

### Zonas seguras

- Todo pasa por `--sat/--sab/--sal/--sar` (= `env(safe-area-inset-*)`); el código no usa `env()` directo (salvo el diagnóstico de Ajustes → Pantalla, que mide justamente eso) ni fija 62/34 px. Una prueba unitaria falla si aparece `env(safe-area…)` en otro lugar o si una clase `pt-safe*`/`pb-safe*`/`pt-chrome*`/`pb-float` se combina con padding del mismo lado.
- Un solo `TopChrome` dueño de la parte de arriba; publica su alto en `--chrome-h` y las páginas se desplazan con eso.
- Botones `.btn-icon` en 44×44 exactos y `.btn-sm` con mínimo de 44 px (antes 48 y 40: el de 48 quedaba a 6 px de la zona segura en la cabecera de 60 px).
- Las barras fijas pasaron de 55 % a 84 % de opacidad (franja de la barra de estado 94 %): con 55 % se leía el texto que pasaba por debajo de la isla.
- El simulador (`?sim=iphone17pro`) solo existe en `vite dev` y en builds con `VITE_SIM=1`. CI construye con esa variable para las e2e y **vuelve a construir sin ella** antes de publicar; un paso verifica que el JS publicado no lo incluye.
- Las capturas del iPhone 17 Pro se suben como artefacto del workflow (`capturas-iphone17pro`) y no se versionan.

### Límites del PWA en iOS

- Dynamic Island y Actividades en Vivo no están disponibles para una web: una línea en la Guía lo dice.
- **Vibración desactivada**: Safari en iOS no implementa `navigator.vibrate` y el truco del interruptor `<input switch>` no se puede detectar ni verificar de forma confiable, así que no se usa. El aviso es la pantalla que destella.
- `registerSW.js` 404 (#10): el build ya no lo referencia (`injectRegister: false` y registro con `virtual:pwa-register`). El 404 venía de un `index.html` viejo en caché; se va con esta actualización.

### Historial del ciclo 1

- **Privacidad**: el repositorio es público. Se incluye `historial_macrociclo1.json` (el JSON del ciclo 2 ya publica el perfil de entrenamiento), pero sin `reported.statements` ni `reported.note` y sin iniciales en los textos. Las cargas, series y repeticiones no se tocaron.
- Fecha de inicio derivada: 10 de agosto de 2026 (semana 14 el 13 de noviembre). Se puede mover en Ajustes y se corren todas las fechas.
- Hoy (4 de diciembre) es el viernes de la semana 17: las sesiones con fecha igual o posterior a la importación no se crean y la de hoy se registra de verdad (`registrado`). En pretemporada, si hay sesión del ciclo 1 ese día, Hoy la muestra y debajo dice cuántos días faltan para el ciclo 2.
- El ciclo 1 se muestra con la misma vista de sesión del Plan y el mismo modo entreno; usa los **calentamientos del ciclo 2** porque el historial no trae calentamientos. Sus sesiones no generan sugerencias de carga para el ciclo 2.
- Rangos al valor menor; RIR = 10 − RPE mayor; sin RPE, sin RIR. `auto`, `bodyweight` y `none` cuentan para el volumen pero no dan e1RM ni récords.
- Por confirmar: press inclinado semanas 10-17 y press militar todas las semanas (salvo el inclinado de la semana 14, que usa los 82.5 kg × 5 reportados).
- Marcas sin repeticiones: se muestran como "kg (reps sin registrar)" con botón para completarlas; al completarlas se calcula el e1RM con RIR 0. En la dominada se usa el peso corporal más cercano a la fecha.
- **Hallazgos, revisión semanal y adherencia usan solo datos del ciclo 2.** Es más estricto que la especificación (que permitía reportado y confirmado del ciclo 1): las sesiones del ciclo 1 no tienen RPE ni duración reales y mezclarlas daría hallazgos poco honestos. Récords y gráficas sí usan reportado y confirmado del ciclo 1.
- Lo encontrado en el historial (no cambiado): 3 de las 5 marcas reportadas no tienen repeticiones (sentadilla 130 kg, dominada +30 kg, hip thrust 150 kg, semana 7); la medición del 3 de diciembre no trae grasa; el Día B de la semana 9 es opcional y cuenta como una de las 51 sesiones.

## v0.8.0: semana flexible y modelo de energía

Pedido (7 de diciembre): "no siempre entreno los mismos días", "hoy fui al gym y no supe cómo empezar la rutina", kickboxing desde la otra semana, creatina de 3 g y un modelo "re complejo" para que las calorías sean precisas.

### Semana flexible

- **Por qué no se podía empezar**: Hoy solo ofrecía "Empezar entreno" el día exacto de la semana tipo (lunes, miércoles, viernes) y nunca en pretemporada ni en la transición, que es donde estabas el 7 de diciembre.
- **Las 3 sesiones de la semana se hacen cualquier día de esa semana**: una sesión cuenta como hecha si registraste esa semana y ese día (A/B/C) en cualquier fecha de lunes a domingo. Hoy muestra la primera pendiente en orden A → B → C ("Te falta la del lunes · hazla hoy" o "¿Vas al gym hoy? Adelanta la del miércoles") y "Elegir otra sesión" para cambiarla. Nada pasa a la semana siguiente sola: si una semana quedó corta, ya existen "Repetir semana" y "Pausar".
- Ruta nueva `#/entreno/hacer/:semana/:día` para empezar una sesión que no es la del día; valida semana (1-16) y día (A/B/C).
- **"Empezar el Ciclo 2 esta semana"** en pretemporada y transición: con confirmación, mueve la fecha de inicio al lunes de esta semana (solo cambia `startDate`, no borra nada; se puede volver a mover en Ajustes). El programa del ciclo 2 no cambia.
- **Tu semana** (Ajustes): Gym / Kick / Libre por día, exactamente 3 días de gimnasio (reciben A, B y C en orden). Solo cambia sugerencias, el calendario del Plan y el .ics; si no la tocas se usa la del programa. Campo opcional `settings.schedule`.
- **Kickboxing desde**: `settings.kickboxingFrom`. Antes de esa fecha los días de kickboxing cuentan como descanso (meta de agua de descanso, sin sumar gasto al modelo de energía). Se fija en un toque desde la tarjeta de kickboxing de Hoy ("Aún no empiezo") o en Ajustes.
- La adherencia de la revisión semanal ya contaba las sesiones hechas por fecha dentro de la semana, así que sigue bien con días flexibles.

### Creatina

- `settings.creatineG` con **3 g por defecto** (lo que de verdad tomas), aunque el programa diga 5 g. Es un cambio a tu pedido; el JSON del programa no se tocó. Se cambia en Ajustes → Tu semana.

### Modelo de energía (calorías)

- **Qué es**: un filtro de Kalman de dos estados (peso real y gasto diario, TDEE) que aprende tu gasto de verdad con tus datos: cada día predice el peso con lo que comiste (7700 kcal ≈ 1 kg) y lo corrige con tu pesaje. Si comes X y el peso no se mueve como debería, el modelo ajusta el gasto. También compensa si sueles anotar de menos de forma constante: aprende el gasto "según tu forma de anotar".
- **Punto de partida**: Katch-McArdle con tu % de grasa (370 + 21.6 × masa magra) × 1.4 + gasto del entreno (≈300 kcal por sesión de gym y ≈500 por kickboxing, repartido en la semana), con ±300 kcal de incertidumbre. Se dice en la app que es "meta aproximada" mientras la confianza sea baja.
- **Qué días le sirven**: solo días ya terminados con **todas** las comidas con kcal y marcados "Ya registré todo lo de hoy" (o, sin marcar, con 3 comidas o más y al menos la mitad del gasto estimado). Un día con una comida sin kcal no se usa: mejor no aprender que aprender mal.
- **Meta** = gasto aprendido + el superávit del programa (250-300 kcal), redondeado a 50.
- Con datos simulados (gasto real 2850, ruido de pesaje 0.6 kg, error de registro ±250 kcal) converge a ±130 kcal en ~4 semanas de días completos y pesajes diarios. La app muestra el ± y la confianza (alta < 120, media < 220, baja).
- **Por qué no IA de fotos ni un LLM**: no hay servidor, no hay servicios de pago y la CSP solo permite GitHub y Open Food Facts; además las fotos fallan justo en lo que más pesa (porciones y aceite). La precisión aquí sale de tus propios datos, no de adivinar.
- Las plantillas de comida del programa no traen kcal y **no se inventan**: se agregan con el lápiz en Biblioteca (etiqueta o porción pesada). Al ponerle kcal a una comida se completan solo los registros pasados de esa comida que no tenían kcal; nunca se sobrescribe un valor que ya tenías.
- `dailyLogs.foodComplete` es opcional (sin cambio de esquema). No se usa nada estimado del ciclo 1 en el modelo.

### Corregido de paso

- La biblioteca podía sembrar las plantillas de comida dos veces si la siembra corría dos veces a la vez (salía cada comida repetida). Ahora va en una transacción y las repetidas que ya existan se ocultan (no se borran, por la regla de no perder datos).

## v0.9.0: cualquier sesión cuando quieras, estímulo, recuperación y reloj

Pedido (7 de diciembre): poder iniciar cualquier entreno de la semana cuando quieras, 600 ml de acceso rápido (tu termo), y que yo decida qué más le sirve: reloj para los descansos, gráfico del cuerpo con el estímulo de la semana y recomendaciones de descanso y de qué priorizar.

### Cualquier sesión, cualquier día

- La tarjeta de Hoy se llama **Tu entreno**: arriba la recomendación del día y debajo los botones **Día A / Día B / Día C** (con ✓ si ya está hecha). Tocas cualquiera y "Empezar entreno". Se quitó la hoja "Elegir otra sesión": eran dos toques y escondía las opciones.
- En el **Plan**, cada sesión de la semana actual tiene "Hacer esta sesión hoy" (o "Continuar esta sesión" / "Ya la hiciste esta semana"). Las de otras semanas no lo ofrecen: hacerlas contaría para la semana equivocada.
- **Dos sesiones el mismo día se permiten**, pero la recomendación dice que ya entrenaste y el botón pasa a "Empezar el Día X de todas formas" (secundario). Decidir es tuyo; la app solo avisa.
- La línea "Próximo: …" de Hoy se oculta mientras el ciclo está activo, porque la tarjeta ya dice qué sigue.

### Termo de 600 ml

- `settings.bottleMl` opcional, **600 por defecto**. Botón grande "+600 ml · termo" en Hoy (1 toque, con deshacer) y en el registro rápido de agua (250/500/750 siguen ahí, en pequeño). Se cambia en Ajustes → Tu semana → Tu termo de agua (100-3000 ml).

### Estímulo de la semana (mapa del cuerpo)

- **Qué mide**: series efectivas por músculo esta semana (RIR ≤ 4; músculo directo cuenta 1, indirecto 0.5, igual que la vista de volumen que ya existía) **contra lo que el programa planea para esa semana**. El color es el % del plan: nada, poco (< 1/3), la mitad, casi (≥ 2/3), completo.
- **Por qué contra el plan y no contra la banda 10-15 series**: el programa planea a propósito 3 series para gemelos y aductores; con la banda, esos músculos saldrían siempre "en rojo" aunque cumplas el programa al 100 %. El objetivo de 10-15 sigue en Progreso → Volumen.
- Potencia y saltos no suman (el programa no les asigna músculos). Lo importado del ciclo 1 no cuenta (`isReal`).
- Mapa propio en SVG (frente y espalda), un solo tono naranja que se oscurece con el estímulo en modo claro y se aclara en modo oscuro, siempre con leyenda y números: tocar un músculo dice "X de Y series del plan". También como lista accesible.
- En Hoy va compacto; en Progreso → Volumen aparece el de la semana que estés viendo.

### Recuperación

- **Heurística, no medición**: cada serie efectiva de los últimos 3 días suma su peso por músculo y se reduce a la mitad cada día (vida media 1 día). ≥ 4 = cargado, ≥ 1.5 = recuperando, si no, fresco. Lo explica el ⓘ de la tarjeta y no se presenta como dato fisiológico.
- Se usa en la pestaña Recuperación del mapa y para sugerir otra sesión si la elegida carga músculos que siguen cargados.

### Recomendación del día (entrena / suave / descansa)

- Reglas simples, en este orden, y cada consejo dice de dónde sale (**programa**, **check-in** o **tus datos**):
  1. Sesión abierta → continúala.
  2. Las 3 hechas → semana completa.
  3. Ya entrenaste hoy → hecho (se puede hacer otra igual).
  4. Entrenaste ayer → **descansa**, citando la regla del programa «nunca juntes dos días de gimnasio seguidos»; si no te alcanzan los días para las 3, lo dice en vez de esconderlo.
  5. Si no, **entrena** la primera pendiente, con: aviso si sus músculos principales siguen cargados (y qué otra sesión carga menos), cuántos días quedan para las pendientes, la regla "Faltaste a una sesión" si la semana pasada quedó corta, el semáforo del check-in (rojo → **suave**), la regla del sparring del día siguiente y si dormiste menos de la meta del programa (7.5 h).
- Sin datos no hay consejo: si no hiciste check-in o no registraste sueño, esos puntos no aparecen.

### Reloj

- **Descanso en la sesión**: barra flotante con anillo, "Ahora: ejercicio · serie · kg × reps" de lo que sigue, −15/+15/Saltar; tocarla lo abre a pantalla completa. Botón de reloj en la cabecera para un descanso a mano (60 s a 4 min u otro), sin registrar una serie.
- **Página Reloj** (+ → Reloj): Descanso (mismo reloj que la sesión, no se duplican) y **Rounds** para kickboxing: 3 × 3:00 con 1:00 de descanso por defecto, preajustes de sparring corto y saco, rounds/trabajo/descanso/preparación editables, pausa, tonos al cambiar de fase y 3-2-1. La tarjeta de kickboxing de Hoy enlaza aquí.
- Se cuenta con marcas de tiempo, no con `setInterval`: si la pantalla se apaga, al volver marca bien. Mantiene la pantalla encendida mientras corre (Wake Lock).
- **Límites de iOS, dichos en la app**: con la pantalla bloqueada o el iPhone en silencio no suena; no hay vibración garantizada ni Actividad en Vivo.
- La pantalla completa va en un portal al `body`: dentro de una tarjeta de vidrio el `backdrop-filter` encerraba el `position: fixed`.

### Datos

- Solo un campo nuevo opcional (`settings.bottleMl`); el resto se calcula de lo que ya tienes. No se borra ni se reescribe nada. El programa del ciclo 2 y las cargas del ciclo 1 no se tocaron.

## v0.9.1: empezar un entreno antes del ciclo 2

Pregunta (8 de diciembre): "pero como empiezo un entreno?".

- **Causa**: la tarjeta "Tu entreno" (A/B/C y "Empezar entreno") solo salía con el ciclo 2 en marcha. Entre el fin del ciclo 1 (6 de diciembre) y el 18 de enero, Hoy mostraba solo "Ciclo 1 terminado · faltan N días" y un botón "Empezar el Ciclo 2 esta semana" que no decía que era el camino para entrenar.
- **Ahora**: en pretemporada y transición Hoy muestra la misma tarjeta "Tu entreno" con el Día A, B y C de la semana 1. Eliges una, tocas "Empezar entreno" y una hoja confirma que el ciclo 2 arranca este lunes (mismas fechas que antes: solo cambia `startDate`, no se borra nada). "Empezar el Día X ahora" abre la sesión directo. En el Plan, las sesiones de la semana 1 tienen "Empezar el Ciclo 2 con esta sesión".
- El ciclo arranca el **lunes de esta semana** (la fecha de inicio siempre es lunes). Si empiezas un sábado o domingo, la semana 1 queda corta y la recomendación lo dice; si prefieres, cambia la fecha en Ajustes.
- Se quitó el botón suelto "Empezar el Ciclo 2 esta semana": ahora el ciclo arranca al empezar el primer entreno. Mover la fecha sin entrenar sigue en Ajustes.
- Sin entreno libre fuera del programa: todo lo que registras cuenta para el ciclo 2.

## v0.10.0: semana 17 del ciclo 1, músculos y brazos

Pedido (8 de diciembre): registrar la semana 17 del ciclo 1, ver en Progreso el cuerpo y los músculos con métricas de cómo se entrenan, foco en brazos (bíceps y tríceps) y una revisión de la ciencia a fondo.

### Registrar la semana 17 del ciclo 1

- La semana 17 importada es **estimada** (`plan_importado`): se queda como está y sigue sin contar para récords, insights ni adherencia. Lo que registras ahora es una sesión nueva `registrado`, con sus propias series; en el Plan del ciclo 1 se muestra la registrada si existe.
- **Dos formas**: "La hago hoy" (sesión con la fecha de hoy) o "Ya la hice" + la fecha en que la hiciste (entre el inicio del ciclo 1 y hoy). Las series se guardan con esa fecha, así cuentan en la semana correcta del mapa y las gráficas.
- **Dónde**: en Hoy, la tarjeta "Tu entreno" entre ciclos tiene un selector "Ciclo 1 · S17" / "Ciclo 2 · S1". Sale en Ciclo 1 mientras falte alguna sesión de la S17 por registrar; si no, en Ciclo 2. En Plan → Ciclo 1 → cada sesión tiene "Registrar esta sesión" (o "Continuar el registro" / "Registrada el …").
- Registrar el ciclo 1 **no** arranca el ciclo 2 ni cambia su fecha.

### Progreso → Músculos (pestaña nueva, la primera)

- **Mapa** frente y espalda en 3 modos: series de esta semana, promedio de 4 semanas y recuperación (la heurística de v0.9.0).
- **Series efectivas fraccionales**: una serie con RIR ≤ 4 cuenta 1 en el músculo que trabaja directo y 0.5 en el indirecto (el método de Pelland et al.). Las series estimadas no cuentan.
- **Promedio de 4 semanas**: las 4 semanas **completas** antes de la actual (la actual va a medias y bajaría el promedio).
- **Frecuencia**: días por semana con al menos una serie efectiva directa del músculo, en esas 4 semanas.
- **Cerca del fallo**: RIR medio de las series directas con RIR anotado.
- **Bandas de color**: 0 / 1-4 / 5-9 / 10-19 / 20+ series por semana. La referencia de la ciencia es 10-20 (más series suman, pero cada vez menos); el programa pide su propio rango por músculo, y el veredicto compara contra ese rango, no contra uno inventado.
- **Detalle por músculo** (bíceps por defecto): las 4 cifras, veredicto en palabras, barras de 8 semanas con la franja 10-20, último día entrenado, sus 5 ejercicios con el cambio del e1RM, y una línea de ciencia.
- **Tabla "Todos los músculos"**: semana, 4 semanas, días y RIR, para leer sin depender del color.
- El selector Ciclo 1 / Ciclo 2 / Todo solo sale en la pestaña Fuerza: en Músculos siempre se ve todo tu historial real.
- Ejercicios del ciclo 1 que no estaban en el programa del ciclo 2 (sentadilla frontal y goblet, zancadas, paseo del granjero, dead bug, rotación con landmine, leñador en polea) ahora tienen sus músculos asignados (`C1_MUSCLES`) para contar en el mapa. Solo es un mapa de lectura: no cambia cargas ni el historial.

### Brazos

- **El programa ya está armado para brazos**: 6-9 series directas por semana de bíceps y 6-9 de tríceps, 13.5-14 contando los básicos, repartidas en los 3 días, con extensión por encima de la cabeza y curl con el brazo atrás. Por eso **no se cambió** `programa_macrociclo2.json`.
- Sección "Brazos" en Músculos: bíceps y tríceps (promedio de 4 semanas) frente a lo que pide el plan, tus ejercicios de brazo con la última mejor serie, y la medida del brazo.
- **Medida del brazo**: campo nuevo opcional `armCm` en el diario (+ → Brazo, o "Medir" en la sección). Protocolo en la app: brazo contraído, parte más ancha, mismo lado, por la mañana, cada 2 semanas. Si la cintura sube al mismo ritmo, lo dice (puede ser grasa, no solo músculo). La columna `armCm` se agrega al CSV del diario.

### Revisión de la ciencia (Guía → La ciencia aplicada a ti)

- Capítulo nuevo con volumen, frecuencia, RIR, brazos (trabajo directo, tríceps por encima de la cabeza, ángulo del hombro en bíceps, rango de movimiento, cómo medir), descanso, kickboxing y pesas, y proteína, energía y creatina. Cada punto dice qué tan firme es la evidencia, qué hace tu plan y qué hace la app, con referencias enlazadas.
- **Lo único donde el plan se aparta de la evidencia**: 60 s de descanso en accesorios. Singer et al. (2024) encuentran algo mejor con más de 60 s. No se cambia el programa; queda como consejo: si pierdes 2 o más reps de una serie a la siguiente, descansa 90 s.

### Arreglo: sesiones duplicadas

- Al empezar una sesión, React en modo estricto corre el efecto dos veces y salían dos sesiones iguales. `startSession` ahora corre en una transacción de Dexie: dos llamadas a la vez devuelven la misma sesión. Una prueba lo cubre (falla con el código anterior).

### Datos

- Solo un campo nuevo opcional (`armCm`). No se borra ni se reescribe nada; el programa del ciclo 2 y las cargas del ciclo 1 no se tocaron.

## v0.11.0: series extra, editar y borrar entrenos

Pedido (8 de diciembre): "deja la opcion de agregar series extra al entreno, deja modificar entrenos tambien. porque el entreno c no lo he echo realmente".

### Series extra

- Cada ejercicio tiene **+ Serie extra** debajo de sus series. Se abre el mismo editor, pre-llenado con tu última serie de ese ejercicio, y queda marcada como **extra** (campo nuevo opcional `extra` en la serie; también por posición: más allá de las que pide el plan).
- Cuenta como serie real: récords, gráficas, tonelaje y el mapa de músculos.
- **No cuenta para las reglas de progresión** (subir/bajar carga, descarga): el plan se evalúa con las series que pide. Una extra a RIR 0 no te baja la carga de la semana siguiente. Una prueba lo cubre (y falla si se quita el filtro).
- Solo series extra de los ejercicios de la sesión; no se agregan ejercicios nuevos (para cambiar uno está "Sustituir").

### Editar una sesión terminada

- En el resumen: **Lo que hiciste** (cada ejercicio con sus series) y **Editar sesión**. El modo editar es la misma pantalla del entreno sin reloj de descanso: tocas una serie para corregirla o borrarla, agregas extras, y abajo cambias **fecha, duración, RPE y notas**. Se guarda solo; "Listo" vuelve al resumen.
- **Fecha**: ciclo 1, entre el inicio del ciclo 1 y hoy; ciclo 2, dentro de la semana del plan de esa sesión (si no, dejaría de contar como hecha en su semana). Las series se mueven con la sesión; la semana del plan no cambia.
- La duración se puede corregir porque en "Ya la hice" la duración medida es la de anotarla, no la de entrenar.
- Al editar no se vuelven a evaluar las reglas de progresión: lo que ya sugirió al terminar se queda (lo aceptas o ignoras en el resumen).
- Borrar una serie tiene **Deshacer**.

### Borrar o descartar una sesión

- En curso o en pausa: **No la hice: descartar**. Terminada: **Borrar** en el resumen o en el modo editar. Confirmación con qué se borra y cuántas series, y **Deshacer** en el aviso (vuelve todo con los mismos ids).
- Se borran la sesión, sus series y sus sugerencias **pendientes**. Las sugerencias que ya aceptaste o ignoraste se quedan: son decisiones tuyas y se deshacen en el Plan.
- Una sesión del ciclo 1 registrada se borra y la versión estimada del historial sigue como estaba (sin contar); puedes volver a registrarla.
- **Solo se edita o borra lo registrado en la app**. Lo importado del ciclo 1 (estimado o reportado) no se toca, como antes.
- **Si borras el entreno que arrancó el ciclo 2**: desde ahora, al arrancar el ciclo 2 con un entreno se guarda la fecha de inicio anterior (`prevStartDate`, campo nuevo opcional). Si borras esa sesión y no queda otra del ciclo 2, se ofrece volver a esa fecha (marcado por defecto). Si el ciclo arrancó antes de esta versión no hay fecha guardada: se dice que sigue empezando el lunes que corresponde y que se cambia en Ajustes → Perfil.

### Pruebas

- Una prueba de extremo a extremo fallaba a veces con la máquina cargada: "tocar todas las series" contaba una serie pendiente y esa desaparecía antes del clic. Ahora el clic tiene un tiempo de espera corto.

### Datos

- Dos campos nuevos opcionales (`extra` en las series, `prevStartDate` en ajustes) y la columna `extra` en el CSV de series. Nada se borra solo: borrar es siempre una acción tuya, con confirmación y deshacer.

## v0.12.0: Hoy limpio, con disponibilidad para gym y kickboxing

Pedido (8 de diciembre): "una pestaña de inicio más limpia… con la recomendación del día, como porcentaje de disponibilidad para entrenar gym o kickboxing… el resumen de las cosas del día como agua y creatina… y una parte para el inicio rápido de entreno… futurista… super clean… que no sea sobreestimulante".

### Estructura

Hoy queda en tres partes, en este orden, y el detalle se abre a un toque:

1. **Disponibilidad** ("Hoy para ti"): dos medidores, Gym y Kickboxing, con el % y el nivel en palabras (Alta, Media, Baja). Debajo, la recomendación del día en una sola línea (veredicto, título y la primera razón). "Por qué" (o tocar un medidor) abre **Tu día, explicado**: todas las razones con su fuente, de qué se compone cada % y cómo se calcula.
2. **Entreno rápido**: la tarjeta de la semana en modo compacto (A/B/C, nombre, duración, foco y el botón de empezar; sin la lista de ejercicios ni la recomendación repetida) y una fila de kickboxing (registrar la clase y el reloj de rounds).
3. **Tu día**: filas con barra fina para agua (con +600 ml a un toque), creatina (marcar a un toque), proteína, calorías, sueño y peso. Tocar una fila abre su registro.

Al final, accesos discretos (Músculos, Revisión, Fotos, Reloj) y el aviso de respaldo en una línea.

### Disponibilidad: cómo se calcula

- **Sin check-in no hay número.** Se muestra "Sin check-in" y un botón para hacerlo (30 s). No se inventa un % con datos parciales.
- Parte del **puntaje del check-in** (0-100, el mismo de siempre: sueño, dolor, estrés, ganas, articulaciones y sparring de ayer).
- **Gym** resta: músculos principales de la sesión que harías hoy aún cargados −15 (o recuperándose −5), según la heurística de recuperación de la v0.9; y gimnasio ayer −15 (regla del programa: no juntar dos días).
- **Kickboxing** resta: rodilla o lumbar > 3/10 −10 (patadas, giros y desplazamientos las cargan) y piernas cargadas por el gimnasio −10 (o −5 si se recuperan).
- Niveles con los mismos cortes del check-in: **alta** desde 75 %, **media** desde 55 %, **baja** debajo. El consejo de gym usa los mensajes del check-in del programa; el de kickboxing es conservador (clase normal / técnica y saco, sparring suave o nada / solo técnica suave).
- Los puntos que se restan son una decisión mía, a propósito simples y redondos, y están escritos en la app ("Cómo se calcula"). Es una heurística de autorregulación, no una medición ni una evaluación médica, y la app lo dice.
- Se quitó el nivel "descansa" del %: el programa con check-in rojo no manda a descansar, manda a entrenar más suave. Descansar o no lo dice la recomendación (reglas del programa), no el %.

### Diseño "futurista, pero tranquilo"

- Rótulos pequeños en mayúsculas espaciadas y gris; números grandes con cifras tabulares; un brillo muy suave arriba de la tarjeta principal; separadores que se desvanecen.
- **Pocos colores**: verde, ámbar o rojo solo para el nivel de disponibilidad, y siempre con la palabra al lado. Las barras de "Tu día" van todas en el mismo tono (antes eran 4 anillos de colores distintos). Sin animaciones salvo el llenado, que respeta "reducir movimiento".
- Se sacaron de Hoy: el mapa de estímulo (está en Progreso → Músculos), el campo de peso con teclado (ahora es una fila que abre el registro), la lista de ejercicios de la sesión (está al abrirla) y los consejos repetidos.
- El nombre accesible de cada medidor es su texto visible ("Gym 83 % Alta"), como pide WCAG 2.5.3; la prueba de accesibilidad lo revisa.

### Datos

- No hay campos nuevos: todo se calcula de lo que ya tienes.

## v0.13.0: describir la comida y el Análisis

Pedido: registrar comidas escribiendo el nombre o la descripción del plato y que se estime lo que aporta; una "IA" que revise los datos y sus tendencias, con un apartado profundo y un plan de entreno hacia adelante basado en la ciencia; y saber si cumple la proteína sin pesar comida, sin hacer dieta y sin crear una relación tóxica con la comida.

### Interpretaciones

- **"No quiero pesar"** se leyó como no pesar la comida en gramera. Pesarse uno mismo sigue siendo opcional: el Análisis acepta la cintura y el brazo como alternativa y lo dice.
- **"Lo que consideres más importante"**: la proteína mínima (1.6 g/kg) es lo único que la app sigue de cerca. Después, comer suficiente (la tendencia del peso, o del brazo y la cintura), creatina y fruta o verdura. Las calorías no se muestran por defecto.
- **"Haz una IA"**: un analista local de reglas y estadística simple, no un modelo de lenguaje. Razones: los datos no salen del iPhone (sin servidor ni servicios de pago, como pide la especificación), funciona sin internet y cada consejo es trazable a una regla y a una referencia. La app lo dice en "Cómo funciona" y en la Guía.

### Estimar un plato

- **Sin LLM ni API**: un diccionario de ~90 alimentos y platos con sus alias en español colombiano, una porción casera por defecto y su valor por 100 g. El texto se normaliza (sin tildes), se buscan primero los alias más largos ("arroz con pollo" antes que "arroz"), y se leen cantidades antes ("2", "media", "un par de", "200 g de") y después ("x3", "(3)", "grande") de cada alimento. Las palabras de unidad ("tajadas de queso") no se confunden con alimentos ("tajadas" de plátano).
- **Fuentes**: USDA (SR Legacy) para alimentos; ICBF 2017 (18 preparaciones tradicionales) para ajiaco, bandeja paisa, lechona, tamal, mazamorra, arroz atollado y viudo. Lo que no está en esas tablas (almuerzo ejecutivo, calentado, sancocho, arroz con pollo...) es una **receta típica** armada con ingredientes del USDA; la app la rotula así. El sancocho valluno del ICBF (16.4 g por 100 g) no se usó como valor: "sancocho" se dice de gallina, de res o trifásico, y la receta por partes (1 presa, yuca, plátano, papa y caldo) deja ver qué porción supone la estimación.
- **Siempre como estimación**: "≈", un rango (± 25 %, ± 35 % en platos mixtos, ± 10 % en tus propias comidas), la fuente y la porción supuesta de cada alimento, y las palabras que no reconoció. Se corrige con − / + de media en media porción, sin escribir gramos.
- **Tus comidas mandan**: un nombre que coincide con una comida tuya usa tu valor.
- **Guardado**: `FoodEntry` suma tres campos opcionales: `estimated`, `items` (clave y cantidad, para volver a abrir y corregir) y `veg` (fruta o verdura, para la variedad). Nada se reescribe: los registros de antes siguen igual. Un plato de ayer se guarda a las 13:00 de ayer.
- **El modelo de calorías no aprende de días con platos estimados**: con ± 25 % el error de la ingesta sería mayor que el superávit buscado (+250-300 kcal).

### Sin relación tóxica con la comida

- Ajuste nuevo `nutritionMode`: **"Solo proteína" por defecto** y "Proteína y calorías" opcional (Ajustes → Comida). Las kcal estimadas se guardan igual, para no perder nada si algún día se activan.
- El lenguaje: nunca "te pasaste", sin rojo, sin límites. Al cubrir el mínimo: "Mínimo cubierto. Lo demás, come tranquilo." Si falta, ideas concretas con comida común ("1 porción de pechuga ≈ 37 g").
- Razón: los estudios con usuarios de apps de conteo de calorías encuentran asociación con síntomas de trastornos alimentarios (Levinson 2017; Simpson y Mazzeo 2017; Linardon y Messer 2019). Son correlaciones, pero para ganar músculo no hace falta contar calorías.

### El Análisis (/analisis)

- Áreas: constancia, fuerza, potencia y kickboxing, músculos, brazos, cuerpo, comida, recuperación y patrones (las asociaciones de antes).
- Cada hallazgo: tono (va bien, atento, ajusta, dato), confianza (alta, media, baja), cuántos datos usó y, si aplica, qué haría y un enlace. "Lo más importante ahora" son los 3 con más peso (tono × confianza, con un pequeño extra para brazos, músculos y comida, que son los focos del usuario); los "dato" nunca van arriba.
- **Umbrales para hablar**: constancia con 3 sesiones vencidas; tendencia de fuerza con 3 sesiones en 14 días (estancado: 4 sesiones en 21 días); músculos con 1 semana completa; proteína con 4 días registrados; sueño con 5 noches; readiness con 5 check-ins. Debajo de eso, "Lo que aún no puedo ver" dice qué falta.
- **Lo estimado no cuenta**: solo series reales (`isReal`), como en todo lo demás.
- **Tendencias de 8 semanas** con una línea por métrica (un solo tono, sin doble eje). Las sumas (series, carga de kickboxing) comparan semanas completas; la semana en curso se muestra aparte ("esta semana va en N"), para no leer como caída un lunes.
- **Plan hacia adelante, sin cambiar el programa**: compara las series que el plan da a cada músculo en lo que queda del ciclo 2 con 10-20 por semana (Pelland 2026). Cubierto desde 12, justo desde 9.5, bajo debajo. Para los bajos (pantorrillas y aductores, a propósito en el programa; cuádriceps y pecho rondan 9) sugiere "+ Serie extra" en un ejercicio y día concretos, **solo si la recuperación va bien** (sueño ≥ 7 h, readiness sin caída, sin dolor > 3/10 repetido, carga aguda razonable). Nunca en descargas ni en el pico.
- **Próximo ciclo**: lista de cambios con referencia (volumen 10-16 con prioridad a los músculos con menos series reales, variantes para lo estancado, ángulos de brazo, pliometría 2 veces por semana, kickboxing separado de las pesas, descargas).
- Se verificó contra el artículo el hallazgo de Ojeda-Aravena 2023: mejora de fuerza máxima, salto, cambios de dirección y rendimiento específico (certeza baja a moderada). La velocidad de sprint no se metaanalizó, así que la app no la menciona.
- **Insignia "Nuevo"**: los hallazgos ya vistos se recuerdan en `localStorage` (`loop.analisis.vistos`), no en la base de datos: si se borra, solo vuelven a salir como nuevos.
- En Hoy, una tarjeta "Lo que veo" con el hallazgo principal y un acceso "Análisis"; en Progreso, el bloque de patrones pasa a ser un enlace al Análisis.

## v0.14.0: check-in más certero y discos en libras

Pedido, tras el primer uso: que el check-in sea más certero y se sincronice con el sueño ya registrado ese día, y que la calculadora de discos esté en libras porque el gimnasio está en libras.

### Sueño y check-in sincronizados

- **Causa del problema**: el check-in (y el registro de sueño) leían los datos del día solo en el primer render, antes de que la base respondiera; el campo quedaba vacío aunque ya hubieras registrado el sueño. Ahora ambos formularios esperan los datos del día antes de armarse.
- **En los dos sentidos**: el check-in trae las horas y la calidad del sueño registradas (y dice de dónde salen); guardar el check-in guarda el sueño del día (ya lo hacía); y registrar o corregir el sueño después de hacer el check-in actualiza ese check-in y recalcula su puntaje, color y recomendación, en la misma transacción. Es un cambio que pides tú al corregir el sueño; ningún otro dato se toca.
- Si el sueño se registra en el check-in, el registro de sueño lo muestra al abrirlo.

### Más certero

- **Escalas con ancla en cada punto** (1 Nada, 2 Leve, 3 Moderado, 4 Fuerte, 5 Mucho; y equivalentes para calidad del sueño, estrés y ganas), en vez de solo los extremos. Mismos valores de 1 a 5: los check-ins viejos siguen comparables.
- **Sueño contra la meta del programa** (`targets.sleepH[0]` = 7.5 h) en vez de 8 h fijas: dormir lo que el programa pide ya no resta. Sin meta, la función conserva las 8 h de la fórmula original.
- **Menos de 6 h de sueño topa el puntaje en 74** (amarillo). Se topa el número, no solo el color, para que la disponibilidad de Hoy (que usa el número con los mismos cortes) diga lo mismo que el check-in. Razón: con la fórmula de pesos (sueño 30 de 100), 5 h con todo lo demás bien daban verde.
- **"Lo que más restó"**: las 2 partes que más le quitaron al puntaje (3 puntos o más).
- **Tu normal**: con 7 check-ins o más en las últimas 4 semanas (sin el de hoy ni los de demostración), promedio y desviación. Hoy "lejos" es al menos 8 puntos y al menos una desviación. Es informativo: no cambia el número ni el color (para no romper los cortes del programa), pero lo dice en el resultado.
- Los check-ins guardados no se recalculan con la fórmula nueva (salvo el del día cuyo sueño corrijas).

### Discos en libras

- Ajuste nuevo `plateUnit` (**libras por defecto**, porque tu gimnasio usa libras), con `barLb` (45) y `platesLb` (45, 35, 25, 10, 5 y 2.5; también 55, 15 y 1.25 para elegir). Los ajustes en kg (`barKg`, `plates`) siguen ahí y se usan si eliges kilos.
- **Las cargas siguen en kg** (el programa, las reglas de progresión y el historial están en kg; no se cambian). La calculadora convierte la carga del plan a lb y arma **la carga más cercana que puedes montar** (en empate, la más baja), y dice cuántos kg son de verdad: "En la barra: 200 lb = 90,7 kg · el plan pide 90 kg ≈ 198,4 lb (+0,7 kg)".
- **Series de aproximación** en lb con la misma rampa del programa, llevada a cargas que se pueden armar.
- **Al registrar una serie con barra**, debajo de la carga: "En la barra: 200 lb = 90,7 kg" y un botón "Usar 90,7 kg" para anotar lo que de verdad levantaste. En mancuernas, máquina o polea muestra solo el equivalente aproximado en lb.
- No se agregó registrar en libras: el pedido fue la calculadora, y registrar en lb cambiaría cómo se comparan tus cargas con el plan. Queda como posible siguiente paso.

## v0.15.0: entrenar sin equipo en diciembre y vacaciones

Pedido: analizar el progreso y una opción de rutinas sin equipo "para este diciembre y vacaciones, que se pueda hacer en cualquier lado para no parar".

### Diseño

- **Un programa aparte ("Sin equipo", `cycleId: 'sin-equipo'`)**, armado en código (`src/data/sinEquipo.ts`), no un cambio al ciclo 2: `programa_macrociclo2.json` no se toca. Reusa el modo entreno completo (temporizador, superseries, sustituir, series extra, editar y descartar) dándole a `ProgramScope` este programa cuando la sesión es sin equipo.
- **4 semanas, 3 días (A, B, C)**, porque del 21 de diciembre al 17 de enero hay exactamente 4 semanas antes del ciclo 2. La semana cuenta desde el lunes de la primera sesión sin equipo, con tope en 4; si pasan 21 días o más sin una, el bloque vuelve a la semana 1.
- **Contenido**: cada día junta empuje, jalón, piernas, brazos y algo de potencia (saltos y shadowboxing al principio o al final, sin fallo, para el kickboxing). Volumen semanal en la semana 2: pecho 9, espalda 10, bíceps 10.5, tríceps 13.5, cuádriceps 6, isquios 7.5, glúteos 10.5 (más en las semanas 3 y 4). Las piernas son lo más difícil de cargar sin pesas: unilaterales, nórdico, mochila y RIR 1-2 (no al fallo, por el dolor muscular y la rodilla derecha).
- **Progresión por variantes**: cada ejercicio tiene un patrón "(sin equipo)" con 2 a 5 variantes, para que **Sustituir** (ya existente) sea la escalera de dificultad.
- **Mochila**: los ejercicios con "mochila" en el equipo piden kg opcionales; se muestran como "mochila X kg" o "PC" (peso corporal).
- **Superseries por fila**: campo opcional `superset` en la prescripción (el del ejercicio sigue funcionando). Así un mismo ejercicio puede ir en superserie un día y solo otro.
- **Duración**: 50-60 min estimados con 9 min de calentamiento y enfriamiento. El estimador es conservador (el Día A del ciclo 2 estima 70). Se ofrece la versión exprés (solo 3a/3b y 4a/4b, unos 20-25 min) apoyada en Spiering 2021.
- **El estimador de minutos** cuenta como trabajo el máximo entre 45 s y la duración pedida (el shadowboxing de 2 min). En el ciclo 2 ninguna fila pasa de 45 s: sus estimaciones no cambian.

### Qué cuenta

- **Sí cuenta** para músculos, fatiga y estímulo (Progreso → Músculos, recuperación, Análisis), con el diccionario de ejercicios combinado (`withSinEquipo`; si un id existe en los dos, gana el del ciclo).
- **No cuenta** para la adherencia ni la progresión del ciclo 2 (las sugerencias de carga solo leen sesiones del ciclo 2) ni para récords o 1RM: las series sin equipo guardan `e1rm: null` porque el kg es la mochila.
- **Análisis**: hallazgo "Sin equipo: N sesiones en 4 semanas" y, si pasan 10 días o más sin entrenar fuerza (cualquier sesión real hecha), "N días sin entrenar fuerza" con el atajo a Hoy → Sin equipo.

### Hoy

- **Selector "Dónde entrenas hoy" (Gimnasio / Sin equipo)**. Por defecto sale **Sin equipo** cuando el plan no tiene gimnasio (pretemporada entre ciclos, semana pausada, ciclo terminado) y hoy no toca una sesión del ciclo 1; si no, **Gimnasio**. Lo que elijas vale solo ese día (`localStorage` `loop.donde`, con la fecha), para que mañana vuelva el valor por defecto.
- Con Gimnasio en un día sin sesión del plan aparece un aviso que lleva a Sin equipo. Con Sin equipo en un día de gimnasio aparece "Pausa la semana en Plan" por si es toda la semana.
- Los titulares de transición, pretemporada y pausa mencionan la opción sin equipo.
- Resumen de la sesión sin equipo: "Repeticiones" en vez de "Tonelaje" (el tonelaje con la mochila no dice nada).
- La biblioteca de ejercicios (Guía → Ejercicios) incluye los sin equipo, y su ficha enlaza a Guía → Sin equipo.

### Corrección encontrada en el camino

- **Editar una serie le quitaba el ciclo y el origen** (`cycleId`, `source`): el modo entreno llama `saveSet` con `id` y sin `cycleId`, y `put` reemplazaba el registro entero. Venía de antes, pero con el ciclo 1 importado y ahora sin equipo importa. `saveSet` conserva el ciclo y el origen de la serie anterior o, si no hay, usa el de la sesión. Las series ya afectadas se arreglan **al leer** (`useAllData` toma el ciclo de su sesión), sin escribir en la base de datos.

### Accesibilidad

- Los botones de cada serie tenían un `aria-label` que no incluía el texto visible (axe: `label-content-name-mismatch`). Ahora el nombre accesible es un texto solo para lectores de pantalla seguido de lo visible, y el número de serie visible queda oculto para ellos.

### Análisis del progreso

- La app no puede leer los datos del iPhone desde aquí: el análisis del mensaje de entrega usa lo que está en el repositorio (historial del ciclo 1 y marcas reportadas). El detalle con tus registros reales está en Análisis y Progreso en el iPhone.
