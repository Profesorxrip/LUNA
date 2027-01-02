import { useEffect, useRef, useState } from "react";
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, Animated, Easing } from "react-native";
import { useTranslation } from "react-i18next";
import type { PrivacyLevel, PlaybackMode, FriendUser } from "../services/socket";
import Avatar from "./Avatar";
import Icon, { IconName } from "./Icon";
import { theme } from "../theme";
import { s as scalePx } from "../utils/screenScale";

interface Props {
  privacy: PrivacyLevel;
  // Gizlilik karti SADECE lidere gosterilir (degistirebilen tek kisi o).
  isHost: boolean;
  onChangePrivacy: (p: PrivacyLevel) => void;
  friends: FriendUser[];
  // Sunucu gercekten "gonderildi" diyene kadar tik isaretlenmesin diye bu
  // set RoomScreen.tsx'te tutuluyor (room:invite ack'i basarili olunca
  // eklenir) - bileşen kendi icinde iyimser (optimistic) tutmuyor.
  sentIds: Set<string>;
  onInviteFriend: (userId: string) => void;
}

// RoomScreen.tsx'teki "settings" bildiri kartinda da (buyuk ikon secimi
// icin) kullanilir. Dil degisiminde guncellensin diye bir fonksiyonla
// (sabit degil) uretiliyor.
export function getPrivacyOptions(t: (key: string) => string): { key: PrivacyLevel; icon: IconName; label: string }[] {
  return [
    { key: "open", icon: "worldOpen", label: t("discover.sectionOpen") },
    { key: "nearby", icon: "radar", label: t("discover.sectionNearby") },
    { key: "friends", icon: "friendsUsers", label: t("discover.sectionFriends") },
    { key: "invite", icon: "inviteKey", label: t("roomQuickCards.privacyInvite") },
  ];
}

// RoomScreen.tsx'teki "settings"/"nowPlaying" bildiri kartlarinda buyuk
// ikon secimi icin kullanilir (bkz. RoomSettingsSheet.tsx PLAYBACK_OPTIONS -
// ayni secenekler, burada kisa tek satirlik etiketlerle).
export function getPlaybackInfo(t: (key: string) => string): Record<PlaybackMode, { icon: IconName; label: string }> {
  return {
    leader: { icon: "crownFilled", label: t("roomQuickCards.playbackLeader") },
    playOnly: { icon: "playOnlyControl", label: t("roomQuickCards.playbackPlayOnly") },
    autoplay: { icon: "autoplayQueue", label: t("roomQuickCards.playbackAutoplay") },
    vote: { icon: "voteBox", label: t("roomQuickCards.playbackVote") },
  };
}

/** Oda yeni acildiginda sohbetin en ustunde (bkz. RoomScreen.tsx chat
 * FlatList ListHeaderComponent) beliren, digerleriyle (bkz. RoomScreen.tsx
 * eventRow/nowPlayingRow) AYNI "bildiri karti" ailesinden iki kart: gizlilik
 * secimi (sadece lider) ve arkadaslari tek dokunusla davet etme. Kapatma
 * tusu YOK - mesajlar aktikca zaten yukarida kalip sohbet gecmisine karisir,
 * ayrica kalici bir kapatma durumu tutmaya gerek yok. */
export default function RoomQuickCards({ isHost, privacy, onChangePrivacy, friends, sentIds, onInviteFriend }: Props) {
  const { t } = useTranslation();
  const showPrivacy = isHost;
  const showInvite = friends.length > 0;
  const privacyOptions = getPrivacyOptions(t);

  if (!showPrivacy && !showInvite) return null;

  return (
    <View style={styles.wrap}>
      {showPrivacy && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t("roomQuickCards.cardPrivacyTitle")}</Text>
          <View style={styles.privacyRow}>
            {privacyOptions.map((opt) => {
              const active = opt.key === privacy;
              return (
                <TouchableOpacity
                  key={opt.key}
                  style={[styles.privacyOption, active && styles.privacyOptionActive]}
                  onPress={() => onChangePrivacy(opt.key)}
                >
                  <Icon name={opt.icon} size={18} color={active ? theme.accent : theme.textMuted} />
                  <Text style={[styles.privacyLabel, active && styles.privacyLabelActive]} numberOfLines={1}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

      {showInvite && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t("roomQuickCards.cardInviteTitle")}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.inviteRow}>
            {friends.map((f) => {
              const sent = sentIds.has(f.userId);
              return (
                <TouchableOpacity
                  key={f.userId}
                  style={styles.inviteItem}
                  disabled={sent}
                  onPress={() => onInviteFriend(f.userId)}
                >
                  <View style={styles.inviteAvatarWrap}>
                    <Avatar name={f.name} avatarUrl={f.avatarUrl} size={44} isFriend />
                    <View style={[styles.inviteBadge, sent && styles.inviteBadgeSent]}>
                      <Icon name={sent ? "check" : "plus"} size={12} color="#04140D" />
                    </View>
                  </View>
                  <Text style={styles.inviteName} numberOfLines={1}>
                    {f.name.split(" ")[0]}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

/** Oda acildiktan sonraki 10 saniyelik kurulum suresinde (bkz. server
 * rooms.ts ROOM_SETUP_MS) SADECE kurucuya, sohbetin en ustunde gorunen iki
 * hizli ayar karti: oda gizliligi (oda kimlere acik) ve komuta (videoyu kim
 * yonetir). Sure bitince kartlar kalkar; ayni ayarlar oda ayarlarindan her
 * zaman degistirilebilir. */
/** Kurulum seritlerinin ANIMASYONLU silinen hali.
 *
 * Tek bir hareket (420 ms, yumusak baslayip yumusak biten): seritler solarken
 * AYNI ANDA kapladiklari yer de kapanir - arada bos bir aralik kalmaz (ilk
 * surumde once soluyor, sonra yer kapaniyordu; kullanici: "hic profesyonel
 * durmuyor"). Alttaki serit bir tik once, ustteki ardindan gider; ikisi de
 * hafifce kuculup yukari cekilir. */
export function RoomSetupCardsFading({ visible, onGone, ...rest }: { visible: boolean; onGone?: () => void } & Omit<Parameters<typeof RoomSetupCards>[0], "progress">) {
  const [mounted, setMounted] = useState(visible);
  // 0 gitmis/henuz acilmamis, 1 tam gorunur. ACILIS da animasyonlu (kullanici):
  // kapanisin tersi - kutular belirirken kapladiklari yer de AYNI ANDA acilir.
  const progress = useRef(new Animated.Value(0)).current;
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (visible) {
      setMounted(true);
      Animated.timing(progress, { toValue: 1, duration: 420, easing: Easing.bezier(0.4, 0, 0.2, 1), useNativeDriver: false }).start();
      return;
    }
    if (!mounted) return;
    Animated.timing(progress, { toValue: 0, duration: 420, easing: Easing.bezier(0.4, 0, 0.2, 1), useNativeDriver: false }).start(({ finished }) => {
      if (!finished) return;
      setMounted(false);
      onGone?.();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  if (!mounted) return null;
  return (
    <Animated.View
      style={{
        overflow: "hidden",
        // Yukseklikle birlikte listenin bu kutudan sonraki araligi (6) da
        // acilir/kapanir; boylece mesajlar 6 px ZIPLAMAZ.
        height: progress.interpolate({ inputRange: [0, 1], outputRange: [0, height] }),
        marginBottom: progress.interpolate({ inputRange: [0, 1], outputRange: [-scalePx(6), 0] }),
      }}
      pointerEvents={visible ? "auto" : "none"}
    >
      {/* Icerik kendi dogal yuksekliginde olculur (kabin yuksekligi 0 iken de). */}
      <View style={{ position: "absolute", top: 0, left: 0, right: 0 }} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
        <RoomSetupCards {...rest} progress={progress} />
      </View>
    </Animated.View>
  );
}

export function RoomSetupCards({
  privacy,
  playbackMode,
  onChangePrivacy,
  onChangePlaybackMode,
  progress,
}: {
  privacy: PrivacyLevel;
  playbackMode: PlaybackMode;
  onChangePrivacy: (p: PrivacyLevel) => void;
  onChangePlaybackMode: (m: PlaybackMode) => void;
  /** Silinis animasyonu (1 gorunur -> 0 gitmis); bkz. RoomSetupCardsFading. */
  progress?: Animated.Value;
}) {
  const { t } = useTranslation();
  const privacyOptions = getPrivacyOptions(t);
  const playbackInfo = getPlaybackInfo(t);
  const playbackOptions = (["leader", "playOnly", "autoplay", "vote"] as PlaybackMode[]).map((key) => ({ key, ...playbackInfo[key] }));
  // Serit basina hareket: "from..to" araliginda solar, kuculur, yukari cekilir.
  const leave = (from: number, to: number) =>
    progress
      ? {
          opacity: progress.interpolate({ inputRange: [from, to], outputRange: [0, 1], extrapolate: "clamp" as const }),
          transform: [
            { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-10, 0] }) },
            { scale: progress.interpolate({ inputRange: [from, to], outputRange: [0.96, 1], extrapolate: "clamp" as const }) },
          ],
        }
      : null;
  const privacyLabel = privacyOptions.find((o) => o.key === privacy)?.label ?? "";
  const playbackLabel = playbackInfo[playbackMode]?.label ?? "";
  return (
    <View style={styles.setupWrap}>
      <Animated.View style={[styles.strip, leave(0.3, 0.85)]}>
        <View style={styles.stripTexts}>
          <Text style={styles.stripTitle} numberOfLines={1}>
            {t("roomQuickCards.cardPrivacyTitle")}
          </Text>
          <Text style={styles.stripValue} numberOfLines={1}>
            {privacyLabel}
          </Text>
        </View>
        {privacyOptions.map((opt) => {
          const active = opt.key === privacy;
          return (
            <TouchableOpacity
              key={opt.key}
              style={[styles.stripDot, active && styles.stripDotOn]}
              onPress={() => onChangePrivacy(opt.key)}
              accessibilityRole="button"
              accessibilityLabel={opt.label}
              accessibilityState={{ selected: active }}
              hitSlop={3}
            >
              <Icon name={opt.icon} size={19} color={active ? STRIP_ON_ICON : STRIP_OFF_ICON} />
            </TouchableOpacity>
          );
        })}
      </Animated.View>
      <Animated.View style={[styles.strip, leave(0.5, 1)]}>
        <View style={styles.stripTexts}>
          <Text style={styles.stripTitle} numberOfLines={1}>
            {t("roomQuickCards.cardPlaybackTitle")}
          </Text>
          <Text style={styles.stripValue} numberOfLines={1}>
            {playbackLabel}
          </Text>
        </View>
        {playbackOptions.map((opt) => {
          const active = opt.key === playbackMode;
          return (
            <TouchableOpacity
              key={opt.key}
              style={[styles.stripDot, active && styles.stripDotOn]}
              onPress={() => onChangePlaybackMode(opt.key)}
              accessibilityRole="button"
              accessibilityLabel={opt.label}
              accessibilityState={{ selected: active }}
              hitSlop={3}
            >
              <Icon name={opt.icon} size={19} color={active ? STRIP_ON_ICON : STRIP_OFF_ICON} />
            </TouchableOpacity>
          );
        })}
      </Animated.View>
    </View>
  );
}

// Secili tus KOYU MAVI, icindeki ikon beyaz (kullanicinin secimi).
const STRIP_ON_ICON = "#FFFFFF";
const STRIP_OFF_ICON = "#C9D6E6";

const styles = StyleSheet.create({
  // RoomScreen.tsx'teki chatContent'in paddingHorizontal:12'sini negatif
  // margin ile iptal edip kartlari ekranin gercek sol/sag kenarina kadar
  // yasliyor ("tam yasla", kart ustte/altta ince bir cizgiyle ayrilir).
  wrap: { marginHorizontal: -12, marginBottom: 10 },
  card: {
    backgroundColor: theme.surface,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: theme.border,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  // Kurulum seritleri: arkadaslik istegi seridiyle (FriendRequestStrip) AYNI
  // gorsel dil - koyu mavi, tam yuvarlak kenar, yuvarlak tuslar.
  // marginTop: sag ustteki "+" karesi (RoomScreen voiceSquare: top 10, 40 px)
  // ilk seridin son tusunu ortmesin diye seritler karenin ALTINDAN baslar.
  // gap 6 ve alt bosluk 0: seritlerin arasi ve seritle ilk mesajin arasi,
  // mesaj listesindeki diger her seyin arasiyla AYNI (listenin kendi 6'lik
  // araligi, bkz. RoomScreen chatContent.gap) - kullanici: "her seyin
  // arasindaki bosluk ayni olmali".
  // Kutular artik EN USTTE (eskiden "+" kutusunun altina iniyordu): kutular
  // gorunurken "+" kendiliginden sag kenara kuculur (bkz. RoomScreen.tsx
  // quickCollapsed); sagdaki 8 px o kenar seridine yer birakir.
  setupWrap: { marginTop: 4, marginRight: 14, gap: 6 },
  strip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderRadius: 32,
    paddingVertical: 8,
    paddingLeft: 18,
    paddingRight: 10,
    backgroundColor: "#122238",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.10)",
  },
  stripTexts: { flex: 1 },
  stripTitle: { color: "#8FA3BD", fontSize: 11, fontWeight: "700" },
  stripValue: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  stripDot: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.10)" },
  stripDotOn: { backgroundColor: "#075985" },
  cardTitle: { color: theme.text, fontSize: 13, fontWeight: "700", marginBottom: 10 },
  privacyRow: { flexDirection: "row", justifyContent: "space-between" },
  privacyOption: {
    flex: 1,
    alignItems: "center",
    gap: 4,
    paddingVertical: 8,
    marginHorizontal: 3,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "transparent",
  },
  privacyOptionActive: { borderColor: theme.accent, backgroundColor: "rgba(16,185,129,0.1)" },
  privacyLabel: { color: theme.textMuted, fontSize: 10, fontWeight: "600", textAlign: "center" },
  privacyLabelActive: { color: theme.accent },
  inviteRow: { gap: 16 },
  inviteItem: { alignItems: "center", width: 56 },
  inviteAvatarWrap: { position: "relative" },
  inviteBadge: {
    position: "absolute",
    bottom: -2,
    right: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: theme.accent,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: theme.surface,
  },
  inviteBadgeSent: { backgroundColor: theme.textMuted },
  inviteName: { color: theme.textMuted, fontSize: 11, marginTop: 4, maxWidth: 56 },
});
