# Columna B
Aplicación pública de estudio para Aprendices, sin cuentas. Monorepo React/TypeScript/Vite y Node.js con contenidos JSON.

## Desarrollo local (Node 22)
Terminal 1: `cd backend && npm start`
Terminal 2: `cd frontend && npm install && npm run dev`
Para producción servir frontend/dist y redirigir /api al backend en el mismo origen.

## Contenido
Editar backend/content/library.json. Las referencias apuntan a sources mediante sourceId, con pageStart/pageEnd o startSeconds/endSeconds. Drive no garantiza saltos directos de página. YouTube abre desde el inicio indicado, sin detenerse al final. No inventar referencias.

Pendientes: PWA, progreso local, búsqueda, importación y validación JSON Schema, CI y despliegue.

## Validación y generación
`cd backend && npm run validate && npm test`. Consultar docs/content-format.md y docs/ai-prompt.md. La posición de lectura se guarda localmente por colección; no se sincroniza.
