import { Image, StyleSheet, Text, View } from "react-native";
import { s } from "../utils/screenScale";
import { useFonts, Inter_700Bold } from "@expo-google-fonts/inter";
import { upper } from "../utils/upper";

const COLORS = ["#F97316", "#10B981", "#3B82F6", "#EC4899", "#EAB308", "#8B5CF6", "#14B8A6"];

export function colorForName(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return COLORS[Math.abs(hash) % COLORS.length];
}

interface Props {
  name: string;
  size?: number;
  avatarUrl?: string | null;
  // Discover'daki oda kartlarinda zaten var olan mavi "arkadas halkasi" ile
  // AYNI - bu kisi gercek arkadasimizsa true gelir, profilini her gordugumuz
  // yerde (katilimcilar paneli, oda onizlemesi, sohbet avatarlari) aynen
  // gorunsun diye RoomCard.tsx'teki yerine artik BURADAN tek kaynaktan gelir.
  isFriend?: boolean;
  // Varsayilan true - disinda ince gri (ya da arkadassa mavi degrade) bir
  // cerceve cizilir. VoiceCallScreen gibi avatarin zaten buyuk ve tek basina
  // durdugu yerlerde false verilip cerceve tamamen kaldirilabilir.
  ring?: boolean;
}

/** Gercek bir profil fotografi (avatarUrl) varsa onu gosterir - yoksa isme
 * gore sabit bir renk + bas harf iceren eski yedek goruntuye duser. */
export default function Avatar({ name, size: rawSize = 28, avatarUrl, isFriend = false, ring = true }: Props) {
  // Ekran olcegi (bkz. utils/screenScale.ts)
  const size = s(rawSize);
  // Sistem fontunun sentetik kalin hali (fontWeight 700) harf harf esit
  // olmayan cizgi kalinligi veriyordu (bkz. kullanicinin "PP'lerin icindeki
  // harflerin cizgi kalinliklari esit degil" geri bildirimi) - gercekten
  // kalin cizilmis Inter_700Bold, hangi harf olursa olsun tutarli duruyor.
  const [fontsLoaded] = useFonts({ Inter_700Bold });
  const core = avatarUrl ? (
    <Image source={{ uri: avatarUrl }} style={{ width: size, height: size, borderRadius: size / 2 }} />
  ) : (
    <View style={[styles.circle, { width: size, height: size, borderRadius: size / 2, backgroundColor: colorForName(name) }]}>
      {/* Harf, dairenin TAM merkezine oturuyor - alignItems/justifyContent:
          "center" tek basina yeterli, elle bir dikey marginTop duzeltmesi
          GEREKMIYOR (olcum: her boyutta harf merkezi daire merkeziyle
          piksel piksel ayni - bkz. kullanicinin "harfler pplere tam
          ortalı mı" sorusu, eski sabit marginTop:-1 butun boyutlarda
          AYNI -0.5px'lik tutarli bir kaymaya sebep oluyordu). */}
      <Text style={[styles.text, fontsLoaded && styles.textFontLoaded, { fontSize: size * 0.45 }]}>
        {upper(Array.from(name.trim())[0] ?? "") || "?"}
      </Text>
    </View>
  );
  // Kullanici istegi: profil fotograflarinda CERCEVE YOK - ne ince gri
  // cizgi ne de arkadas halkasi. (isFriend / ring artik gorunumu
  // degistirmiyor; cagiran yerler bozulmasin diye duruyor.)
  void isFriend;
  void ring;
  return core;
}

const styles = StyleSheet.create({
  circle: { justifyContent: "center", alignItems: "center", flexShrink: 0 },
  text: { color: "#fff", fontWeight: "700" },
  textFontLoaded: { fontFamily: "Inter_700Bold", fontWeight: "400" },
});
