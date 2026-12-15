import type { LegalTexts } from "./types";

const en: LegalTexts = {
  privacyTitle: "PRIVACY POLICY",
  privacy: [
    {
      heading: "What data we collect",
      body:
        "We store the email address you sign in with, or the basic details (email, name, profile photo) of the account you connect (Google, Twitch, Spotify, GitHub or X), on Supabase. LUNA does not use passwords: when you sign in with email, a one-time code is sent to your address and that code is not stored. We also keep the name, username, bio and profile photo you add to your profile; the posts, photos and videos you share; the rooms you join or create, room chat and your private messages (DMs); friend requests and your friends list; your notification preferences; and the country estimated from your IP address. If \"Hide Location\" in Settings is off, the city estimated from your IP address is also stored and your location is visible to other participants on the room map; if it is on (the default), none of this happens. For the \"Nearby\" feature, your phone's location is used only to calculate a 150 km distance: it is not stored, not shown to anyone, and \"Hide Location\" does not turn this feature off. You use this feature yourself by opening a room in Nearby or by entering a room there.",
    },
    {
      heading: "How we use your data",
      body:
        "This data is used only to run LUNA's core features: showing your profile, letting you chat in rooms and DMs, running the friends system and (if you allow it) sending notifications. We do not sell your data for advertising or share it with third parties.",
    },
    {
      heading: "Infrastructure providers we use",
      body:
        "Our account, database and file storage infrastructure runs on Supabase. In-room voice chat and voice and video calls are set up directly between devices (WebRTC); audio and video are not stored on our servers. On some networks, to make the connection possible, encrypted audio/video may pass through a relay server (TURN) that cannot see its content. Push notifications are sent through Expo's notification service. These providers see only the data LUNA passes to them and are subject to their own privacy policies.",
    },
    {
      heading: "Control over your data",
      body:
        "With the privacy settings on your profile you decide who can see your bio, stats, posts, history and online status. In Settings > Notifications you can choose which notifications you receive. With the \"Delete Account\" option in Settings you can permanently and irreversibly delete your account and all data linked to it (profile, messages, friendships, and the photos and videos you uploaded).",
    },
    {
      heading: "Contact us",
      body: "For privacy questions you can write to us via Settings > Contact Us.",
    },
  ],
  termsTitle: "TERMS OF SERVICE",
  terms: [
    {
      heading: "Acceptance",
      body:
        "By using LUNA you accept these Terms of Service. If you do not accept them, you should not use the app.",
    },
    {
      heading: "Your account",
      body:
        "You are responsible for the accuracy of the information you provide when creating an account. You are responsible for the security of your account (your email address and connected sign-in methods) - if you notice suspicious activity, let us know via Settings > Contact Us.",
    },
    {
      heading: "Rules of use",
      body:
        "On LUNA you may not harass, threaten or use hate speech against other users; share illegal content; violate other people's accounts or copyrights; abuse the app (spam, fraud, bots); or share other people's personal information without permission. Adult content may only be viewed by users over 18. Accounts that break these rules may be suspended or permanently deleted.",
    },
    {
      heading: "Shared content",
      body:
        "You are responsible for the video/content links, posts and chat messages you share. LUNA does not host content from third-party platforms (YouTube, Netflix, Spotify, etc.); it only provides synchronization and chat - those platforms' own terms of use also apply.",
    },
    {
      heading: "Ending your account",
      body:
        "You can close your account at any time with the \"Delete Account\" option in Settings. We may also terminate accounts that seriously or repeatedly break our rules.",
    },
    {
      heading: "Limitation of liability",
      body:
        "LUNA provides the service \"as is\"; we do not guarantee that it will work without interruption or errors. We are not responsible for outages in the services of third-party platforms (sign-in providers, shared video sources).",
    },
    {
      heading: "Changes",
      body: "We may update these terms from time to time. We will let you know in the app about important changes.",
    },
    {
      heading: "Contact us",
      body: "For questions about these terms you can write to us via Settings > Contact Us.",
    },
  ],
};

export default en;
