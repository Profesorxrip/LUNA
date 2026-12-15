import type { LegalTexts } from "./types";

const de: LegalTexts = {
  privacyTitle: "DATENSCHUTZERKLÄRUNG",
  privacy: [
    {
      heading: "Welche Daten wir erfassen",
      body:
        "Wir speichern die E-Mail-Adresse, mit der du dich anmeldest, oder die Basisdaten (E-Mail, Name, Profilfoto) des verknüpften Kontos (Google, Twitch, Spotify, GitHub oder X) bei Supabase. LUNA verwendet keine Passwörter: Bei der Anmeldung per E-Mail wird ein Einmalcode an deine Adresse gesendet; dieser Code wird nicht gespeichert. Außerdem speichern wir den Namen, den Benutzernamen, die Bio und das Profilfoto, die du in deinem Profil angibst; die Beiträge, Fotos und Videos, die du teilst; die Räume, denen du beitrittst oder die du erstellst, den Raumchat und deine privaten Nachrichten (DMs); Freundschaftsanfragen und deine Freundesliste; deine Benachrichtigungseinstellungen sowie das anhand deiner IP-Adresse geschätzte Land. Wenn \"Standort verbergen\" in den Einstellungen ausgeschaltet ist, wird auch die anhand deiner IP-Adresse geschätzte Stadt gespeichert und dein Standort ist für andere Teilnehmer auf der Raumkarte sichtbar; ist es eingeschaltet (Standard), geschieht nichts davon. Bei der Funktion \"In der Nähe\" wird der Standort deines Telefons nur zur Berechnung einer Entfernung von 150 km verwendet: Er wird nicht gespeichert, niemandem angezeigt, und \"Standort verbergen\" schaltet diese Funktion nicht ab. Du nutzt diese Funktion selbst, indem du unter \"In der Nähe\" einen Raum öffnest oder dort einem Raum beitrittst.",
    },
    {
      heading: "Wie wir deine Daten verwenden",
      body:
        "Diese Daten werden ausschließlich für die Kernfunktionen von LUNA verwendet: die Anzeige deines Profils, Chats in Räumen und DMs, das Freundschaftssystem und (wenn du es erlaubst) das Senden von Benachrichtigungen. Wir verkaufen deine Daten nicht zu Werbezwecken und geben sie nicht an Dritte weiter.",
    },
    {
      heading: "Infrastrukturanbieter, die wir nutzen",
      body:
        "Unsere Infrastruktur für Konten, Datenbank und Dateispeicherung läuft bei Supabase. Der Sprachchat in Räumen sowie Sprach- und Videoanrufe werden direkt zwischen den Geräten aufgebaut (WebRTC); Audio und Video werden nicht auf unseren Servern gespeichert. In manchen Netzwerken kann verschlüsseltes Audio/Video, damit die Verbindung möglich wird, über einen Relay-Server (TURN) laufen, der den Inhalt nicht einsehen kann. Push-Benachrichtigungen werden über den Benachrichtigungsdienst von Expo gesendet. Diese Anbieter sehen nur die Daten, die LUNA ihnen übermittelt, und unterliegen ihren eigenen Datenschutzerklärungen.",
    },
    {
      heading: "Kontrolle über deine Daten",
      body:
        "Mit den Datenschutzeinstellungen in deinem Profil legst du fest, wer deine Bio, Statistiken, Beiträge, deinen Verlauf und deinen Online-Status sehen kann. Unter Einstellungen > Benachrichtigungen kannst du wählen, welche Benachrichtigungen du erhältst. Mit der Option \"Konto Löschen\" in den Einstellungen kannst du dein Konto und alle damit verknüpften Daten (Profil, Nachrichten, Freundschaften sowie die von dir hochgeladenen Fotos und Videos) dauerhaft und unwiderruflich löschen.",
    },
    {
      heading: "Kontaktiere uns",
      body: "Bei Fragen zum Datenschutz kannst du uns über Einstellungen > Kontaktiere Uns schreiben.",
    },
  ],
  termsTitle: "NUTZUNGSBEDINGUNGEN",
  terms: [
    {
      heading: "Zustimmung",
      body:
        "Mit der Nutzung von LUNA akzeptierst du diese Nutzungsbedingungen. Wenn du sie nicht akzeptierst, solltest du die App nicht nutzen.",
    },
    {
      heading: "Dein Konto",
      body:
        "Du bist für die Richtigkeit der Angaben verantwortlich, die du bei der Kontoerstellung machst. Du bist für die Sicherheit deines Kontos (deiner E-Mail-Adresse und verknüpften Anmeldemethoden) verantwortlich - wenn du verdächtige Aktivitäten bemerkst, melde sie uns über Einstellungen > Kontaktiere Uns.",
    },
    {
      heading: "Nutzungsregeln",
      body:
        "Auf LUNA darfst du andere Nutzer nicht belästigen, bedrohen oder mit Hassrede angreifen; keine illegalen Inhalte teilen; keine fremden Konten oder Urheberrechte verletzen; die App nicht missbrauchen (Spam, Betrug, Bots); und keine persönlichen Daten anderer ohne deren Erlaubnis teilen. Inhalte für Erwachsene dürfen nur von Nutzern über 18 Jahren angesehen werden. Konten, die gegen diese Regeln verstoßen, können gesperrt oder dauerhaft gelöscht werden.",
    },
    {
      heading: "Geteilte Inhalte",
      body:
        "Du bist für die Video-/Inhaltslinks, Beiträge und Chatnachrichten verantwortlich, die du teilst. LUNA hostet keine Inhalte von Drittplattformen (YouTube, Netflix, Spotify usw.); es bietet lediglich Synchronisierung und Chat - auch die Nutzungsbedingungen dieser Plattformen gelten.",
    },
    {
      heading: "Beendigung deines Kontos",
      body:
        "Du kannst dein Konto jederzeit mit der Option \"Konto Löschen\" in den Einstellungen schließen. Wir können außerdem Konten beenden, die schwer oder wiederholt gegen unsere Regeln verstoßen.",
    },
    {
      heading: "Haftungsbeschränkung",
      body:
        "LUNA stellt den Dienst \"wie besehen\" bereit; wir garantieren nicht, dass er unterbrechungs- oder fehlerfrei funktioniert. Für Ausfälle bei den Diensten von Drittplattformen (Anmeldeanbieter, geteilte Videoquellen) sind wir nicht verantwortlich.",
    },
    {
      heading: "Änderungen",
      body: "Wir können diese Bedingungen von Zeit zu Zeit aktualisieren. Über wichtige Änderungen informieren wir dich in der App.",
    },
    {
      heading: "Kontaktiere uns",
      body: "Bei Fragen zu diesen Bedingungen kannst du uns über Einstellungen > Kontaktiere Uns schreiben.",
    },
  ],
};

export default de;
