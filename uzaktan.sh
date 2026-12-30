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
gorunuyor_mu() { # $1 = adres ; en fazla ~40 sn bekler
  command -v curl >/dev/null || return 0
  for i in $(seq 1 "${DENEME:-20}"); do
    curl -s -m 5 -o /dev/null "$1" && return 0
    sleep 2
  done
  return 1
}
bekle_adres() { # $1 = log, $2 = desen
  ADRES=""
  for i in $(seq 1 60); do
    ADRES="$(grep -o "$2" "$1" | head -n 1)"
    [ -n "$ADRES" ] && return 0
    sleep 1
  done
  return 1
}
# 1. yol: Cloudflare hizli tuneli (bos ayar dosyasiyla - cihazdaki eski
# Cloudflare ayari karismasin).
tunel_cf() { # $1 = kapi, $2 = ad
  command -v cloudflared >/dev/null || return 1
  mkdir -p "$LOG/ev"; : > "$LOG/bos.yml"; : > "$LOG/$2.log"
  HOME="$LOG/ev" cloudflared tunnel --config "$LOG/bos.yml" --url "http://localhost:$1" > "$LOG/$2.log" 2>&1 &
  local p=$!
  if bekle_adres "$LOG/$2.log" 'https://[a-z0-9-]*\.trycloudflare\.com' && gorunuyor_mu "$ADRES"; then ACILAN+=($p); return 0; fi
  kill $p 2>/dev/null
  return 1
}
# 2. yol (yedek): localhost.run - ssh ile, hesap gerektirmez.
tunel_ssh() { # $1 = kapi, $2 = ad
  if ! command -v ssh >/dev/null; then
    echo; echo "Yedek tunel icin bir program eksik. Sunu yaz, sonra ayni komutu tekrar calistir:"
    echo "   pkg install openssh -y"; exit 1
  fi
  : > "$LOG/$2.log"
  ssh -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=30 -o ExitOnForwardFailure=yes \
    -R "80:localhost:$1" nokey@localhost.run > "$LOG/$2.log" 2>&1 < /dev/null &
  local p=$!
  if bekle_adres "$LOG/$2.log" 'https://[a-z0-9-]*\.lhr\.life' && gorunuyor_mu "$ADRES"; then ACILAN+=($p); return 0; fi
  kill $p 2>/dev/null
  return 1
}
tunel() { # $1 = kapi, $2 = ad
  if [ -z "$CF_YOK" ] && tunel_cf "$1" "$2"; then echo "      Calisiyor: $ADRES"; return 0; fi
  CF_YOK=1
  echo "      Cloudflare adresi calismadi, yedek tunel deneniyor..."
  if tunel_ssh "$1" "$2"; then echo "      Calisiyor: $ADRES"; return 0; fi
  echo
  echo "TUNEL CALISMADI ($2). Bu ekranin goruntusunu Ajan'a at."
  echo "Adres: ${ADRES:-yok}"
  tail -n 8 "$LOG/$2.log" | cut -c1-300
  exit 1
}
echo "[2/4] Sunucu tuneli aciliyor..."
tunel 3000 tunel-sunucu; SUNUCU="$ADRES"
echo "[3/4] Uygulama tuneli aciliyor..."
tunel 8081 tunel-uygulama; UYGULAMA="$ADRES"
ALAN="${UYGULAMA#https://}"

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
