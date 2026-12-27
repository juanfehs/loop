# Atajos de iOS y enlaces directos

Loop tiene direcciones que abren una acción directa:

| Acción                | Dirección                |
| --------------------- | ------------------------ |
| Check-in de la mañana | `#/checkin`              |
| Entreno de hoy        | `#/entreno/hoy`          |
| Sumar 500 ml de agua  | `#/registro/agua?ml=500` |
| Registrar peso        | `#/registro/peso`        |
| Registrar comida      | `#/registro/comida`      |
| Revisión semanal      | `#/revision`             |

Antepón `https://juanfehs.github.io/loop/` a cada una.

> **Limitación de iPhone**
> iOS abre los enlaces en Safari, no en la app instalada, y los datos de Safari están separados de los del ícono. Por eso los enlaces directos sirven sobre todo dentro de la app instalada, en un computador o en Android. Para el iPhone, usa la automatización de aviso de abajo y abre Loop desde el ícono: la tarjeta de check-in aparece arriba en Hoy.

### Aviso de check-in todos los días a las 6:30

1. Abre la app **Atajos** y ve a la pestaña **Automatización**.
2. Toca **+** (o **Nueva automatización**) y elige **Hora del día**.
3. Pon **6:30**, repetir **Diariamente** y marca **Ejecutar inmediatamente**.
4. Toca **Nuevo atajo en blanco** y agrega la acción **Mostrar notificación** con el texto "Check-in en Loop (30 s)".
5. Guarda. Cada mañana verás el aviso; abre Loop desde el ícono y toca la tarjeta de check-in.

Si algún día usas Loop desde Safari en vez del ícono (no recomendado), puedes cambiar la acción por **Abrir URLs** con `https://juanfehs.github.io/loop/#/checkin`.

### Recordatorios de entreno

En **Ajustes → Tu programa** puedes descargar un archivo de calendario (`.ics`) con las 48 sesiones y las clases de kickboxing, con alarma 60 minutos antes. Ábrelo en el iPhone y toca **Agregar todo** para meterlo en Calendario.
