# Prueba: carruseles aleatorios y cliente Supabase compartido

## Cambios
- El carrusel deja de descargar todas las páginas de `cards` y solicita hasta 24 filas mediante `get_random_featured_cards`.
- La selección sigue siendo aleatoria en cada carga, con filtro opcional por categoría.
- Se excluyen los tres nombres reservados de “Producto al azar”.
- La función SQL usa `SECURITY INVOKER`; las políticas RLS de `cards` siguen aplicándose.
- El cliente Supabase del navegador se convierte en singleton para evitar instancias repetidas durante renders.

## Activación en entorno de prueba
1. Aplicar la migración `20261206190000_random_featured_cards.sql` únicamente en una rama/proyecto Supabase de desarrollo.
2. Desplegar esta rama de GitHub a un Preview Environment conectado a esa rama de Supabase.
3. Verificar ambos carruseles, incluido el carrusel con `categoryId`, y recargar varias veces para confirmar que la muestra cambia.
4. Revisar que no aparezcan productos sin stock, no publicados ni “Producto al azar”.
5. Comparar en Network/Logs: antes, múltiples solicitudes paginadas a `/rest/v1/cards`; después, una llamada RPC por carrusel y carga.

## Nota de rendimiento
El inventario actual consultado contiene 666 filas (627 elegibles). `ORDER BY random()` es una primera implementación simple y apropiada para medir en este tamaño. No debe asumirse que escalará igual con decenas o cientos de miles de filas; medir tiempo de ejecución y carga de Postgres antes de ampliar.
