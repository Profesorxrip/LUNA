import { supabase } from "../services/supabase";

/** Profildeki OZEL ayar sutunlari (bildirim tercihleri + rahatsiz etme
 * saatleri, oda varsayilanlari). Bunlar artik profiles tablosundan dogrudan
 * okunamiyor (eskiden herkes herkesinkini okuyabiliyordu - bkz. migration
 * 0069); sahibi get_my_private_settings ile okur. Migration henuz
 * uygulanmadiysa eski yola (dogrudan okuma) duser. YAZMA degismedi. */
export type PrivateColumn = "notification_prefs" | "room_defaults" | "birthday";

export async function readMyPrivateColumn(
  userId: string,
  column: PrivateColumn
): Promise<{ data: Record<string, any> | null; error: unknown }> {
  const rpc = await supabase.rpc("get_my_private_settings");
  if (!rpc.error) {
    const all = (rpc.data as Record<string, any> | null) || {};
    // Alan fonksiyonun bu surumunde yoksa (orn. dogum gunu, migration 0071
    // oncesi) asagidaki dogrudan okumaya dusulur.
    if (column in all) return { data: { [column]: all[column] ?? null }, error: null };
  }
  const { data, error } = await supabase.from("profiles").select(column).eq("id", userId).maybeSingle();
  return { data: (data as Record<string, any> | null) ?? null, error };
}
