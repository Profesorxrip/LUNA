/** Birden cok .m4a (AAC) ses kaydini TEK bir .m4a dosyasinda birlestirir.
 *
 * Neden: sesli mesaj kaydi duraklatilinca kayit dosyasi kapatilir (ancak o
 * zaman dinlenebilir), "devam et" yeni bir dosyaya kaydeder. Gonderirken
 * parcalar burada tek dosya yapilir (kullanici: "duraklatinca dinle tusu
 * ciksin, dinledikten sonra da devam edilebilsin").
 *
 * Ses yeniden kodlanmaz: her parcanin ses ornekleri oldugu gibi art arda
 * dizilir, yalnizca dosyanin "icindekiler" tablosu (moov) yeniden yazilir.
 * Parcalar ayni kaydediciyle, ayni ayarla alinmis olmalidir; degilse hata
 * firlatir (cagiran taraf parcalari ayri ayri gonderir).
 *
 * Bu dosya yalnizca bayt dizileriyle calisir (telefon/dosya sistemi bilmez),
 * boylece bilgisayarda gercek ses dosyalariyla denenebilir. */

interface Box {
  type: string;
  start: number; // kutunun basi (boyut alani)
  body: number; // govdenin basi
  end: number; // kutunun sonu
}

function u32(b: Uint8Array, o: number): number {
  return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
}
function u64(b: Uint8Array, o: number): number {
  return u32(b, o) * 4294967296 + u32(b, o + 4);
}
function w32(b: Uint8Array, o: number, v: number): void {
  b[o] = (v >>> 24) & 255;
  b[o + 1] = (v >>> 16) & 255;
  b[o + 2] = (v >>> 8) & 255;
  b[o + 3] = v & 255;
}
function w64(b: Uint8Array, o: number, v: number): void {
  w32(b, o, Math.floor(v / 4294967296));
  w32(b, o + 4, v >>> 0);
}
function typeAt(b: Uint8Array, o: number): string {
  return String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
}

function boxes(b: Uint8Array, start: number, end: number): Box[] {
  const out: Box[] = [];
  let o = start;
  while (o + 8 <= end) {
    let size = u32(b, o);
    const type = typeAt(b, o + 4);
    let header = 8;
    if (size === 1) {
      size = u64(b, o + 8);
      header = 16;
    } else if (size === 0) {
      size = end - o;
    }
    if (size < header || o + size > end) throw new Error("m4a: bozuk kutu " + type);
    out.push({ type, start: o, body: o + header, end: o + size });
    o += size;
  }
  return out;
}
function child(b: Uint8Array, parent: Box, type: string): Box | undefined {
  return boxes(b, parent.body, parent.end).find((x) => x.type === type);
}

interface Parsed {
  bytes: Uint8Array;
  ftyp: Box | undefined;
  moov: Box;
  trak: Box;
  mediaTimescale: number;
  movieTimescale: number;
  stsd: Uint8Array;
  stts: [number, number][];
  sampleOffsets: number[];
  sampleSizes: number[];
}

function parse(bytes: Uint8Array): Parsed {
  const top = boxes(bytes, 0, bytes.length);
  const moov = top.find((x) => x.type === "moov");
  if (!moov) throw new Error("m4a: moov yok");
  const mvhd = child(bytes, moov, "mvhd");
  if (!mvhd) throw new Error("m4a: mvhd yok");
  const movieTimescale = bytes[mvhd.body] === 1 ? u32(bytes, mvhd.body + 20) : u32(bytes, mvhd.body + 12);
  // Ses izi: hdlr turu "soun" olan ilk iz.
  let trak: Box | undefined;
  for (const t of boxes(bytes, moov.body, moov.end).filter((x) => x.type === "trak")) {
    const mdia = child(bytes, t, "mdia");
    const hdlr = mdia && child(bytes, mdia, "hdlr");
    if (hdlr && typeAt(bytes, hdlr.body + 8) === "soun") {
      trak = t;
      break;
    }
  }
  if (!trak) throw new Error("m4a: ses izi yok");
  const mdia = child(bytes, trak, "mdia")!;
  const mdhd = child(bytes, mdia, "mdhd");
  const minf = child(bytes, mdia, "minf");
  const stbl = minf && child(bytes, minf, "stbl");
  if (!mdhd || !stbl) throw new Error("m4a: tablo yok");
  const mediaTimescale = bytes[mdhd.body] === 1 ? u32(bytes, mdhd.body + 20) : u32(bytes, mdhd.body + 12);
  const stsdBox = child(bytes, stbl, "stsd");
  const sttsBox = child(bytes, stbl, "stts");
  const stszBox = child(bytes, stbl, "stsz");
  const stscBox = child(bytes, stbl, "stsc");
  const stcoBox = child(bytes, stbl, "stco");
  const co64Box = child(bytes, stbl, "co64");
  if (!stsdBox || !sttsBox || !stszBox || !stscBox || (!stcoBox && !co64Box)) throw new Error("m4a: eksik tablo");

  const stts: [number, number][] = [];
  for (let i = 0, n = u32(bytes, sttsBox.body + 4); i < n; i++) stts.push([u32(bytes, sttsBox.body + 8 + i * 8), u32(bytes, sttsBox.body + 12 + i * 8)]);

  const fixedSize = u32(bytes, stszBox.body + 4);
  const sampleCount = u32(bytes, stszBox.body + 8);
  const sampleSizes: number[] = new Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) sampleSizes[i] = fixedSize || u32(bytes, stszBox.body + 12 + i * 4);

  const chunkOffsets: number[] = [];
  if (stcoBox) for (let i = 0, n = u32(bytes, stcoBox.body + 4); i < n; i++) chunkOffsets.push(u32(bytes, stcoBox.body + 8 + i * 4));
  else for (let i = 0, n = u32(bytes, co64Box!.body + 4); i < n; i++) chunkOffsets.push(u64(bytes, co64Box!.body + 8 + i * 8));

  const stsc: [number, number][] = [];
  for (let i = 0, n = u32(bytes, stscBox.body + 4); i < n; i++) stsc.push([u32(bytes, stscBox.body + 8 + i * 12), u32(bytes, stscBox.body + 12 + i * 12)]);

  const sampleOffsets: number[] = new Array(sampleCount);
  let sample = 0;
  let entry = 0;
  for (let c = 0; c < chunkOffsets.length && sample < sampleCount; c++) {
    while (entry + 1 < stsc.length && stsc[entry + 1][0] <= c + 1) entry++;
    let o = chunkOffsets[c];
    for (let k = 0; k < stsc[entry][1] && sample < sampleCount; k++) {
      sampleOffsets[sample] = o;
      o += sampleSizes[sample];
      sample++;
    }
  }
  if (sample !== sampleCount) throw new Error("m4a: ornek sayisi tutmuyor");
  for (let i = 0; i < sampleCount; i++) if (sampleOffsets[i] + sampleSizes[i] > bytes.length) throw new Error("m4a: ornek dosyanin disinda");

  return {
    bytes,
    ftyp: top.find((x) => x.type === "ftyp"),
    moov,
    trak,
    mediaTimescale,
    movieTimescale,
    stsd: bytes.subarray(stsdBox.start, stsdBox.end),
    stts,
    sampleOffsets,
    sampleSizes,
  };
}

/** Iki parcanin ses turu ayni mi: kodlayici adi, kanal sayisi, ornekleme hizi.
 * (Kutunun tamami karsilastirilmaz: icindeki "ortalama bit hizi" gibi bilgi
 * alanlari ayni ayarla alinmis iki kayitta bile farkli olabilir.) */
function sameCodec(a: Uint8Array, b: Uint8Array): boolean {
  // stsd: baslik(8) + surum(4) + adet(4) + giris: boyut(4) tur(4) ... kanal(+24) ... hiz(+32)
  const e = 16;
  if (a.length < e + 36 || b.length < e + 36) return false;
  return typeAt(a, e + 4) === typeAt(b, e + 4) && a[e + 24] === b[e + 24] && a[e + 25] === b[e + 25] && u32(a, e + 32) === u32(b, e + 32);
}
function concat(parts: Uint8Array[]): Uint8Array {
  let n = 0;
  for (const p of parts) n += p.length;
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
function makeBox(type: string, body: Uint8Array[]): Uint8Array {
  let n = 8;
  for (const p of body) n += p.length;
  const head = new Uint8Array(8);
  w32(head, 0, n);
  for (let i = 0; i < 4; i++) head[4 + i] = type.charCodeAt(i);
  return concat([head, ...body]);
}
function fullBox(type: string, payloadLength: number, fill: (b: Uint8Array) => void): Uint8Array {
  const body = new Uint8Array(4 + payloadLength); // surum + bayraklar = 0
  fill(body);
  return makeBox(type, [body]);
}
/** mvhd/mdhd/tkhd kopyasinda sure alanini degistirir. */
function withDuration(src: Uint8Array, kind: "mvhd" | "mdhd" | "tkhd", duration: number): Uint8Array {
  const b = src.slice();
  const body = 8;
  const v1 = b[body] === 1;
  if (kind === "tkhd") {
    if (v1) w64(b, body + 4 + 8 + 8 + 4 + 4, duration);
    else w32(b, body + 4 + 4 + 4 + 4 + 4, duration);
  } else if (v1) w64(b, body + 4 + 8 + 8 + 4, duration);
  else w32(b, body + 4 + 4 + 4 + 4, duration);
  return b;
}

const SAMPLES_PER_CHUNK = 44; // yaklasik 1 saniye

export function mergeM4aBytes(files: Uint8Array[]): Uint8Array {
  if (files.length === 0) throw new Error("m4a: dosya yok");
  if (files.length === 1) return files[0];
  const parts = files.map(parse);
  const first = parts[0];
  for (const p of parts) {
    if (p.mediaTimescale !== first.mediaTimescale || !sameCodec(p.stsd, first.stsd)) throw new Error("m4a: parcalar farkli ayarda");
  }

  // Tum ornekler art arda.
  const sizes: number[] = [];
  const data: Uint8Array[] = [];
  const stts: [number, number][] = [];
  let mediaDuration = 0;
  for (const p of parts) {
    for (let i = 0; i < p.sampleSizes.length; i++) {
      sizes.push(p.sampleSizes[i]);
      data.push(p.bytes.subarray(p.sampleOffsets[i], p.sampleOffsets[i] + p.sampleSizes[i]));
    }
    for (const [count, delta] of p.stts) {
      mediaDuration += count * delta;
      const last = stts[stts.length - 1];
      if (last && last[1] === delta) last[0] += count;
      else stts.push([count, delta]);
    }
  }
  const sampleCount = sizes.length;
  if (sampleCount === 0) throw new Error("m4a: ornek yok");
  const chunkCount = Math.ceil(sampleCount / SAMPLES_PER_CHUNK);
  const lastChunkSamples = sampleCount - (chunkCount - 1) * SAMPLES_PER_CHUNK;
  const movieDuration = Math.round((mediaDuration * first.movieTimescale) / first.mediaTimescale);

  const b = first.bytes;
  const sttsBox = fullBox("stts", 4 + stts.length * 8, (o) => {
    w32(o, 4, stts.length);
    stts.forEach(([c, d], i) => {
      w32(o, 8 + i * 8, c);
      w32(o, 12 + i * 8, d);
    });
  });
  const stszBox = fullBox("stsz", 8 + sampleCount * 4, (o) => {
    w32(o, 4, 0);
    w32(o, 8, sampleCount);
    for (let i = 0; i < sampleCount; i++) w32(o, 12 + i * 4, sizes[i]);
  });
  const stscEntries: [number, number][] = chunkCount > 1 && lastChunkSamples !== SAMPLES_PER_CHUNK ? [[1, SAMPLES_PER_CHUNK], [chunkCount, lastChunkSamples]] : [[1, chunkCount > 1 ? SAMPLES_PER_CHUNK : sampleCount]];
  const stscBox = fullBox("stsc", 4 + stscEntries.length * 12, (o) => {
    w32(o, 4, stscEntries.length);
    stscEntries.forEach(([firstChunk, perChunk], i) => {
      w32(o, 8 + i * 12, firstChunk);
      w32(o, 12 + i * 12, perChunk);
      w32(o, 16 + i * 12, 1);
    });
  });
  // stco'nun icerigi (adresler) en sonda doldurulur; boyutu simdiden belli.
  const stcoBox = fullBox("stco", 4 + chunkCount * 4, (o) => w32(o, 4, chunkCount));

  // Ilk dosyanin moov'u ornek alinir; yalnizca ses izi ve gerekli kutular kalir.
  function rebuild(box: Box): Uint8Array | null {
    const raw = b.subarray(box.start, box.end);
    switch (box.type) {
      case "moov":
      case "mdia":
      case "minf":
      case "stbl":
        return makeBox(box.type, boxes(b, box.body, box.end).map(rebuild).filter((x): x is Uint8Array => x !== null));
      case "trak":
        if (box.start !== first.trak.start) return null;
        return makeBox("trak", boxes(b, box.body, box.end).map(rebuild).filter((x): x is Uint8Array => x !== null));
      case "mvhd":
        return withDuration(raw, "mvhd", movieDuration);
      case "tkhd":
        return withDuration(raw, "tkhd", movieDuration);
      case "mdhd":
        return withDuration(raw, "mdhd", mediaDuration);
      case "stts":
        return sttsBox;
      case "stsz":
        return stszBox;
      case "stsc":
        return stscBox;
      case "stco":
      case "co64":
        return stcoBox;
      case "hdlr":
      case "smhd":
      case "dinf":
      case "stsd":
        return raw;
      default:
        // edts (yalnizca ilk parcanin suresini soyler), udta, ornek gruplari
        // vb. birlesik dosyada yanlis olur - atilir.
        return null;
    }
  }
  const moov = rebuild(first.moov)!;
  const ftyp = first.ftyp ? b.subarray(first.ftyp.start, first.ftyp.end) : new Uint8Array(0);
  let dataLength = 0;
  for (const s of sizes) dataLength += s;
  const mdatHead = new Uint8Array(8);
  w32(mdatHead, 0, 8 + dataLength);
  mdatHead.set([0x6d, 0x64, 0x61, 0x74], 4);

  // stco adresleri: ftyp + moov + mdat basligindan sonra.
  let stcoAt = -1;
  for (let i = 0; i + 8 <= moov.length; i++) {
    if (moov[i + 4] === 0x73 && moov[i + 5] === 0x74 && moov[i + 6] === 0x63 && moov[i + 7] === 0x6f && u32(moov, i) === stcoBox.length && u32(moov, i + 12) === chunkCount) {
      stcoAt = i;
      break;
    }
  }
  if (stcoAt < 0) throw new Error("m4a: stco yerlestirilemedi");
  let offset = ftyp.length + moov.length + 8;
  for (let c = 0; c < chunkCount; c++) {
    w32(moov, stcoAt + 16 + c * 4, offset);
    const end = Math.min(sampleCount, (c + 1) * SAMPLES_PER_CHUNK);
    for (let i = c * SAMPLES_PER_CHUNK; i < end; i++) offset += sizes[i];
  }
  return concat([ftyp, moov, mdatHead, ...data]);
}
