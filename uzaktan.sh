#!/usr/bin/env bash
# Uzaktaki biriyle (baska sehir) birlikte izlemek icin: sunucuyu, iki tuneli
# ve Expo'yu TEK komutla acar. Kullanim (Termux):  bash ~/LUNA/uzaktan.sh
# Kapatmak icin: Ctrl + C (actigi her seyi kendisi kapatir).
cd "$(dirname "$0")" || exit 1
KOK="$(pwd)"
LOG="$KOK/.uzaktan"
mkdir -p "$LOG"
ACILAN=()
kapat() { for p in "${ACILAN[@]}"; do kill "$p" 2>/dev/null; done; }
trap kapat EXIT

acik_mi() { (echo > "/dev/tcp/127.0.0.1/$1") 2>/dev/null; }

if ! command -v cloudflared >/dev/null; then
  echo "cloudflared kurulu degil. Once sunu yaz:  pkg install cloudflared -y"; exit 1
fi

# 1) Sunucu (zaten aciksa dokunulmaz)
if acik_mi 3000; then
  echo "[1/4] Sunucu zaten acik."
else
  echo "[1/4] Sunucu aciliyor..."
  (cd "$KOK/server" && npm run dev > "$LOG/sunucu.log" 2>&1) &
  ACILAN+=($!)
  for i in $(seq 1 90); do acik_mi 3000 && break; sleep 1; done
  if ! acik_mi 3000; then echo "Sunucu acilamadi. Son satirlar:"; tail -n 15 "$LOG/sunucu.log"; exit 1; fi
fi

# 2-3) Tuneller
tunel() { # $1 = kapi, $2 = ad
  : > "$LOG/$2.log"
  # HOME bos bir klasore cevrilir: cihazda daha once kurulmus bir Cloudflare
  # ayari (~/.cloudflared) varsa hizli tunel onu kullanmaya calisip CALISMAYAN
  # bir adres veriyordu.
  mkdir -p "$LOG/ev"
  HOME="$LOG/ev" cloudflared tunnel --url "http://localhost:$1" > "$LOG/$2.log" 2>&1 &
  ACILAN+=($!)
  for i in $(seq 1 60); do
    ADRES="$(grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' "$LOG/$2.log" | head -n 1)"
    [ -n "$ADRES" ] && return 0
    sleep 1
  done
  echo "Tunel acilamadi ($2). Son satirlar:"; tail -n 15 "$LOG/$2.log"; exit 1
}
echo "[2/4] Sunucu tuneli aciliyor..."
tunel 3000 tunel-sunucu; SUNUCU="$ADRES"
echo "[3/4] Uygulama tuneli aciliyor..."
tunel 8081 tunel-uygulama; UYGULAMA="$ADRES"
ALAN="${UYGULAMA#https://}"

# Adresler internetten gercekten gorunuyor mu (en fazla 1 dakika beklenir).
if command -v curl >/dev/null; then
  echo "      Adresler kontrol ediliyor..."
  TAMAM=""
  for i in $(seq 1 30); do
    if curl -s -m 5 -o /dev/null "$SUNUCU/socket.io/?EIO=4&transport=polling"; then TAMAM=1; break; fi
    sleep 2
  done
  if [ -z "$TAMAM" ]; then
    echo "UYARI: Tunel adresi internetten gorunmuyor. Son satirlar:"
    tail -n 8 "$LOG/tunel-sunucu.log"
  else
    echo "      Adresler calisiyor."
  fi
fi

echo
echo "=================================================================="
echo " Expo Go'ya yazilacak adres (sevgiline bunu gonder):"
echo
echo "   exps://$ALAN"
echo "=================================================================="
echo
echo "[4/4] Expo aciliyor... (kapatmak icin Ctrl + C)"
cd "$KOK/mobile" || exit 1
EXPO_PUBLIC_SERVER_URL="$SUNUCU" EXPO_PACKAGER_PROXY_URL="$UYGULAMA" npx expo start --go --clear
