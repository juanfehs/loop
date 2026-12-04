# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). Versiones con [SemVer](https://semver.org/lang/es/).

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
