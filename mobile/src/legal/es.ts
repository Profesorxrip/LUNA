import type { LegalTexts } from "./types";

const es: LegalTexts = {
  privacyTitle: "POLÍTICA DE PRIVACIDAD",
  privacy: [
    {
      heading: "Qué datos recopilamos",
      body:
        "Guardamos en Supabase la dirección de correo con la que inicias sesión o los datos básicos (correo, nombre, foto de perfil) de la cuenta que conectes (Google, Twitch, Spotify, GitHub o X). En LUNA no se usan contraseñas: al iniciar sesión con correo se envía a tu dirección un código de un solo uso, que no se guarda. También conservamos el nombre, el nombre de usuario, la biografía y la foto de perfil que completes; las publicaciones, fotos y vídeos que compartas; las salas en las que participas o que creas, el chat de la sala y tus mensajes privados (DM); las solicitudes de amistad y tu lista de amigos; tus preferencias de notificaciones; y el país estimado a partir de tu dirección IP. Si la opción \"Ubicación\" de Ajustes (ocultar ubicación) está desactivada, también se guarda la ciudad estimada a partir de tu dirección IP y tu ubicación es visible para los demás participantes en el mapa de la sala; si está activada (valor predeterminado), nada de esto ocurre. En la función \"Cerca de ti\", la ubicación de tu teléfono se usa únicamente para calcular la distancia de 150 km: no se guarda, no se muestra a nadie y la opción \"Ubicación\" no desactiva esta función. Usas esta función tú mismo/a, al abrir una sala en Cerca de ti o al entrar en una sala de allí.",
    },
    {
      heading: "Cómo usamos tus datos",
      body:
        "Estos datos se usan únicamente para que funcionen las características básicas de LUNA: mostrar tu perfil, permitirte chatear en salas y DM, gestionar el sistema de amistad y (si lo permites) enviar notificaciones. No vendemos tus datos con fines publicitarios ni los compartimos con terceros.",
    },
    {
      heading: "Proveedores de infraestructura que usamos",
      body:
        "Nuestra infraestructura de cuentas, base de datos y almacenamiento de archivos funciona sobre Supabase. El chat de voz dentro de la sala y las llamadas de voz y vídeo se establecen directamente entre dispositivos (WebRTC); el audio y el vídeo no se guardan en nuestros servidores. En algunas redes, para poder establecer la conexión, el audio/vídeo cifrado puede pasar por un servidor de retransmisión (TURN) que no puede ver su contenido. Las notificaciones push se envían a través del servicio de notificaciones de Expo. Estos proveedores solo ven los datos que LUNA les transmite y están sujetos a sus propias políticas de privacidad.",
    },
    {
      heading: "Control de tus datos",
      body:
        "Desde los ajustes de privacidad de tu perfil decides quién puede ver tu biografía, tus estadísticas, tus publicaciones, tu historial y tu estado en línea. En Ajustes > Notificaciones puedes elegir qué notificaciones recibir. Con la opción \"Eliminar cuenta\" en la pantalla de Ajustes puedes borrar tu cuenta y todos los datos asociados (perfil, mensajes, amistades, fotos y vídeos que subiste) de forma permanente e irreversible.",
    },
    {
      heading: "Contáctanos",
      body: "Para preguntas sobre privacidad puedes escribirnos desde Ajustes > Contáctanos.",
    },
  ],
  termsTitle: "TÉRMINOS DE SERVICIO",
  terms: [
    {
      heading: "Aceptación",
      body:
        "Al usar LUNA aceptas estos Términos de Servicio. Si no los aceptas, no debes usar la aplicación.",
    },
    {
      heading: "Tu cuenta",
      body:
        "Eres responsable de que los datos que proporcionas al crear la cuenta sean veraces. Eres responsable de la seguridad de tu cuenta (tu correo y los métodos de inicio de sesión conectados) - si notas actividad sospechosa, avísanos desde Ajustes > Contáctanos.",
    },
    {
      heading: "Normas de uso",
      body:
        "En LUNA no puedes acosar a otros usuarios, usar discurso de odio ni amenazar; compartir contenido ilegal, vulnerar las cuentas o los derechos de autor de otros, hacer un uso indebido de la aplicación (spam, fraude, bots) ni compartir sin permiso datos personales de otras personas. El contenido para adultos solo pueden verlo usuarios mayores de 18 años. Las cuentas que incumplan estas normas pueden ser suspendidas o eliminadas de forma permanente.",
    },
    {
      heading: "Contenido compartido",
      body:
        "La responsabilidad de los enlaces de vídeo/contenido, las publicaciones y los mensajes de chat que compartes en una sala es tuya. LUNA no aloja contenido de plataformas de terceros (YouTube, Netflix, Spotify, etc.), solo ofrece sincronización y chat - también se aplican los términos de uso de esas plataformas.",
    },
    {
      heading: "Cierre de la cuenta",
      body:
        "Puedes cerrar tu cuenta en cualquier momento con la opción \"Eliminar cuenta\" en la pantalla de Ajustes. Nosotros también podemos cerrar las cuentas que incumplan nuestras normas de forma grave o reiterada.",
    },
    {
      heading: "Limitación de responsabilidad",
      body:
        "LUNA ofrece el servicio \"tal cual\"; no garantizamos que funcione sin interrupciones ni errores. No somos responsables de los fallos en los servicios de plataformas de terceros (proveedores de inicio de sesión, fuentes de vídeo compartidas).",
    },
    {
      heading: "Cambios",
      body: "Podemos actualizar estos términos de vez en cuando. Si hay cambios importantes, te avisaremos dentro de la aplicación.",
    },
    {
      heading: "Contáctanos",
      body: "Para preguntas sobre los términos de servicio puedes escribirnos desde Ajustes > Contáctanos.",
    },
  ],
};

export default es;
