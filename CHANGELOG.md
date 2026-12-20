# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). Versiones con [SemVer](https://semver.org/lang/es/).

## [0.15.0] - 2026-12-20

### Agregado

- **Entrenar sin equipo**: un bloque de 4 semanas y 3 sesiones por semana (empuje y cuádriceps; cadena posterior y jalón; atleta y brazos) con el piso, una silla, una mesa y una mochila opcional. Usa el modo entreno de siempre: temporizador, superseries, sustituir por variantes más fáciles o difíciles y series extra.
- En Hoy, **"Dónde entrenas hoy" (Gimnasio / Sin equipo)**. Entre ciclos y en semanas pausadas sale Sin equipo; el cambio vale solo por ese día.
- Opción exprés: solo las superseries (20-25 min).
- Las series sin equipo cuentan en Músculos, recuperación y Análisis ("Sin equipo: N sesiones en 4 semanas"; aviso tras 10 días sin entrenar fuerza). No cuentan como sesiones del ciclo 2 ni para récords.
- Guía → **Sin equipo**, y la sección 13 de La ciencia aplicada a ti con 5 referencias nuevas.
- Los ejercicios sin equipo están en la biblioteca de ejercicios.

### Cambiado

- El resumen de una sesión sin equipo muestra repeticiones en vez de tonelaje.
- Los titulares de Hoy entre ciclos y en pausa mencionan la opción sin equipo.

### Corregido

- Editar una serie ya registrada le quitaba su ciclo y su origen. Ahora se conservan, y las series afectadas se leen bien sin tocar la base de datos.
- Accesibilidad: el nombre de los botones de cada serie incluye lo que se ve en pantalla.

### Pruebas

- Unitarias: programa sin equipo válido sin tocar el ciclo 2, músculos y variantes, volumen por semana, duración, RIR, semana del bloque y reinicio, sesiones de la semana, series sin 1RM, editar una serie conserva su ciclo, hallazgos del Análisis.
- E2E: sesión sin equipo completa desde Hoy (mochila, sustituir, resumen, Hoy, Gimnasio, Análisis); accesibilidad del modo entreno sin equipo; las pruebas entre ciclos eligen Gimnasio.

## [0.14.0] - 2026-12-10

### Agregado

- **Calculadora de discos en libras** (por defecto): arma la carga en lb más cercana a la del plan y dice cuántos kg son ("En la barra: 200 lb = 90,7 kg"). Cambia entre lb y kg en la misma calculadora o en Ajustes → Gimnasio (barra y discos en lb).
- Series de aproximación en lb.
- Al registrar una serie con barra: su equivalente en lb y "Usar 90,7 kg" para anotar lo que de verdad levantaste.
- Check-in: cada número de las escalas tiene su palabra (1 Nada … 5 Mucho), "Lo que más restó" y, con 7 check-ins, cómo estás frente a tu normal.

### Cambiado

- **El check-in trae el sueño que ya registraste** ese día (horas y calidad) y dice de dónde sale. Registrar o corregir el sueño después actualiza el check-in del día y su puntaje.
- El sueño del check-in se mide contra la meta del programa (7.5 h), y con menos de 6 h el día no sale verde (tope 74).

### Corregido

- El check-in y el registro de sueño salían vacíos aunque ya hubiera datos del día (leían antes de que la base respondiera).

### Pruebas

- Unitarias: lb ↔ kg, carga armable más cercana (lb y kg), rampa en lb, sueño contra la meta, tope por sueño corto, qué restó, tu normal, sueño → check-in sincronizado.
- E2E: el check-in trae el sueño y se actualiza al corregirlo; calculadora en libras; accesibilidad del check-in.

## [0.13.0] - 2026-12-08

### Agregado

- **Describir la comida**: en Registrar → Comida escribe lo que comiste ("arroz con pollo, ensalada y un jugo", "2 huevos con arepa", "almuerzo ejecutivo") y la app estima la proteína, con porciones caseras, rango, fuente (USDA, ICBF 2017 o receta típica) y las palabras que no reconoció. Sin pesar nada; se corrige con − / + y se puede volver a abrir. "Repetir" guarda de nuevo un plato en un toque, y hay Hoy/Ayer.
- **Análisis** (Hoy → Análisis): un analista en el iPhone, sin internet, que revisa constancia, fuerza, potencia y kickboxing, músculos, brazos, cuerpo, comida y recuperación. Cada hallazgo dice qué haría, con cuántos datos y qué tan seguro es; sin datos suficientes dice qué le falta.
- **Tendencias de 8 semanas** (series, básicos, peso, brazo, proteína, sueño, readiness, kickboxing).
- **Tu plan hacia adelante**: series que el plan le da a cada músculo frente a 10-20 por semana, series extra concretas para los que se quedan cortos (solo si te recuperas bien, sin cambiar el programa) y una lista para el próximo ciclo, con referencias.
- "Lo que veo" en Hoy: el hallazgo principal del Análisis.
- Ajustes → Comida: "Solo proteína" (por defecto) o "Proteína y calorías".
- Guía: cómo registrar sin pesar, por qué solo proteína, y tres secciones nuevas de ciencia (todos los músculos, atleta, qué es el Análisis).

### Cambiado

- La comida muestra **solo la proteína** por defecto, con "Mínimo cubierto. Lo demás, come tranquilo." Las calorías siguen guardadas y se pueden activar.
- Los días con platos estimados no alimentan el modelo de calorías.
- Progreso: los patrones pasan al Análisis.

### Datos

- Campos opcionales nuevos en las comidas (`estimated`, `items`, `veg`) y en ajustes (`nutritionMode`). Nada existente se modifica.

### Pruebas

- Estimador: conectores, platos compuestos, gramos y tamaños, palabras desconocidas, prioridad de tus comidas, valores de referencia.
- Análisis: constancia, pendiente de fuerza, promedios por músculo con semanas completas, proteína sin calorías, dolor y sueño frenan las extras, plan hacia adelante, tendencias, sin datos no inventa.
- E2E: describir un plato y corregir la porción; el Análisis abre sin datos; accesibilidad del Análisis.

## [0.12.0] - 2026-12-08

### Agregado

- **Disponibilidad** en Hoy: % para gym y para kickboxing (alta, media, baja) a partir de tu check-in, de los músculos aún cargados y de si entrenaste gym ayer. Sin check-in no hay número. "Por qué" muestra de qué se compone y cómo se calcula.
- **Entreno rápido**: la sesión de la semana compacta y una fila de kickboxing (registrar clase y reloj de rounds).
- **Tu día**: agua (+600 ml a un toque), creatina, proteína, calorías, sueño y peso en filas con barra fina.

### Cambiado

- Hoy, rediseñado: más limpio, pocos colores y el detalle a un toque. La recomendación del día va arriba en una línea.
- El mapa de estímulo ya no está en Hoy (sigue en Progreso → Músculos).

### Pruebas

- Disponibilidad: sin check-in no hay número, cortes, restas de gym (músculos de la sesión, gym ayer) y de kickboxing (articulaciones, piernas), y nunca baja de 0.
- E2E: Hoy con check-in (medidores, porqué, entreno rápido y creatina en 1 toque); accesibilidad de los medidores.

## [0.11.0] - 2026-12-08

### Agregado

- **Series extra**: "+ Serie extra" en cada ejercicio durante el entreno (y al editar). Cuentan para récords, gráficas y músculos, pero no para las reglas de progresión.
- **Editar una sesión terminada**: el resumen muestra lo que hiciste y "Editar sesión" (corregir o borrar series, agregar extras, cambiar fecha, duración, RPE y notas).
- **Borrar o descartar una sesión** que no hiciste ("No la hice: descartar" en curso, "Borrar" terminada), con confirmación y deshacer. Si era el entreno que arrancó el ciclo 2, ofrece volver a la fecha de inicio de antes.
- Borrar una serie tiene deshacer.

### Cambiado

- La cabecera del entreno y el resumen dicen cuántas series extra hiciste.
- Columna `extra` en el CSV de series.

### Pruebas

- Borrar y deshacer (sesión, series y sugerencias pendientes; lo aceptado se queda), nunca borrar ni mover lo importado, cambiar la fecha, y series extra fuera de las reglas de progresión.
- E2E: serie extra, editar una sesión terminada (borrar serie con deshacer, cambiar RPE), descartar la S17 del ciclo 1 con deshacer, y descartar el entreno que arrancó el ciclo 2.
- E2E más estable al tocar todas las series.

## [0.10.0] - 2026-12-08

### Agregado

- **Registrar la semana 17 del ciclo 1**: en Hoy, "Tu entreno" entre ciclos tiene "Ciclo 1 · S17" / "Ciclo 2 · S1". Al empezar eliges "La hago hoy" o "Ya la hice" y la fecha. También desde Plan → Ciclo 1 → "Registrar esta sesión". Lo estimado se queda y sigue sin contar; lo registrado cuenta.
- **Progreso → Músculos** (primera pestaña): mapa del cuerpo en 3 modos (esta semana, promedio de 4 semanas, recuperación), detalle por músculo (series, frecuencia, cercanía al fallo, 8 semanas, ejercicios y su progreso, veredicto) y tabla de todos los músculos.
- **Brazos**: bíceps y tríceps frente a lo que pide el plan, tus ejercicios de brazo y la medida del brazo con su tendencia.
- **Medida del brazo**: + → Brazo (cm, con protocolo de medida). Columna nueva en el CSV del diario.
- **Guía → La ciencia aplicada a ti**: revisión de la evidencia (volumen, frecuencia, RIR, brazos, descanso, kickboxing y pesas, nutrición) con referencias.

### Cambiado

- Progreso abre en Músculos. El selector Ciclo 1 / Ciclo 2 / Todo solo sale en Fuerza.
- Los ejercicios del ciclo 1 que no están en el ciclo 2 cuentan en sus músculos.

### Corregido

- Empezar una sesión podía crear dos sesiones iguales; ahora es atómico.

### Pruebas

- Métricas por músculo (series fraccionales, promedio de semanas completas, frecuencia, RIR, tendencia por ejercicio, rango del plan) y sesión única con dos llamadas a la vez.
- E2E: registrar el Día C de la S17 con fecha pasada, y Progreso → Músculos con la medida del brazo.

## [0.9.1] - 2026-12-08

### Corregido

- Antes del ciclo 2 (pretemporada y transición) no había cómo empezar un entreno desde Hoy. Ahora sale "Tu entreno" con el Día A, B y C de la semana 1; al empezar, una confirmación arranca el ciclo 2 esta semana y abre la sesión. En el Plan, "Empezar el Ciclo 2 con esta sesión" en la semana 1.

### Pruebas

- E2E: antes del ciclo 2 se empieza el Día B desde Hoy y el Día C desde el Plan.

## [0.9.0] - 2026-12-07

### Agregado

- **Cualquier sesión de la semana, cuando quieras**: botones Día A / B / C en Hoy y "Hacer esta sesión hoy" en el Plan.
- **Termo de 600 ml**: "+600 ml · termo" en Hoy y en el registro rápido (1 toque, con deshacer); el tamaño se cambia en Ajustes → Tu semana.
- **Estímulo de la semana**: mapa del cuerpo (frente y espalda) con las series efectivas de cada músculo frente a lo que planea el programa esa semana; detalle al tocar un músculo. En Hoy y en Progreso → Volumen.
- **Recuperación**: vista del mapa con músculos frescos, recuperando o cargados según tus series de los últimos 3 días.
- **Recomendación del día**: entrena, suave o descansa, con el porqué y su fuente (programa, check-in o tus datos), y otra sesión si la elegida carga músculos que siguen cargados.
- **Reloj**: descanso con anillo y pantalla completa durante la sesión, descanso a mano, y página Reloj con rounds para kickboxing (preajustes, pausa, tonos y 3-2-1).

### Cambiado

- La tarjeta de entreno de Hoy ahora es "Tu entreno" (recomendación + botones); se quitó "Elegir otra sesión".
- La barra de descanso dice qué sigue con carga y repeticiones.
- "Próximo" en Hoy solo aparece fuera del ciclo activo.

### Pruebas

- Estímulo, recuperación y recomendación (descansa tras entrenar ayer, sugiere otra sesión si hay músculos cargados, check-in rojo, sparring, sueño), y reloj de rounds (fases, pausa, fin).
- E2E: un sábado se elige el Día C y se empieza, descanso a mano, sesión desde el Plan, termo en 1 toque, y Reloj a pantalla completa sin chocar con la isla del iPhone 17 Pro.

## [0.8.0] - 2026-12-07

### Agregado

- **Entrena los días que puedas**: Hoy muestra la sesión que te falta de la semana cualquier día ("Te falta la del lunes · hazla hoy", "¿Vas al gym hoy? Adelanta la del miércoles"), cuántas llevas ("Semana: 1/3 sesiones") y "Elegir otra sesión".
- **Empezar el Ciclo 2 esta semana** desde la pretemporada o la transición, con confirmación; mueve la fecha de inicio sin borrar nada.
- Ajustes → **Tu semana**: qué días vas al gym (3), al kickboxing o ninguno; fecha en que empiezas kickboxing (antes cuenta como descanso) y dosis de creatina. En la tarjeta de kickboxing de Hoy, "Aún no empiezo" lo fija en un toque.
- **Modelo de energía que aprende tu gasto real** (filtro de Kalman con tus pesajes y tus días de comida completos): gasto ± incertidumbre, confianza, meta de calorías para subir y gráfica en Progreso → Nutrición; barra de calorías en Hoy.
- Comida: kcal en cada registro y en la biblioteca, lápiz para poner las kcal de una comida (completa los registros pasados que no tenían), "Ya registré todo lo de hoy" y aviso de comidas sin kcal.

### Cambiado

- Creatina: 3 g por defecto (lo que tomas), configurable.

### Corregido

- Las plantillas de comida podían aparecer repetidas en la biblioteca.
- La etiqueta de la fecha de kickboxing en Ajustes ya no incluye el botón ni la ayuda.

### Pruebas

- Semana flexible (sesión hecha otro día, sin reutilizar sesiones, semana tipo propia, kickboxing desde), modelo de energía (converge, ignora días incompletos, compensa registro de menos), siembra concurrente sin duplicados y kcal que solo completa lo que faltaba.
- E2E: un sábado se hace la sesión que faltaba eligiendo otra y luego aparece "Continuar entreno".

## [0.7.0] - 2026-12-04

### Agregado

- **Historial del Macrociclo 1**: tarjeta "Importa tu Macrociclo 1" en Hoy (17 semanas, 51 sesiones, 3 mediciones, 5 marcas), importación en un toque, idempotente y que se deshace desde Ajustes. Las sesiones quedan como _estimadas_ (rangos al valor menor, RIR = 10 − RPE mayor), las marcas que reportaste como _reportadas_ y el press inclinado de la semana 14 con tus 82.5 kg × 5. Las mediciones solo entran en días sin registro tuyo y quedan marcadas como aproximadas.
- **Revisa tu ciclo 1** (Progreso): semana por semana, "Así fue" o "Cambiar" (kg, reps, RIR) en las series clave, con "Semanas revisadas: n/17". Se puede dejar a medias.
- Progreso con selector **Ciclo 1 · Ciclo 2 · Todo**: e1RM estimado (punteado), reportado y confirmado (puntos), registrado (línea), plan y meta S15, franja de transición y leyenda. Proyección del peso a la meta. Tarjeta "Ciclo 1 en números" y tablero de récords con la fuente (línea base, reportado, confirmado o registrado) y "Completar reps" para las marcas sin repeticiones.
- Plan → **Ciclos**: el Macrociclo 1 en solo lectura con los días reales de la semana.
- Hoy: la última sesión del ciclo 1 (viernes de la semana 17) se registra de verdad; entre el 5 de diciembre y el inicio del Ciclo 2, tarjeta de **Transición** con los días que faltan y lo mejor del ciclo 1.
- Ajustes → **Pantalla**: zonas seguras medidas, viewport, densidad, modo app y versión. Ajustes → **Macrociclo 1**: mover la fecha de inicio, importar o deshacer.
- Pantallas de inicio para el iPhone 17 Pro y 17 Pro Max.

### Cambiado

- **Diseño para el iPhone 17 Pro y la Dynamic Island**: un solo cromo superior (franja detrás de la barra de estado + avisos apilados debajo), títulos grandes que se compactan al desplazar, botones de esquina de 44 px a 8 px de la zona segura, hojas y temporizador por encima de la barra de inicio, esquinas concéntricas con la pantalla, `100dvh` y sin rebote que muestre el fondo.
- El aviso de nueva versión recomienda exportar un respaldo antes de actualizar (con botón) y no deja actualizar durante un entreno.
- Sesiones del Plan como tarjetas en el iPhone (la tabla se cortaba), check-in alineado, agua con 1 decimal y creatina como check.

### Corregido

- Las clases de zona segura ya no se pisan con el padding (`pt-*`/`pb-*`); una prueba lo impide en adelante.
- Estados vacíos y avisos que quedaban bajo la isla; doble zona segura con el aviso de sesión en curso.
- Etiquetas del diagrama de bloques encimadas, texto de vibración en Ajustes, `theme-color` inconsistente (ahora oscuro y claro).

### Pruebas

- Migración de la base de v0.6.0 a v0.7.0 con datos de ejemplo: todo queda idéntico y solo se agregan `cycleId` y `source`.
- Historial: exactamente 51 sesiones, cargas iguales al JSON, sin duplicados al reimportar, deshacer conserva lo tuyo.
- E2E "iPhone 17 Pro" (WebKit, 402×874, DPR 3) con la zona segura simulada: recorre todas las pantallas y estados, arriba y desplazado, y falla si algo choca con la isla, la barra de estado o la de inicio. Las capturas quedan como artefacto del workflow.

## [0.6.0] - 2026-12-04

### Cambiado

- Nuevo diseño "glass" inspirado en Apple: fondo con luz de color difusa, tarjetas translúcidas con desenfoque, barra de pestañas flotante, hojas y avisos de vidrio, títulos grandes, listas agrupadas tipo iOS, controles segmentados y la fuente del sistema (SF Pro en el iPhone). Funciona en tema oscuro y claro.
- Temporizador de descanso como barra flotante de vidrio; series hechas en verde con check redondo.
- Colores de anillos y gráficas con la paleta del sistema de Apple.
- Cada pantalla abre arriba en vez de conservar el desplazamiento de la anterior.

### Corregido

- **La app fallaba al terminar el registro si la fecha de inicio era futura** (pretemporada): Hoy leía los ajustes antes de que cargaran (`Cannot read properties of null (reading 'startDate')`). Ahora los ajustes, el calendario y los ajustes de carga se cargan una sola vez para toda la app y ninguna pantalla los ve vacíos.
- E2E nueva con 4 casos de registro (pretemporada, ciclo en curso, inicio que no es lunes, ciclo terminado) que recorre todas las pantallas sin errores.

## [0.5.0] - 2026-12-04

### Agregado

- Tus datos: Ajustes (perfil, barra y discos, horarios, tema, sonido), exportar/importar JSON validado con Zod (fusionar o reemplazar) y CSV de sesiones, series, días y comidas.
- Respaldo cifrado en GitHub (AES-GCM 256, PBKDF2-SHA-256 600 000 iteraciones) con lista de respaldos y restauración; token opcionalmente cifrado.
- Calendario `.ics` con las 48 sesiones y el kickboxing, alarma 60 minutos antes.
- Fotos de progreso con fantasma, temporizador y comparador antes/después.
- Datos de demostración (6 semanas) que se borran con un toque.
- Almacenamiento persistente y uso; borrar todos los datos con doble confirmación.
- Pruebas: cifrado, ida y vuelta respaldo → restauración, frase errada, CSV, demo. E2E con Playwright (iPhone 13) y axe, también en CI.

### Corregido

- Hoy podía fallar en el primer render (plan del día aún no calculado).
- Accesibilidad: nombres de los anillos de Hoy, contraste del diagrama de bloques, tablas desplazables enfocables, atributos ARIA de pestañas y radios.
- Límite de errores: una pantalla que falla ya no deja la app en blanco.

## [0.4.0] - 2026-12-03

### Agregado

- Guía offline: capítulos del manual, instalación, atajos de iOS, respaldo y biblioteca de ejercicios con buscador.

## [0.3.0] - 2026-12-03

### Agregado

- Progreso: e1RM real vs plan vs meta, récords, peso con tendencia y proyección, composición y FFMI, proteína, agua, creatina, sueño, readiness, sRPE y ACWR, volumen por músculo, hallazgos.
- Revisión semanal con "Copiar resumen para Claude".

## [0.2.0] - 2026-12-03

### Agregado

- Registro diario (hoja +, agua, comida con plantillas y escáner, peso, grasa, cintura, sueño, creatina, kickboxing) y check-in con readiness.
- Entreno guiado completo y motor de progresión con sugerencias reversibles.

## [0.1.0] - 2026-12-03

### Agregado

- Cimientos: Vite + React + TS, PWA instalable y offline, íconos, despliegue en GitHub Pages, onboarding.
- Plan: validación del JSON, motor de calendario con festivos de Colombia, pantallas Plan y Hoy.
