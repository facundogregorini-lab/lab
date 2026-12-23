# Olimpiadas Mundiales El Regreso
Aplicación móvil familiar para registrar récords, coronas, desafíos y marcas personales. Incluye Salón de la Fama, cronómetro de 100 metros y Comité Olímpico. No publica marcas de ejemplo.

## Desarrollo
```sh
npm ci
npm test
npm run build
```
Crear una base Neon dedicada, aplicar `schema.sql`, y provisionar Neon Auth (Better Auth). Configurar las cuatro variables de `.env.example` únicamente en el entorno del servidor; nunca en Git. Agregar el dominio Vercel a los dominios de confianza de Neon Auth. Usar correo OTP (sin clave) con el proveedor de correo de Neon; para entregabilidad en producción configurar SMTP propio. El inicio de sesión recupera el perfil por ID de usuario autenticado, no por nombre. El administrador se compara exclusivamente con el correo verificado indicado en `OLYMPIC_ADMIN_EMAIL`.

## Reglamentos
Todas las marcas y coronas se envían pendientes con fotografía obligatoria (JPG comprimido localmente; la API comprueba tamaño y formato). Las coronas se cuentan por campeonato o desafío aprobado y vencen a los 365 días a la medianoche argentina. Los desafíos se registran antes de abrir WhatsApp y se bloquean por 365 días por desafiante, campeón y disciplina; el usuario elige el contacto y confirma el envío en WhatsApp. El cronómetro utiliza el reloj monotónico del dispositivo, pero el resultado sigue siendo manual y requiere la validación de una prueba. Todas las operaciones privilegiadas se verifican en el servidor. Las rectificaciones guardan auditoría. Las pruebas solo se sirven a usuarios autenticados con permiso para ver el registro.

Acceso: cualquier persona puede registrarse con su propio correo, nombre y el código OTP enviado al correo. No se requiere una invitación del Comité. Los historiales y pruebas solo están disponibles tras verificar el correo y crear un perfil; las funciones administrativas permanecen reservadas al correo del Comité.

## App instalable y administración
La PWA cuenta con manifest, iconos de la pintura de El Regreso y un service worker que solo conserva la página de aviso sin conexión. Las sesiones, fotografías, marcas y solicitudes nunca se guardan en la caché del service worker. En iOS se agrega desde Safari (Compartir → Agregar a inicio); los navegadores compatibles pueden ofrecer la instalación directamente. Registrar resultados exige conexión.

El CTA **Comité Olímpico** se presenta únicamente al correo administrador verificado. Separa solicitudes pendientes, registros (incluidos rechazados y anulados) y disciplinas. Los registros pendientes o aprobados permiten rectificar marca, fecha y comentario con motivo obligatorio y auditoría. La foto original y el participante se conservan. La edición de disciplinas permite corregir nombre, icono y descripción; la modalidad y unidad quedan congeladas una vez que existen registros o desafíos.

La sección Récords muestra exclusivamente marcas aprobadas de disciplinas medibles, con ranking histórico ordenado por el criterio de la disciplina; las coronas y su lógica de desafíos aparecen separadamente. El cronómetro solo se abre al desafiar una marca cronometrada, permite finalizar y transfiere el tiempo al formulario. El Comité puede cambiar participante y persona que figura como quien cargó el registro, disciplina, tipo, fecha, marca, rival, comentario y foto. Las identidades nuevas ingresadas por nombre se crean como participantes manuales, sin cuenta de acceso asociada hasta una futura vinculación. Si se reemplaza la foto, la auditoría conserva las huellas SHA-256 de ambas versiones. Los desafíos vinculados requieren desvinculación explícita antes de modificar sus participantes, disciplina o tipo.

Cada disciplina tiene un tipo de competencia configurable por el Comité: récord, corona o ambas. Solo se muestran y admiten nuevas solicitudes y desafíos del tipo habilitado. Si se deshabilita una modalidad, no se borran sus resultados anteriores; las solicitudes pendientes requieren reactivar el tipo o rectificarlas antes de su aprobación. Las disciplinas con marcas numéricas mantienen sus unidades y criterios de medición. Aplicar `migrations/002_discipline_competition_mode.sql` a las instalaciones existentes antes de desplegar esta versión. Los desafíos de corona generan un mensaje personalizado para compartir en WhatsApp; la persona elige el contacto y confirma el envío.

## Notificaciones de actividad
Aplicar `migrations/006_push_notifications.sql` antes del despliegue. Generar una pareja estable de claves VAPID Web Push y configurar `VAPID_PUBLIC_KEY` y `VAPID_PRIVATE_KEY` únicamente en el servidor. No rotarlas innecesariamente: los dispositivos tendrán que volver a suscribirse. La app instalada ofrece activar o rechazar los avisos en cada dispositivo; el perfil permite cambiar la elección y enviar una prueba. En iOS se requiere la app agregada a inicio y un sistema compatible con Web Push. Las mutaciones relevantes guardan el evento y sus entregas en la misma transacción; después del commit se despachan en segundo plano. Los errores transitorios se reintentan con actividad posterior y las suscripciones expiradas se desactivan. No se generan avisos por navegación ni carga de archivos.

## Aceptación de desafíos
Aplicar `migrations/007_challenge_acceptance.sql` antes de desplegar. Abrir un desafío no equivale a aceptarlo: el WhatsApp apunta al desafío concreto y el campeón autenticado puede confirmar; el Comité puede confirmar la respuesta externa de un titular manual. La aceptación es independiente del estado de resolución del resultado. Se registra fecha, autor y origen; solo la primera aceptación genera el evento push para todos los dispositivos habilitados. Todos los participantes pueden ver los desafíos vigentes y su estado desde Coronas.
