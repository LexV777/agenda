// Date e calendario in italiano.
// Le date "di calendario" viaggiano come stringhe ISO AAAA-MM-GG; gli oggetti Date
// si creano sempre a mezzogiorno locale, così l'ora legale non sposta mai il giorno.

export const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
export const GIORNI = ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica'];
export const GIORNI_INIZIALI = ['L', 'M', 'M', 'G', 'V', 'S', 'D'];

const due = n => String(n).padStart(2, '0');
const GIORNO_MS = 864e5;

export const maiuscola = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

export function dataISO(d) {
  return `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`;
}

export function daISO(iso) {
  const [a, m, g] = iso.split('-').map(Number);
  return new Date(a, m - 1, g, 12);
}

export function oggi() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
}

export const oggiISO = () => dataISO(oggi());

export function piuGiorni(d, n) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
}

/** 0 = lunedì … 6 = domenica */
export const giornoSettimana = d => (d.getDay() + 6) % 7;

export const lunediDi = d => piuGiorni(d, -giornoSettimana(d));

/** Settimana ISO 8601: la settimana 1 è quella che contiene il primo giovedì dell'anno. */
export function settimanaISO(d) {
  const giovedi = piuGiorni(d, 3 - giornoSettimana(d));
  const anno = giovedi.getFullYear();
  const quattroGen = new Date(anno, 0, 4, 12);
  const primoGiovedi = piuGiorni(quattroGen, 3 - giornoSettimana(quattroGen));
  const numero = 1 + Math.round((giovedi - primoGiovedi) / (7 * GIORNO_MS));
  return { anno, numero, chiave: `${anno}-W${due(numero)}` };
}

/** I lunedì delle settimane che toccano l'anno: dalla settimana del 1° gennaio a quella del 31 dicembre. */
export function settimaneDellAnno(anno) {
  const fine = new Date(anno, 11, 31, 12);
  const lunedi = [];
  for (let l = lunediDi(new Date(anno, 0, 1, 12)); l <= fine; l = piuGiorni(l, 7)) lunedi.push(l);
  return lunedi;
}

export const giornoDellAnno = d => Math.round((d - new Date(d.getFullYear(), 0, 1, 12)) / GIORNO_MS) + 1;

export const giorniNellAnno = a => ((a % 4 === 0 && a % 100 !== 0) || a % 400 === 0 ? 366 : 365);

/** Domenica di Pasqua (calendario gregoriano, algoritmo di Meeus/Jones/Butcher). */
export function pasqua(anno) {
  const a = anno % 19, b = Math.floor(anno / 100), c = anno % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return new Date(anno, Math.floor(n / 31) - 1, (n % 31) + 1, 12);
}

const FESTE_FISSE = {
  '1-1': 'Capodanno',
  '1-6': 'Epifania',
  '4-25': 'Festa della Liberazione',
  '5-1': 'Festa del Lavoro',
  '6-2': 'Festa della Repubblica',
  '8-15': 'Ferragosto',
  '11-1': 'Ognissanti',
  '12-8': 'Immacolata Concezione',
  '12-25': 'Natale',
  '12-26': 'Santo Stefano',
};

/** Nome della festività nazionale italiana di quel giorno, oppure null. */
export function festivita(d) {
  const a = d.getFullYear(), m = d.getMonth() + 1, g = d.getDate();
  const fissa = FESTE_FISSE[`${m}-${g}`];
  if (fissa) return fissa;
  if (a >= 2026 && m === 10 && g === 4) return "San Francesco d'Assisi";
  const p = pasqua(a), iso = dataISO(d);
  if (iso === dataISO(p)) return 'Pasqua';
  if (iso === dataISO(piuGiorni(p, 1))) return "Lunedì dell'Angelo";
  return null;
}

/** Giorno «in rosso» sull'agenda: domenica o festa. */
export const rosso = d => giornoSettimana(d) === 6 || festivita(d) !== null;

export const titoloGiorno = d => `${GIORNI[giornoSettimana(d)]} ${d.getDate()} ${MESI[d.getMonth()]} ${d.getFullYear()}`;

export function intervalloSettimana(lunedi) {
  const dom = piuGiorni(lunedi, 6);
  const [g1, m1, a1] = [lunedi.getDate(), lunedi.getMonth(), lunedi.getFullYear()];
  const [g2, m2, a2] = [dom.getDate(), dom.getMonth(), dom.getFullYear()];
  if (a1 !== a2) return `${g1} ${MESI[m1]} ${a1} – ${g2} ${MESI[m2]} ${a2}`;
  if (m1 !== m2) return `${g1} ${MESI[m1]} – ${g2} ${MESI[m2]} ${a2}`;
  return `${g1}–${g2} ${MESI[m2]} ${a2}`;
}
