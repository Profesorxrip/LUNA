import { Platform } from "react-native";

// Google'in HERKESE ACIK, ucretsiz STUN sunuculari - sadece cihazlarin
// birbirinin GERCEK (NAT arkasindaki) adresini bulmasina yardim eder, ses/
// goruntu bu sunuculardan GECMEZ.
//
// STUN tek basina simetrik NAT/kisitlayici firewall arkasindaki bazi
// kullanicilarda (kurumsal ag, bazi mobil operatorler) P2P baglanti
// KURULAMAMASINA yol acabilir - bu durumda WebRTC otomatik olarak bir TURN
// sunucusuna DUSER (relay). Asagidaki Open Relay Project (metered.ca)
// HERKESE ACIK, ucretsiz TURN sunuculari bunun icin eklendi. TURN sadece
// ZATEN SIFRELI (DTLS-SRTP) paketleri oldugu gibi ILETIR - iceriklerini
// cozemez. Hem DM aramalari (useCallEngine.ts) hem oda sesli sohbeti
// (useVoiceChat.ts) bu AYNI listeyi kullanir.
export const ICE_SERVERS = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "turn:openrelay.metered.ca:80", username: "openrelayproject", credential: "openrelayproject" },
  { urls: "turn:openrelay.metered.ca:443", username: "openrelayproject", credential: "openrelayproject" },
  {
    urls: "turn:openrelay.metered.ca:443?transport=tcp",
    username: "openrelayproject",
    credential: "openrelayproject",
  },
];

type IceServer = { urls: string | string[]; username?: string; credential?: string };

// Sunucu kendi aktarma (TURN) sunucusunu bildirdiyse o kullanilir (bkz.
// server/src/index.ts "ice:config"); bildirmediyse yukaridaki ucretsiz ortak
// liste. Ucretsiz ortak sunucu kalabalik/yavas olabildigi icin zor aglarda
// (kurumsal ag, bazi mobil operatorler) arama baglanmayabiliyordu.
let serverIceServers: IceServer[] | null = null;

export function getIceServers(): IceServer[] {
  return serverIceServers && serverIceServers.length > 0 ? serverIceServers : ICE_SERVERS;
}

/** Sunucudan guncel listeyi ister - her baglanti kuruldugunda cagrilir
 * (sureli kimlikler boylece yenilenir). Hata olursa eldeki liste kalir. */
export function refreshIceServers(socket: { emit: (event: string, payload: unknown, ack: (res: any) => void) => void }): void {
  try {
    socket.emit("ice:config", {}, (res: any) => {
      if (res?.ok && Array.isArray(res.iceServers) && res.iceServers.length > 0) serverIceServers = res.iceServers;
      else if (res?.ok) serverIceServers = null;
    });
  } catch {
    // yoksay - varsayilan liste kullanilir
  }
}

/** Web'de tarayicinin kendi WebRTC'si; telefonda @livekit/react-native-webrtc
 * paketinin ALTINDAKI ham WebRTC modulu (LiveKit'in sunucusu/SFU'su
 * KULLANILMIYOR, sadece bu acik kaynak WebRTC kutuphanesi). Native modul
 * yoksa (Expo Go) null doner - cagiran anlamli bir mesaj gosterir. */
export function getWebRTCGlobals(): { RTCPeerConnection: any; mediaDevices: any } | null {
  if (Platform.OS === "web") {
    const g = globalThis as any;
    if (!g?.RTCPeerConnection || !g?.navigator?.mediaDevices) return null;
    return { RTCPeerConnection: g.RTCPeerConnection, mediaDevices: g.navigator.mediaDevices };
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const rnWebrtc = require("@livekit/react-native-webrtc");
    rnWebrtc.registerGlobals?.();
    return { RTCPeerConnection: rnWebrtc.RTCPeerConnection, mediaDevices: rnWebrtc.mediaDevices };
  } catch {
    return null;
  }
}
