// Disegna le icone dell'app (PNG) senza librerie: pagina color carta su pelle verde, righe e segnalibro rosso.
// Uso:  node strumenti/genera_icone.mjs

import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cartella = join(dirname(fileURLToPath(import.meta.url)), '..', 'icone');

const TABELLA_CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = TABELLA_CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function blocco(tipo, dati) {
  const lunghezza = Buffer.alloc(4);
  lunghezza.writeUInt32BE(dati.length);
  const corpo = Buffer.concat([Buffer.from(tipo, 'ascii'), dati]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(corpo));
  return Buffer.concat([lunghezza, corpo, crc]);
}
function png(lato, rgba) {
  const riga = lato * 4 + 1;
  const grezzo = Buffer.alloc(riga * lato);
  for (let y = 0; y < lato; y++) rgba.copy(grezzo, y * riga + 1, y * lato * 4, (y + 1) * lato * 4);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(lato, 0);
  ihdr.writeUInt32BE(lato, 4);
  ihdr[8] = 8; // bit per canale
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    blocco('IHDR', ihdr),
    blocco('IDAT', deflateSync(grezzo, { level: 9 })),
    blocco('IEND', Buffer.alloc(0)),
  ]);
}

const colore = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const PELLE = colore('#234538');
const CARTA = colore('#fbf8f0');
const BORDO = colore('#d9d0bb');
const RIGA = colore('#9fb0c6');
const TESTATA = colore('#3b3833');
const ROSSO = colore('#b2352e');

function rettArrotondato(u, v, x0, y0, x1, y1, r) {
  if (u < x0 || u > x1 || v < y0 || v > y1) return false;
  const cx = Math.min(Math.max(u, x0 + r), x1 - r);
  const cy = Math.min(Math.max(v, y0 + r), y1 - r);
  return (u - cx) ** 2 + (v - cy) ** 2 <= r * r;
}

/** Colore del punto (u, v) nel quadrato unitario; null = trasparente. */
function scena(u, v, adattiva) {
  let c = null;
  if (adattiva || rettArrotondato(u, v, 0, 0, 1, 1, 0.2)) c = PELLE;
  // contenuto un po' più piccolo nell'icona adattiva (zona sicura di Android)
  const k = adattiva ? 0.8 : 1;
  const x = 0.5 + (u - 0.5) / k;
  const y = 0.5 + (v - 0.5) / k;
  if (rettArrotondato(x, y, 0.255, 0.185, 0.745, 0.815, 0.035)) c = BORDO;
  if (rettArrotondato(x, y, 0.27, 0.2, 0.73, 0.8, 0.028)) {
    c = CARTA;
    if (x > 0.33 && x < 0.67 && y > 0.3 && y < 0.322) c = TESTATA;
    for (const ry of [0.42, 0.5, 0.58, 0.66]) if (x > 0.33 && x < 0.67 && Math.abs(y - ry) < 0.007) c = RIGA;
  }
  // segnalibro: nastro rosso con la coda a V
  if (x > 0.585 && x < 0.645 && y > 0.17 && y < 0.56) {
    const punta = 0.56 - Math.abs(x - 0.615) * 1.1;
    if (y < punta) c = ROSSO;
  }
  return c;
}

function disegna(lato, adattiva) {
  const buf = Buffer.alloc(lato * lato * 4);
  const S = 4; // campioni per lato (antialiasing)
  for (let y = 0; y < lato; y++) {
    for (let x = 0; x < lato; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < S; sy++) {
        for (let sx = 0; sx < S; sx++) {
          const c = scena((x + (sx + 0.5) / S) / lato, (y + (sy + 0.5) / S) / lato, adattiva);
          if (!c) continue;
          r += c[0];
          g += c[1];
          b += c[2];
          a += 1;
        }
      }
      const i = (y * lato + x) * 4;
      if (a) {
        buf[i] = Math.round(r / a);
        buf[i + 1] = Math.round(g / a);
        buf[i + 2] = Math.round(b / a);
      }
      buf[i + 3] = Math.round((a / (S * S)) * 255);
    }
  }
  return png(lato, buf);
}

mkdirSync(cartella, { recursive: true });
for (const [nome, lato, adattiva] of [['icona-192.png', 192, false], ['icona-512.png', 512, false], ['icona-maskable-512.png', 512, true]]) {
  writeFileSync(join(cartella, nome), disegna(lato, adattiva));
  console.log(`scritta icone/${nome}`);
}
