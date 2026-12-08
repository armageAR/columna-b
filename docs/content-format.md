# Formato de contenidos v1

Archivo JSON UTF-8. Raíz: schemaVersion (1), sources (array), collections (array). Cada colección contiene id, title, description opcional, questions. Cada pregunta: id globalmente único, question, answer, comment opcional, references (array, puede estar vacío).

Fuentes: id, type (book, pdf, youtube, web, podcast), title, author y edition opcionales, url HTTP(S) obligatoria excepto para book. Cada referencia contiene sourceId y, para libros/PDF, pageStart y opcional pageEnd; para YouTube/podcast, startSeconds y opcional endSeconds. Los números de página se refieren a la edición citada; Drive no garantiza abrir en esa página. Los segundos empiezan en cero. El fin se muestra como información, no detiene el reproductor. Los textos son planos en esta versión.

Usar identificadores estables en minúsculas ASCII, números y guiones. Validar con cd backend && npm run validate. El validador comprueba estructura, IDs, referencias y rangos, no la veracidad bibliográfica ni disponibilidad de enlaces.
