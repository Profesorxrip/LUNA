import { View, StyleSheet } from "react-native";
import Spinner from "./Spinner";

/** App.tsx'te oturum kontrol edilirken (checkingSession) gosterilen acilis
 * ekrani - sadece LUNA spinner'i (bkz. Spinner.tsx, spinnerPlaces.ts)
 * ortada doner. Logo BILEREK yok - bir yukleniyor
 * ekraninda hem logo hem spinner gereksiz kalabalik yaratiyordu, spinner
 * kendi basina zaten markayi tasiyor. */
export default function SplashScreen() {
  return (
    <View style={styles.container}>
      <Spinner place="acilis" size={84} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center" },
});
