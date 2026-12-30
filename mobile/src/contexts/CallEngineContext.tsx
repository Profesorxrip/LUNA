import React, { createContext, useContext, useEffect, useState } from "react";
import { useAudioPlayer } from "expo-audio";
import { View, StyleSheet } from "react-native";
import { useTranslation } from "react-i18next";
import { useCallEngine } from "../hooks/useCallEngine";
import IncomingCallScreen from "../screens/IncomingCallScreen";
import MinimizedCallBanner from "../components/MinimizedCallBanner";
import { formatElapsed } from "../screens/VoiceCallScreen";
import { navigationRef, subscribeCurrentRouteName } from "../navigation/RootNavigator";

type CallEngine = ReturnType<typeof useCallEngine>;
export interface CallEngineContextValue extends CallEngine {
  // GERCEK kucultme durumu - VoiceCallScreen/VideoCallScreen'in "kucult"
  // butonu buraya yazar (bkz. RootNavigator.tsx onMinimize), engine'in
  // KENDISI degil CallEngineProvider bu bilgiyi tutar cunku kucultulmus
  // banner da onun render ettigi bir overlay (bkz. asagisi).
  callMinimized: boolean;
  setCallMinimized: (minimized: boolean) => void;
  // Belirli bir EKRANIN KENDISI (orn. CreateRoomScreen.tsx, platform secme
  // IZGARASINDAN bir ALT ekrana - youtube/weburl/history/liked/external -
  // gecince) banner'i GECICI olarak bastirmak icin - route adina gore
  // (bkz. asagidaki HIDE_BANNER_ROUTES) tum ekran icin sabit bir karardan
  // FARKLI olarak, bu ekranin KENDI ic durumuna gore degisir.
  bannerSuppressedByScreen: boolean;
  setBannerSuppressedByScreen: (suppressed: boolean) => void;
}

const CallEngineContext = createContext<CallEngineContextValue | null>(null);

// Banner'in HER ZAMAN GIZLENDIGI ekranlar - "Room": zaten kendi sesli/
// goruntulu oda arayuzu var, ustune bir de 1'e 1 arama banner'i binmesin
// diye (bkz. RootNavigator.tsx subscribeCurrentRouteName). "Create" TAB'inin
// kendisi burada YOK - platform secme IZGARASINDA banner gorunmeli, sadece
// alt ekranlarinda (bkz. bannerSuppressedByScreen, CreateRoomScreen.tsx)
// gizlenmeli.
const HIDE_BANNER_ROUTES = new Set(["Room"]);

export function useCallEngineContext(): CallEngineContextValue {
  const ctx = useContext(CallEngineContext);
  if (!ctx) throw new Error("useCallEngineContext, CallEngineProvider disinda cagrilamaz.");
  return ctx;
}

/** Uygulamanin KOKUNDE (App.tsx, RootNavigator'in disinda) TEK bir kez
 * render edilir - GERCEK 1'e 1 WebRTC arama motorunu (bkz. useCallEngine.ts)
 * burada TEK bir ornek olarak tutar: hem DM ekranindan arama baslatilabilsin
 * hem de GELEN bir arama, kullanici o an uygulamanin NERESINDE olursa olsun,
 * tam ekran bir overlay olarak (navigasyon agacinin USTUNDE) gosterilebilsin.
 *
 * AYNI sekilde, arama ekrani "kucultulunce" (bkz. RootNavigator.tsx
 * onMinimize) GERCEK arama/baglanti HIC KESILMEZ (useCallEngine burada,
 * RootNavigator'in disinda yasadigi icin ekran degisse de motor calismaya
 * devam eder) - sadece VoiceCall/VideoCall ekrani navigasyon yiginindan
 * kaldirilir ve yerine, kullanici uygulamanin NERESINDE olursa olsun GORUNEN
 * bu kucuk banner gelir (bkz. asagidaki MinimizedCallBanner). Banner'a
 * dokununca AYNI ekrana geri donulur - useRealCallWiring zaten "phase idle
 * degilse yeniden davet gonderme" kuralina sahip oldugu icin bu GERCEKTEN
 * ayni (kesintisiz) aramaya geri donmek olur, yeni bir arama BASLATMAZ. */
export default function CallEngineProvider({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const engine = useCallEngine();
  const { incomingCall, acceptCall, declineCall, phase, participants, elapsedSeconds, isVideoCall, micEnabled, setMicEnabled, speakerOn, setSpeakerRoute, endCall } = engine;
  const [callMinimized, setCallMinimized] = useState(false);
  // Gelen GORUNTULU arama: cevaplamadan once kendi kameranin on izlemesi
  // icin kamerayi ac (karsi tarafa bir sey gitmez, bkz. startIncomingPreview).
  const incomingVideoCallId = incomingCall?.isVideo ? incomingCall.callId : null;
  useEffect(() => {
    if (incomingVideoCallId) engine.startIncomingPreview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingVideoCallId]);
  const [onHiddenRoute, setOnHiddenRoute] = useState(false);
  const [bannerSuppressedByScreen, setBannerSuppressedByScreen] = useState(false);

  // Arama tamamen bitince (phase "idle"e donunce) kucultulmus banner da
  // kendiliginden kapanir - bir sonraki aramada BOS yere acik kalmasin diye.
  useEffect(() => {
    if (phase === "idle") setCallMinimized(false);
  }, [phase]);

  // Giden arama baglanamadan bittiginde sonuc arama ekraninda gosterilir
  // (bkz. CallEndedScreen). Arama ekrani acik degilse (kucultulmusse)
  // gosterecek yer yoktur; arama sessizce kapanir.
  useEffect(() => {
    if (phase !== "ended") return;
    const name = navigationRef.isReady() ? navigationRef.getCurrentRoute()?.name : undefined;
    if (name !== "VoiceCall" && name !== "VideoCall") engine.dismissOutcome();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // Arayan tarafta "cevir sesi": arama karsi tarafin cihazina ulasip
  // calmaya basladiginda duyulur, cevaplaninca ya da kapaninca susar.
  // Ses dosyasi sifirdan uretildi (assets/sounds/ringback.wav).
  const ringbackPlayer = useAudioPlayer(require("../../assets/sounds/ringback.wav"));
  const ringbackOn = phase === "ringing-out" && engine.ringDelivered;
  useEffect(() => {
    try {
      if (ringbackOn) {
        ringbackPlayer.loop = true;
        ringbackPlayer.seekTo(0);
        ringbackPlayer.play();
      } else {
        ringbackPlayer.pause();
      }
    } catch {
      // ses calinamadiysa arama yine de devam eder
    }
  }, [ringbackOn, ringbackPlayer]);

  useEffect(() => subscribeCurrentRouteName((name) => setOnHiddenRoute(!!name && HIDE_BANNER_ROUTES.has(name))), []);

  const contextValue: CallEngineContextValue = {
    ...engine,
    callMinimized,
    setCallMinimized,
    bannerSuppressedByScreen,
    setBannerSuppressedByScreen,
  };
  // Gelen arama zaten devam eden bir GRUP aramasiysa (existingMembers dolu),
  // ekranda bildirim olarak ARAYANIN adi/avatari gosterilir - kabul edilince
  // navigasyon yine ARAYANIN bilgileriyle acilir, ekran kendi icinde
  // engine.participants'tan (existingMembers DAHIL) gercek katilimci
  // listesini okuyup grid'i olusturur.

  // Kucultulmus banner SADECE 1'e 1 aramada (tek katilimci) gosterilir -
  // grup aramasi icin banner'in kimi gosterecegi belirsiz olurdu, bkz.
  // MinimizedCallBanner.tsx'in tek bir isim/avatar alan tasarimi. "ringing-in"
  // (henuz cevaplanmamis gelen arama) zaten tam ekran IncomingCallScreen ile
  // gosterildigi icin burada HARIC tutulur.
  const minimizedPeer = participants.length === 1 ? participants[0] : null;
  const showMinimizedBanner =
    callMinimized && phase !== "idle" && phase !== "ringing-in" && !!minimizedPeer && !onHiddenRoute && !bannerSuppressedByScreen;

  return (
    <CallEngineContext.Provider value={contextValue}>
      <View style={{ flex: 1 }}>
        {showMinimizedBanner && minimizedPeer && (
          <MinimizedCallBanner
            name={minimizedPeer.name}
            avatarUrl={minimizedPeer.avatarUrl}
            elapsedLabel={engine.reconnecting ? t("dm.callReconnecting") : phase === "connected" ? formatElapsed(elapsedSeconds) : t(phase === "connecting" ? "dm.callConnecting" : !engine.ringDelivered ? "dm.callCalling" : "dm.callRinging")}
            muted={!micEnabled}
            onToggleMute={() => setMicEnabled(!micEnabled)}
            speakerOn={speakerOn}
            onToggleSpeaker={() => setSpeakerRoute(!speakerOn)}
            onEndCall={() => {
              endCall();
              setCallMinimized(false);
            }}
            onPress={() => {
              setCallMinimized(false);
              if (navigationRef.isReady()) {
                const peer = { userId: minimizedPeer.userId, name: minimizedPeer.name };
                // engine.isGroupCall: henuz tam SADECE 1 kisi katilmis bir
                // grup aramasina geri donuluyor olabilir (bkz. yukarisi) -
                // VoiceCallScreen'de izgara olmadigi icin bu durumda da
                // VideoCall'a (GroupCallGrid) donulur.
                if (isVideoCall || engine.isGroupCall) {
                  navigationRef.navigate("VideoCall", { peer, peerAvatarUrl: minimizedPeer.avatarUrl, startWithVideoOff: !isVideoCall });
                } else {
                  navigationRef.navigate("VoiceCall", { peer, peerAvatarUrl: minimizedPeer.avatarUrl });
                }
              }
            }}
          />
        )}
        {/* Banner GORUNURKEN icerik normal akista banner'in TAM altina
            degil, biraz YUKARI cekilerek (-36) kasitli kucuk bir bindirme
            yapilir - __DevHarness.tsx'teki AYNI tasarim (bkz. oradaki
            marginTop aciklamasi + MinimizedCallBanner.tsx'teki zIndex notu,
            bindirmeye ragmen banner'in tiklanabilir kalmasini saglar). */}
        <View style={{ flex: 1, marginTop: showMinimizedBanner ? -36 : 0 }}>{children}</View>
      </View>
      {incomingCall && (
        <View style={StyleSheet.absoluteFill}>
          <IncomingCallScreen
            peer={{ userId: incomingCall.fromUserId, name: incomingCall.fromName, handle: incomingCall.fromHandle ?? undefined }}
            peerAvatarUrl={incomingCall.fromAvatarUrl}
            isVideo={incomingCall.isVideo}
            groupMemberNames={incomingCall.existingMembers.map((m) => m.name)}
            onAccept={() => {
              const { fromUserId, fromName, fromAvatarUrl, isVideo, existingMembers } = incomingCall;
              acceptCall();
              if (navigationRef.isReady()) {
                // Zaten ICINDE baska biri olan (existingMembers dolu) bir
                // aramaya katiliyorsak bu TANIM GEREGI bir grup aramasi -
                // VoiceCallScreen'de bunun icin bir izgara OLMADIGI icin
                // (bkz. RootNavigator.tsx GroupChatRoute yorumu) isVideo
                // false olsa bile VideoCall'a (GroupCallGrid) gidilir.
                const isGroupCall = existingMembers.length > 0;
                const peer = { userId: fromUserId, name: fromName };
                if (isVideo || isGroupCall) {
                  navigationRef.navigate("VideoCall", { peer, peerAvatarUrl: fromAvatarUrl, startWithVideoOff: !isVideo });
                } else {
                  navigationRef.navigate("VoiceCall", { peer, peerAvatarUrl: fromAvatarUrl });
                }
              }
            }}
            onDecline={declineCall}
            preview={
              incomingCall.isVideo
                ? {
                    stream: engine.localStream,
                    cameraOn: engine.cameraEnabled,
                    micOn: micEnabled,
                    mirrored: engine.cameraFacing === "user",
                    onToggleCamera: () => engine.setCameraEnabled(!engine.cameraEnabled),
                    onToggleMic: () => setMicEnabled(!micEnabled),
                    onFlipCamera: () => engine.flipCamera(),
                  }
                : undefined
            }
          />
        </View>
      )}
    </CallEngineContext.Provider>
  );
}
