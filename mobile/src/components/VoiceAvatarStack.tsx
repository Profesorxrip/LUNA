import React, { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import Avatar from "./Avatar";

export interface VoicePerson {
  id: string;
  name: string;
  avatarUrl?: string | null;
  /** O anki ses seviyesi (0-1). 0 = konusmuyor. */
  level: number;
  /** Sesli sohbette ama mikrofonu kapali (sadece kendimiz icin gelir). */
  micOff?: boolean;
}

const SIZE = 30; // Avatar kendi icinde oranlar
const RING = 2;
const OUTER = SIZE + RING * 2;
const BAR_BG = "#101C2F";
/** En fazla kac profil resmi gorunur. */
const MAX_VISIBLE = 5;
/** 5 kisilik duzenin toplam genisligi - kutu hep bu genislikte kalir ki kisi
 * sayisi degisince resimler ziplamasin, sadece yerlerine kaysin. */
const STACK_WIDTH = 100;

type Slot = "solo" | "pairLeft" | "pairRight" | "center" | "left" | "right" | "farLeft" | "farRight";
type Place = { x: number; scale: number; z: number };
const SLOTS: Record<Slot, Place> = {
  solo: { x: 0, scale: 1, z: 5 },
  pairLeft: { x: -15, scale: 0.94, z: 4 },
  pairRight: { x: 15, scale: 0.94, z: 4 },
  center: { x: 0, scale: 1, z: 5 },
  left: { x: -21, scale: 0.8, z: 3 },
  right: { x: 21, scale: 0.8, z: 3 },
  farLeft: { x: -38, scale: 0.64, z: 1 },
  farRight: { x: 38, scale: 0.64, z: 1 },
};
/** Ortadakinin yanlarindaki yerler, dolma sirasina gore. 4 kiside sag tarafa
 * iki kisi dustugu icin butun grup biraz sola kaydirilir (ortali dursun). */
const SIDE_SLOTS: Slot[] = ["left", "right", "farRight", "farLeft"];
const FOUR_SHIFT = -7;

/** Ses seviyesi -> buyume orani. Fisilti bile gorunsun, bagirinca da
 * tasmasin diye karekok egri + ust sinir. */
function levelToScale(level: number): number {
  if (level <= 0) return 1;
  return 1 + Math.min(0.24, Math.sqrt(level) * 0.38);
}

function VoiceAvatar({ person, place: target, front }: { person: VoicePerson; place: Place; front: boolean }) {
  // Yerlesim (konum + boyut): kisi sayisi ya da one cikan degisince yumusakca kayar.
  const x = useRef(new Animated.Value(target.x)).current;
  const slotScale = useRef(new Animated.Value(0)).current; // 0'dan buyuyerek girer
  useEffect(() => {
    const move = Animated.parallel([
      Animated.spring(x, { toValue: target.x, friction: 9, tension: 90, useNativeDriver: true }),
      Animated.spring(slotScale, { toValue: target.scale, friction: 8, tension: 100, useNativeDriver: true }),
    ]);
    move.start();
    return () => move.stop();
  }, [target.x, target.scale, x, slotScale]);

  // Ses seviyesi: resim, cikan sesin siddetine gore buyuyup kuculur.
  const voice = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const to = levelToScale(person.level);
    const anim = Animated.timing(voice, {
      toValue: to,
      duration: to > 1 ? 160 : 320,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [person.level, voice]);

  return (
    <Animated.View style={[styles.item, { zIndex: front ? 6 : target.z, transform: [{ translateX: x }, { scale: slotScale }] }]}>
      {/* Konusurken ALT kenar sabit kalir, resim YUKARI dogru buyur - en
          yuksek seste bile alttaki videonun ustune binmez. */}
      <Animated.View style={[styles.ring, { transformOrigin: "center bottom", transform: [{ scale: voice }] }]}>
        <View style={person.micOff ? styles.dim : undefined}>
          <Avatar name={person.name} size={SIZE} avatarUrl={person.avatarUrl} ring={false} />
        </View>
      </Animated.View>
    </Animated.View>
  );
}

/** Kim hangi yerde duracak? 1 kisi: ortada. 2 kisi: yan yana. 3-5 kisi:
 * biri ortada ve onde, digerleri sagina-soluna dizilir, ortadan uzaklastikca
 * kuculur. Ortadaki, en son konusan kisidir; baskasi konusmaya baslayinca o
 * ortaya gecer, eski ortadaki yana cekilir. 5'ten fazla kisi varsa yanlarda
 * en son konusanlar durur. Resimler gereksiz yere yer degistirmesin diye
 * onceki yerlesim hatirlanir. */
function useVoiceLayout(people: VoicePerson[]): { person: VoicePerson; place: Place; front: boolean }[] {
  const lastSpokeRef = useRef<Map<string, number>>(new Map());
  const centerRef = useRef<string | null>(null);
  const sidesRef = useRef<Map<string, Slot>>(new Map());
  const pairRef = useRef<[string, string] | null>(null);

  return useMemo(() => {
    const now = Date.now();
    const byId = new Map(people.map((p) => [p.id, p]));
    for (const p of people) if (p.level > 0) lastSpokeRef.current.set(p.id, now);
    for (const id of Array.from(lastSpokeRef.current.keys())) if (!byId.has(id)) lastSpokeRef.current.delete(id);
    const loudest = people.reduce<VoicePerson | null>((best, p) => (p.level > 0 && (!best || p.level > best.level) ? p : best), null);

    if (people.length === 0) return [];
    if (people.length === 1) {
      centerRef.current = people[0].id;
      sidesRef.current = new Map();
      return [{ person: people[0], place: SLOTS.solo, front: true }];
    }
    if (people.length === 2) {
      const prev = pairRef.current;
      let pair: [string, string];
      if (prev && byId.has(prev[0]) && byId.has(prev[1])) pair = prev;
      else if (prev && byId.has(prev[0])) pair = [prev[0], people.find((p) => p.id !== prev[0])!.id];
      else if (prev && byId.has(prev[1])) pair = [people.find((p) => p.id !== prev[1])!.id, prev[1]];
      else pair = [people[0].id, people[1].id];
      pairRef.current = pair;
      sidesRef.current = new Map();
      return [
        { person: byId.get(pair[0])!, place: SLOTS.pairLeft, front: loudest?.id === pair[0] },
        { person: byId.get(pair[1])!, place: SLOTS.pairRight, front: loudest?.id === pair[1] },
      ];
    }

    // 3 ve ustu
    let center = centerRef.current && byId.has(centerRef.current) ? centerRef.current : null;
    const centerSpeaking = center ? byId.get(center)!.level > 0 : false;
    if (!center) center = loudest?.id ?? people[0].id;
    else if (!centerSpeaking && loudest && loudest.id !== center) center = loudest.id;
    centerRef.current = center;

    const visibleCount = Math.min(people.length, MAX_VISIBLE);
    const allowed = SIDE_SLOTS.slice(0, visibleCount - 1);
    const order = new Map(people.map((p, i) => [p.id, i]));
    const others = people
      .filter((p) => p.id !== center)
      .sort((a, b) => (lastSpokeRef.current.get(b.id) ?? 0) - (lastSpokeRef.current.get(a.id) ?? 0) || order.get(a.id)! - order.get(b.id)!)
      .slice(0, allowed.length)
      .map((p) => p.id);
    // Onceki yerini koruyabilen korur; kalanlar bos yerlere sirayla oturur.
    const next = new Map<string, Slot>();
    const taken = new Set<Slot>();
    for (const id of others) {
      const prevSlot = sidesRef.current.get(id);
      if (prevSlot && allowed.includes(prevSlot) && !taken.has(prevSlot)) {
        next.set(id, prevSlot);
        taken.add(prevSlot);
      }
    }
    for (const id of others) {
      if (next.has(id)) continue;
      const free = allowed.find((sl) => !taken.has(sl))!;
      next.set(id, free);
      taken.add(free);
    }
    sidesRef.current = next;
    pairRef.current = null;
    const shift = visibleCount === 4 ? FOUR_SHIFT : 0;
    const shifted = (slot: Slot): Place => ({ ...SLOTS[slot], x: SLOTS[slot].x + shift });
    return [
      { person: byId.get(center)!, place: shifted("center"), front: false },
      ...others.map((id) => ({ person: byId.get(id)!, place: shifted(next.get(id)!), front: false })),
    ];
  }, [people]);
}

/** Oda ust cubugunda, odada biri mikrofonunu acinca LUNA logosunun YERINE
 * gecen profil resimleri (en fazla 5). Konusanin resmi cikan sesin siddetine
 * gore buyuyup kuculur; 3 ve ustu kiside konusan ortaya, one gecer. */
export default function VoiceAvatarStack({ people }: { people: VoicePerson[] }) {
  const layout = useVoiceLayout(people);
  return (
    <View style={styles.stack} accessibilityLabel={people.map((p) => p.name).join(", ")}>
      {layout.map(({ person, place, front }) => (
        <VoiceAvatar key={person.id} person={person} place={place} front={front} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { width: STACK_WIDTH, height: OUTER },
  item: { position: "absolute", left: (STACK_WIDTH - OUTER) / 2, top: 0, width: OUTER, height: OUTER },
  ring: { width: OUTER, height: OUTER, borderRadius: OUTER / 2, borderWidth: RING, borderColor: BAR_BG, alignItems: "center", justifyContent: "center", backgroundColor: BAR_BG },
  dim: { opacity: 0.45 },
});
