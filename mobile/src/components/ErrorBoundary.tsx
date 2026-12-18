import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import * as NativeSplash from "expo-splash-screen";
import AppBackground from "./AppBackground";
import i18n from "../i18n";

interface Props {
  children: React.ReactNode;
}

interface State {
  failed: boolean;
  // "Yeniden dene" her basildiginda artar - alt agac SIFIRDAN kurulur.
  attempt: number;
}

/** Uygulamanin herhangi bir yerinde beklenmedik bir hata olursa ekran
 * bembeyaz kalmasin: kullaniciya ne oldugunu soyleyen ve tek dokunusla
 * yeniden denemesini saglayan bir ekran gosterir (bkz. App.tsx - tum
 * uygulama bununla sarili). Bilerek cok az sey kullanir (ceviri + arka plan)
 * ki hata ekraninin kendisi de hataya dusmesin. */
export default class ErrorBoundary extends React.Component<Props, State> {
  state: State = { failed: false, attempt: 0 };

  static getDerivedStateFromError(): Partial<State> {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn("Beklenmedik hata yakalandi:", error);
    // Hata acilis sirasinda olduysa telefonun acilis ekrani kapanmamis
    // olabilir - kapanmazsa bu ekran hic gorunmez.
    NativeSplash.hideAsync().catch(() => {});
  }

  retry = () => {
    this.setState((prev) => ({ failed: false, attempt: prev.attempt + 1 }));
  };

  render() {
    if (!this.state.failed) {
      return <React.Fragment key={this.state.attempt}>{this.props.children}</React.Fragment>;
    }
    return (
      <View style={styles.container}>
        <AppBackground />
        {/* Ikon kutuphanesi yerine duz cizim: hata ekrani baska hicbir seye bagli olmasin. */}
        <View style={styles.mark}>
          <Text style={styles.markText}>!</Text>
        </View>
        <Text style={styles.title}>{i18n.t("errorScreen.title")}</Text>
        <Text style={styles.body}>{i18n.t("errorScreen.body")}</Text>
        <TouchableOpacity style={styles.button} onPress={this.retry} accessibilityRole="button" activeOpacity={0.85}>
          <Text style={styles.buttonText}>{i18n.t("errorScreen.retry")}</Text>
        </TouchableOpacity>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 36, backgroundColor: "#0d1828" },
  mark: { width: 64, height: 64, borderRadius: 32, borderWidth: 3, borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  markText: { color: "#FFFFFF", fontSize: 34, fontWeight: "800", lineHeight: 40 },
  title: { color: "#FFFFFF", fontSize: 22, fontWeight: "800", textAlign: "center", marginTop: 22 },
  body: { color: "rgba(255,255,255,0.72)", fontSize: 15, fontWeight: "500", textAlign: "center", lineHeight: 22, marginTop: 10 },
  button: { marginTop: 28, backgroundColor: "#FFFFFF", borderRadius: 26, paddingHorizontal: 34, paddingVertical: 14 },
  buttonText: { color: "#0c1a28", fontSize: 15, fontWeight: "800", letterSpacing: 0.4 },
});
