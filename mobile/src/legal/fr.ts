import type { LegalTexts } from "./types";

const fr: LegalTexts = {
  privacyTitle: "POLITIQUE DE CONFIDENTIALITÉ",
  privacy: [
    {
      heading: "Les données que nous collectons",
      body:
        "Nous stockons sur Supabase l'adresse e-mail avec laquelle vous vous connectez, ou les informations de base (e-mail, nom, photo de profil) du compte que vous associez (Google, Twitch, Spotify, GitHub ou X). LUNA n'utilise pas de mots de passe : lors d'une connexion par e-mail, un code à usage unique est envoyé à votre adresse et ce code n'est pas conservé. Nous conservons également le nom, le nom d'utilisateur, la bio et la photo de profil que vous ajoutez à votre profil ; les publications, photos et vidéos que vous partagez ; les salles que vous rejoignez ou créez, le chat des salles et vos messages privés (DM) ; les demandes d'ami et votre liste d'amis ; vos préférences de notification ; ainsi que le pays estimé à partir de votre adresse IP. Si \"Masquer la position\" dans les Paramètres est désactivé, la ville estimée à partir de votre adresse IP est également stockée et votre position est visible par les autres participants sur la carte de la salle ; s'il est activé (par défaut), rien de tout cela n'a lieu. Pour la fonctionnalité \"À proximité\", la position de votre téléphone n'est utilisée que pour calculer une distance de 150 km : elle n'est ni stockée, ni montrée à personne, et \"Masquer la position\" ne désactive pas cette fonctionnalité. Vous utilisez vous-même cette fonctionnalité en ouvrant une salle dans \"À proximité\" ou en y entrant dans une salle.",
    },
    {
      heading: "Comment nous utilisons vos données",
      body:
        "Ces données servent uniquement à faire fonctionner les fonctionnalités principales de LUNA : afficher votre profil, vous permettre de discuter dans les salles et en DM, gérer le système d'amis et (si vous l'autorisez) envoyer des notifications. Nous ne vendons pas vos données à des fins publicitaires et ne les partageons pas avec des tiers.",
    },
    {
      heading: "Prestataires d'infrastructure que nous utilisons",
      body:
        "Notre infrastructure de comptes, de base de données et de stockage de fichiers fonctionne sur Supabase. Le chat vocal dans les salles ainsi que les appels vocaux et vidéo sont établis directement entre les appareils (WebRTC) ; l'audio et la vidéo ne sont pas stockés sur nos serveurs. Sur certains réseaux, pour rendre la connexion possible, l'audio/vidéo chiffré peut transiter par un serveur relais (TURN) qui ne peut pas en voir le contenu. Les notifications push sont envoyées via le service de notifications d'Expo. Ces prestataires ne voient que les données que LUNA leur transmet et sont soumis à leurs propres politiques de confidentialité.",
    },
    {
      heading: "Contrôle de vos données",
      body:
        "Grâce aux paramètres de confidentialité de votre profil, vous décidez qui peut voir votre bio, vos statistiques, vos publications, votre historique et votre statut en ligne. Dans Paramètres > Notifications, vous pouvez choisir les notifications que vous recevez. Avec l'option \"Supprimer le Compte\" dans les Paramètres, vous pouvez supprimer définitivement et de manière irréversible votre compte et toutes les données qui y sont liées (profil, messages, amitiés, ainsi que les photos et vidéos que vous avez téléversées).",
    },
    {
      heading: "Nous contacter",
      body: "Pour toute question relative à la confidentialité, vous pouvez nous écrire via Paramètres > Nous Contacter.",
    },
  ],
  termsTitle: "CONDITIONS D'UTILISATION",
  terms: [
    {
      heading: "Acceptation",
      body:
        "En utilisant LUNA, vous acceptez ces Conditions d'utilisation. Si vous ne les acceptez pas, vous ne devez pas utiliser l'application.",
    },
    {
      heading: "Votre compte",
      body:
        "Vous êtes responsable de l'exactitude des informations que vous fournissez lors de la création d'un compte. Vous êtes responsable de la sécurité de votre compte (votre adresse e-mail et les méthodes de connexion associées) - si vous remarquez une activité suspecte, signalez-la-nous via Paramètres > Nous Contacter.",
    },
    {
      heading: "Règles d'utilisation",
      body:
        "Sur LUNA, vous ne pouvez pas harceler, menacer ou tenir des propos haineux envers d'autres utilisateurs ; partager du contenu illégal ; porter atteinte aux comptes ou aux droits d'auteur d'autrui ; abuser de l'application (spam, fraude, bots) ; ni partager sans autorisation les informations personnelles d'autres personnes. Le contenu pour adultes ne peut être consulté que par des utilisateurs de plus de 18 ans. Les comptes qui enfreignent ces règles peuvent être suspendus ou supprimés définitivement.",
    },
    {
      heading: "Contenu partagé",
      body:
        "Vous êtes responsable des liens vidéo/de contenu, des publications et des messages de chat que vous partagez. LUNA n'héberge pas le contenu de plateformes tierces (YouTube, Netflix, Spotify, etc.) ; elle fournit uniquement la synchronisation et le chat - les conditions d'utilisation propres à ces plateformes s'appliquent également.",
    },
    {
      heading: "Fermeture de votre compte",
      body:
        "Vous pouvez fermer votre compte à tout moment avec l'option \"Supprimer le Compte\" dans les Paramètres. Nous pouvons également résilier les comptes qui enfreignent gravement ou de manière répétée nos règles.",
    },
    {
      heading: "Limitation de responsabilité",
      body:
        "LUNA fournit le service \"en l'état\" ; nous ne garantissons pas qu'il fonctionnera sans interruption ni erreur. Nous ne sommes pas responsables des pannes des services de plateformes tierces (fournisseurs de connexion, sources vidéo partagées).",
    },
    {
      heading: "Modifications",
      body: "Nous pouvons mettre à jour ces conditions de temps à autre. Nous vous informerons dans l'application des changements importants.",
    },
    {
      heading: "Nous contacter",
      body: "Pour toute question sur ces conditions, vous pouvez nous écrire via Paramètres > Nous Contacter.",
    },
  ],
};

export default fr;
