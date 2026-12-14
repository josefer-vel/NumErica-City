# Numérica City: Misión ACA Final

Videojuego educativo 2D isométrico para la asignatura de **Análisis Numérico**, diseñado para soportar **+200 estudiantes simultáneos** con Modo Estudiante y Panel Administrativo Docente.

## Arquitectura del Sistema
- **Frontend:** React 19 + TypeScript + HTML5 Canvas 2D isométrico a 60 FPS + Tailwind CSS.
- **Backend & Tiempo Real:** Node.js + Express (`server.ts`) + WebSockets (`ws`) en puerto `3000`.
- **Base de Datos:** SQLite en modo `WAL` (`PRAGMA journal_mode = WAL`, `busy_timeout = 5000`) mediante `node:sqlite`, optimizada para alta concurrencia de +200 jugadores y almacenamiento seguro de evidencias en `data/uploads/`.
- **Generación de Documentos:** `jsPDF` + `jspdf-autotable` (Informe PDF formal para Cdigital con capturas de GeoGebra incrustadas) y `SheetJS / xlsx` (plantilla editable de 4 pestañas para estudiantes y reporte de calificaciones 1.0–5.0 con fórmulas automáticas para el docente).

## Configuración y Despliegue (+200 Estudiantes / 3 Semanas)

1. **Variables de entorno (opcionales para producción):**
   - `TEACHER_ADMIN_PASSCODE`: Clave secreta para el Panel Docente (si se deja vacía, el docente puede reclamarla directamente desde el primer ingreso en pantalla).
   - `SESSION_SECRET`: Clave privada de firma HMAC para tokens de sesión.

2. **Instalación y ejecución local:**
   ```bash
   npm install
   npm run dev
   ```
   El servidor inicia en `http://localhost:3000`.

3. **Compilación y despliegue en producción (Cloud Run / VPS Node 22+):**
   ```bash
   npm run build
   NODE_ENV=production npm start
   ```
   Asegúrate de montar un volumen persistente en `/app/data` si despliegas en contenedores efímeros para conservar `numerica_city.db` y las capturas en `data/uploads/` durante las 3 semanas de la actividad.
