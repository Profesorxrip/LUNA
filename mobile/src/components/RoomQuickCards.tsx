import { useEffect, useRef, useState } from "react";
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, Animated, Easing } from "react-native";
import { useTranslation } from "react-i18next";
import type { PrivacyLevel, PlaybackMode, FriendUser } from "../services/socket";
import Avatar from "./Avatar";
import Icon, { IconName } from "./Icon";
import { theme } from "../theme";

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
/** Kurulum seritlerinin ANIMASYONLU silinen hali: "visible" false olunca
 * seritler once solup hafifce yukari kayar, sonra kapladiklari yer
 * yumusakca kapanir (altindaki mesajlar ziplamadan yukari gelir); ancak
 * bundan sonra ekrandan kaldirilir. */
export function RoomSetupCardsFading({ visible, ...rest }: { visible: boolean } & Parameters<typeof RoomSetupCards>[0]) {
  const [mounted, setMounted] = useState(visible);
  const fade = useRef(new Animated.Value(visible ? 1 : 0)).current; // 1 gorunur, 0 solmus
  const space = useRef(new Animated.Value(1)).current; // 1 tam yer, 0 kapanmis
  const heightRef = useRef(0);
  const [collapsing, setCollapsing] = useState(false);
  useEffect(() => {
    if (visible) {
      setMounted(true);
      setCollapsing(false);
      space.setValue(1);
      Animated.timing(fade, { toValue: 1, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: false }).start();
      return;
    }
    if (!mounted) return;
    setCollapsing(true);
    Animated.sequence([
      Animated.timing(fade, { toValue: 0, duration: 240, easing: Easing.in(Easing.quad), useNativeDriver: false }),
      Animated.timing(space, { toValue: 0, duration: 260, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
    ]).start(({ finished }) => {
      if (finished) setMounted(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  if (!mounted) return null;
  return (
    <Animated.View
      style={[
        { overflow: "hidden", opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] }) }] },
        collapsing && heightRef.current > 0 ? { height: space.interpolate({ inputRange: [0, 1], outputRange: [0, heightRef.current] }) } : null,
      ]}
      pointerEvents={visible ? "auto" : "none"}
      onLayout={(e) => {
        if (!collapsing) heightRef.current = e.nativeEvent.layout.height;
      }}
    >
      <RoomSetupCards {...rest} />
    </Animated.View>
  );
}

export function RoomSetupCards({
  privacy,
  playbackMode,
  onChangePrivacy,
  onChangePlaybackMode,
}: {
  privacy: PrivacyLevel;
  playbackMode: PlaybackMode;
  onChangePrivacy: (p: PrivacyLevel) => void;
  onChangePlaybackMode: (m: PlaybackMode) => void;
}) {
  const { t } = useTranslation();
  const privacyOptions = getPrivacyOptions(t);
  const playbackInfo = getPlaybackInfo(t);
  const playbackOptions = (["leader", "playOnly", "autoplay", "vote"] as PlaybackMode[]).map((key) => ({ key, ...playbackInfo[key] }));
  const privacyLabel = privacyOptions.find((o) => o.key === privacy)?.label ?? "";
  const playbackLabel = playbackInfo[playbackMode]?.label ?? "";
  return (
    <View style={styles.setupWrap}>
      <View style={styles.strip}>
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
      </View>
      <View style={styles.strip}>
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
      </View>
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
  setupWrap: { marginTop: 46, marginBottom: 10, gap: 8 },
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
