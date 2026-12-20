# Olimpiadas Mundiales El Regreso
Aplicación móvil familiar para registrar récords, coronas, desafíos y marcas personales. Incluye Salón de la Fama, cronómetro de 100 metros y Comité Olímpico. No publica marcas de ejemplo.

## Desarrollo
```sh
npm ci
npm test
npm run build
```
Crear una base Neon dedicada, aplicar `schema.sql`, y provisionar Neon Auth (Better Auth). Configurar las cinco variables de `.env.example` únicamente en el entorno del servidor; nunca en Git. Agregar el dominio Vercel a los dominios de confianza de Neon Auth. Usar correo OTP (sin clave) con el proveedor de correo de Neon; para entregabilidad en producción configurar SMTP propio. El inicio de sesión recupera el perfil por ID de usuario autenticado, no por nombre. El administrador se compara exclusivamente con el correo verificado indicado en `OLYMPIC_ADMIN_EMAIL`.

## Reglamentos
Todas las marcas y coronas se envían pendientes con fotografía obligatoria (JPG comprimido localmente; la API comprueba tamaño y formato). Las coronas se cuentan por campeonato o desafío aprobado y vencen a los 365 días a la medianoche argentina. Los desafíos se registran antes de abrir WhatsApp y se bloquean por 365 días por desafiante, campeón y disciplina; el usuario elige el contacto y confirma el envío en WhatsApp. El cronómetro utiliza el reloj monotónico del dispositivo, pero el resultado sigue siendo manual y requiere la validación de una prueba. Todas las operaciones privilegiadas se verifican en el servidor. Las rectificaciones guardan auditoría. Las pruebas solo se sirven a usuarios autenticados con permiso para ver el registro.

Privacidad: el Comité puede copiar desde su perfil un enlace de invitación familiar. Los invitados que abren ese enlace solo ingresan correo, nombre y código OTP; quienes no recibieron invitación no pueden acceder a historiales ni pruebas. El código secreto se configura en el servidor.

## App instalable y administración
La PWA cuenta con manifest, iconos de la pintura de El Regreso y un service worker que solo conserva la página de aviso sin conexión. Las sesiones, fotografías, marcas y solicitudes nunca se guardan en la caché del service worker. En iOS se agrega desde Safari (Compartir → Agregar a inicio); los navegadores compatibles pueden ofrecer la instalación directamente. Registrar resultados exige conexión.

El CTA **Comité Olímpico** se presenta únicamente al correo administrador verificado. Separa solicitudes pendientes, registros (incluidos rechazados y anulados) y disciplinas. Los registros pendientes o aprobados permiten rectificar marca, fecha y comentario con motivo obligatorio y auditoría. La foto original y el participante se conservan. La edición de disciplinas permite corregir nombre, icono y descripción; la modalidad y unidad quedan congeladas una vez que existen registros o desafíos.

La sección Récords muestra exclusivamente marcas aprobadas de disciplinas medibles, con ranking histórico ordenado por el criterio de la disciplina; las coronas y su lógica de desafíos aparecen separadamente. El cronómetro solo se abre al desafiar una marca cronometrada, permite finalizar y transfiere el tiempo al formulario. El Comité puede cambiar participante y persona que figura como quien cargó el registro, disciplina, tipo, fecha, marca, rival, comentario y foto. Las identidades nuevas ingresadas por nombre se crean como participantes manuales, sin cuenta de acceso asociada hasta una futura vinculación. Si se reemplaza la foto, la auditoría conserva las huellas SHA-256 de ambas versiones. Los desafíos vinculados requieren desvinculación explícita antes de modificar sus participantes, disciplina o tipo.
