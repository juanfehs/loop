# Respaldo cifrado en GitHub

Loop puede guardar una copia cifrada de tus datos en un repositorio **privado** de tu cuenta de GitHub. El cifrado ocurre en el iPhone con tu frase (AES-GCM de 256 bits, clave derivada con PBKDF2-SHA-256 y 600 000 iteraciones): GitHub solo ve texto ilegible. Sin la frase nadie puede leerlo, ni tú: guárdala en tu gestor de contraseñas.

### 1. Crea el repositorio privado

1. Entra a github.com, toca **+** → **New repository**.
2. Nombre: `loop-data`. Marca **Private**. No agregues README.
3. Toca **Create repository**.

### 2. Crea un token con permiso mínimo

1. En GitHub ve a **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
2. Nombre: "Loop respaldo". Expiración: la que prefieras (por ejemplo 1 año; anota la fecha para renovarlo).
3. **Repository access**: **Only select repositories** → elige `loop-data`.
4. **Permissions** → **Repository permissions** → **Contents**: **Read and write**. No actives nada más.
5. Toca **Generate token** y copia el token (empieza por `github_pat_`). Solo se muestra una vez.

### 3. Configúralo en Loop

1. Abre **Ajustes** → **Datos y copias** → **Respaldo cifrado en GitHub**.
2. Escribe tu usuario de GitHub, deja el repositorio `loop-data` y pega el token.
3. Opcional pero recomendado: protege el token con una frase para que no quede en texto plano en el iPhone.
4. Toca **Respaldar ahora** y escribe tu frase de cifrado.

Cada respaldo crea `backups/AAAA-MM-DD_HHmm.json.enc` y actualiza `backups/latest.json.enc`. Las fotos solo se incluyen si activas **Incluir fotos**.

> **Qué nunca sale del iPhone**
>
> - El token: se guarda solo en este dispositivo y no va en exportaciones ni en respaldos.
> - Tu frase de cifrado: no se guarda en ninguna parte.
> - Loop no usa analítica ni servidores propios. Solo se conecta a GitHub (respaldo) y a Open Food Facts (escáner).

### Restaurar

En un iPhone nuevo: instala Loop, ve a **Ajustes** → **Datos y copias** → **Respaldo cifrado en GitHub**, configura usuario y token, toca **Restaurar** y escribe la frase. Si la frase está mal, la restauración falla sin tocar tus datos.

### Alternativa sin GitHub

**Ajustes** → **Datos y copias** → **Guardar respaldo en Archivos (JSON)** guarda un archivo con todos tus datos, sin cifrar. Elige una carpeta de iCloud Drive. Para volver, usa **Importar archivo**: antes de fusionar, Loop te muestra qué se agrega y qué se queda como está.

### Copias automáticas en el teléfono

Antes de actualizar su base de datos, importar un archivo o cambiar muchos registros a la vez, Loop guarda una copia completa. Si no puede, no cambia nada y te avisa. Las encuentras en **Ajustes** → **Datos y copias** → **Copias de seguridad en este dispositivo**, donde puedes recuperar una o guardarla en Archivos.

Viven en el mismo teléfono: si borras la app o lo pierdes, se van con él. No reemplazan tu respaldo.
