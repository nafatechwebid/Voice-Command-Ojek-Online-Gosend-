/**
 * Cek Zona GoSend - Cloudflare Worker + D1
 *
 * Semua endpoint butuh kunci: ?key=KUNCI  (atau header x-key: KUNCI)
 *
 * GET  /                 3 zona terbaik sekarang (?lat=&lng= opsional; simulasi: &hari=Selasa&jam=17.5)
 * GET  /rekap            rekap dari D1 (?periode=hariini|7hari, atau ?dari=YYYY-MM-DD&sampai=YYYY-MM-DD, &format=json)
 * GET  /orders           daftar order terbaru dalam JSON (?limit=10)
 * POST /catat            catat order (JSON atau form), lihat README
 * POST /batal            batalkan (hapus) order yang terakhir dicatat
 * POST /tanya            perintah suara tanpa AI: kirim kalimat hasil pengenalan suara sebagai isi (body) teks biasa,
 *                        atau GET /tanya?q=... untuk uji. Mengenali: cek zona, rekap, catat order, batal.
 *                        Boleh menambahkan ?lat=&lng= (untuk jarak). Selalu dijawab dengan status 200 berupa kalimat.
 *
 * Data zona dan jadwal: zones.json (di repo). Data order: tabel `orders` di D1 (binding `DB`).
 */
import data from './zones.json';

const HARI = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
const GAYA_DEFAULT =
  'seorang asisten wanita yang pintar, cekatan, dan sedikit manja. Ia berbicara kepada atasannya ' +
  'seperti bawahan yang akrab dan hormat: hangat, ceria, bahasa Indonesia sehari-hari, ' +
  'sesekali memberi perhatian kecil seperti mengingatkan hati-hati di jalan atau minum dulu. ' +
  'Tetap sopan dan tidak berlebihan.';

import { HALAMAN_BICARA } from './bicara.js';
import { MANIFEST, SW, ikonResponse } from './pwa.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const p = url.searchParams;
    const key = String(p.get('key') || request.headers.get('x-key') || '').trim();

    // Berkas PWA bersifat publik (tidak ada data atau kunci di dalamnya).
    if (request.method === 'GET') {
      const pp = url.pathname;
      if (pp === '/manifest.webmanifest') return new Response(MANIFEST, { headers: { 'content-type': 'application/manifest+json; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
      if (pp === '/sw.js') return new Response(SW, { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-cache', 'service-worker-allowed': '/' } });
      if (pp === '/ikon-192.png') return ikonResponse('192');
      if (pp === '/ikon-512.png') return ikonResponse('512');
    }

    // Halaman /bicara tidak berisi data atau kunci apa pun, jadi boleh dibuka tanpa kunci.
    // Kunci diminta di halaman itu sekali, disimpan di HP, dan dipakai saat memanggil /tanya.
    const jalan = url.pathname.replace(/\/+$/, '') || '/';
    if ((jalan === '/bicara' || jalan === '/') && request.method === 'GET' && !key) {
      return new Response(HALAMAN_BICARA, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
    }

    // Spasi atau baris baru di ujung (sering ikut saat copy-paste) diabaikan di kedua sisi.
    if (!env.KUNCI || !samaAman(key, String(env.KUNCI).trim())) {
      const r = teks('Maaf ya, kuncinya belum cocok.', 401);
      // Petunjuk penyebab untuk panel Debug. Tidak membuka isi atau panjang kunci server.
      r.headers.set('x-debug-error', !env.KUNCI ? 'KUNCI belum terpasang di server' : key ? `kunci tidak cocok (yang terkirim ${key.length} karakter)` : 'tidak ada kunci yang terkirim');
      return r;
    }

    const path = url.pathname.replace(/\/+$/, '') || '/';
    const m = request.method;
    try {
      if (path === '/bicara' && m === 'GET') return new Response(HALAMAN_BICARA, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
      if (path === '/' && m === 'GET') return await cekZona(p, env);
      if (path === '/rekap' && m === 'GET') return await rekap(p, env);
      if (path === '/orders' && m === 'GET') return await daftarOrder(p, env);
      if (path === '/catat' && m === 'POST') return await catat(request, env);
      if (path === '/batal' && m === 'POST') return await batal(env);
      if (path === '/tanya' && (m === 'GET' || m === 'POST')) return await tanya(request, env, p);
      if (path === '/debug' && m === 'GET') return await debugInfo(p, env);
      if (path === '/catat' || path === '/batal') return teks('Endpoint ini memakai metode POST ya.', 405);
      return teks('Alamat tidak ditemukan.', 404);
    } catch (err) {
      console.error(err);
      const r = teks('Maaf, ada gangguan di sisi server. Coba lagi sebentar ya.', 500);
      r.headers.set('x-debug-error', headerAman(err && err.message ? err.message : err, env));
      return r;
    }
  },
};

// ---------- Helper umum ----------
function teks(isi, status = 200) {
  return new Response(isi, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj, null, 2), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

function samaAman(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  let d = ea.length ^ eb.length;
  for (let i = 0; i < Math.max(ea.length, eb.length); i++) d |= (ea[i] || 0) ^ (eb[i] || 0);
  return d === 0;
}

function pilih(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

const rp = (x) => Number(x).toLocaleString('id-ID');
// Untuk dibacakan: "Pedurungan - Tlogosari" -> "Pedurungan, Tlogosari" (supaya tidak terbaca "strip").
const lisan = (s) => String(s).replace(/\s+-\s+/g, ', ');
const panggilan = (env) => env.PANGGILAN || 'Bos Rifki';

function waktuJakarta(p, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (t) => parts.find((x) => x.type === t).value;
  const map = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

  let hariIdx = map[get('weekday')];
  let jam = Number(get('hour')) + Number(get('minute')) / 60;
  let jamTeks = `${get('hour')}:${get('minute')}`;

  const hariOverride = p && p.get('hari');
  if (hariOverride) {
    const i = HARI.findIndex((h) => h.toLowerCase() === hariOverride.toLowerCase());
    if (i >= 0) hariIdx = i;
  }
  const jamOverride = p && p.get('jam');
  if (jamOverride !== null && jamOverride !== undefined && jamOverride !== '' && !Number.isNaN(Number(jamOverride))) {
    jam = Number(jamOverride);
    jamTeks = `${String(Math.floor(jam)).padStart(2, '0')}:${String(Math.round((jam % 1) * 60)).padStart(2, '0')}`;
  }
  return { hariIdx, jam, jamTeks };
}

function hariIniJakarta(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(now); // YYYY-MM-DD
}

function geser(tanggal, hari) {
  const d = new Date(tanggal + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + hari);
  return d.toISOString().slice(0, 10);
}

function menit(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function hhmm(totalMenit) {
  const h = Math.floor(totalMenit / 60);
  const m = totalMenit % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function jarakKm(lat1, lng1, lat2, lng2, faktor) {
  const R = 6371;
  const rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a)) * faktor;
}

function kmKata(km) {
  if (km === null || km === undefined) return '';
  if (km < 1) return 'kurang dari satu kilometer';
  return 'sekitar ' + km.toFixed(1).replace('.', ',') + ' kilometer';
}

function butuhDB(env) {
  return env.DB ? null : teks('Database D1 belum terpasang di Worker ini. Cek bagian d1_databases di wrangler.toml.', 500);
}

// ---------- Cek zona ----------
function hitungFakta(p) {
  const { hariIdx, jam, jamTeks } = waktuJakarta(p);
  const bobot = Number(data.bobot_jarak ?? 0.5);
  const faktor = Number(data.faktor_jalan ?? 1.3);
  const lat = parseFloat(p.get('lat'));
  const lng = parseFloat(p.get('lng'));
  const punyaLokasi = Number.isFinite(lat) && Number.isFinite(lng);

  const kandidat = [];
  for (const z of data.zona) {
    let skor = 0;
    for (const j of data.jadwal) {
      if (j.zona === z.nama && j.hari.includes(hariIdx + 1) && jam >= j.mulai && jam < j.selesai) {
        skor = Math.max(skor, Number(j.skor) || 0);
      }
    }
    if (skor === 0) continue;

    let km = null;
    if (punyaLokasi && Number.isFinite(z.lat) && Number.isFinite(z.lng)) {
      km = jarakKm(lat, lng, z.lat, z.lng, faktor);
    }
    kandidat.push({ nama: z.nama, skor, km, nilai: skor - (km || 0) * bobot });
  }
  kandidat.sort((a, b) => b.nilai - a.nilai);

  const fakta = {
    hari: HARI[hariIdx],
    jam: jamTeks,
    zona: kandidat.slice(0, 3).map((k) => ({
      nama: lisan(k.nama),
      jarak_km: k.km === null ? null : Math.round(k.km * 10) / 10,
      skor: k.skor,
    })),
  };

  return fakta;
}

async function cekZona(p, env) {
  const fakta = hitungFakta(p);
  let hasil = null;
  if (env.PAKAI_AI === 'true') hasil = await tulisDenganAI(fakta, env);
  if (!hasil) hasil = tulisBiasa(fakta, panggilan(env));
  return teks(hasil);
}

function tulisBiasa(f, P) {
  const S = P.split(' ')[0];

  if (f.zona.length === 0) {
    return pilih([
      `Aduh ${P}, jam segini belum ada zona yang masuk jadwal ramai. Saya jadi ikut gemas. ${S} standby dulu di area yang tadi ramai ya, sambil minum dulu biar tetap semangat.`,
      `Maaf ya ${P}, untuk sekarang belum ada zona yang tercatat ramai. ${S} santai dulu sebentar, nanti kita lihat lagi ya.`,
    ]);
  }

  const a = f.zona[0];
  const jarak = a.jarak_km === null ? '' : `, jaraknya ${kmKata(a.jarak_km)} dari sini`;
  const buka = pilih([`Siap, ${P}!`, `Siap laksanakan, ${P}!`, `Baik, ${P}, ini hasilnya ya.`]);
  const utama = pilih([
    `Yang paling menjanjikan sekarang itu ${a.nama}${jarak}.`,
    `Saya sarankan ke ${a.nama}${jarak}, jam segini lagi ramai-ramainya lho.`,
    `Menurut catatan saya, ${a.nama} lagi ramai${jarak}, ${S}.`,
  ]);
  let cadangan = '';
  if (f.zona.length > 1) {
    const sisa = f.zona.slice(1).map((z) => z.nama).join(' atau ');
    cadangan = pilih([
      `Kalau di sana belum rezeki, ${S} bisa geser ke ${sisa}.`,
      `Nanti kalau belum dapat, geser ke ${sisa} ya, ${S}.`,
      `Cadangannya ${sisa}, jangan sungkan pindah ya.`,
    ]);
  }
  const tutup = pilih([
    `Hati-hati di jalan ya, ${P}, jangan ngebut-ngebut, nanti saya khawatir.`,
    `Semangat, ${P}! Semoga ordernya langsung masuk deras.`,
    `Jangan lupa minum dulu ya, ${P}. Semoga lancar rezekinya.`,
  ]);
  return [buka, utama, cadangan, tutup].filter(Boolean).join(' ');
}

// Opsional: kalimat ditulis Claude (berbayar terpisah dari langganan chat). Gagal -> jatuh ke tulisBiasa.
async function tulisDenganAI(fakta, env) {
  try {
    if (!env.ANTHROPIC_API_KEY) return null;
    const P = panggilan(env);
    const sistem =
      `Kamu adalah asisten suara untuk seorang driver GoSend. Panggil dia "${P}". ` +
      `Kepribadianmu: ${env.GAYA_BAHASA || GAYA_DEFAULT} ` +
      'Tugasmu: ubah data zona (JSON) menjadi 2 sampai 4 kalimat yang akan DIBACAKAN lewat suara. ' +
      'Aturan: bahasa Indonesia sehari-hari, hangat, tidak kaku. ' +
      'Jangan pakai emoji, tanda bintang, tanda kurung, nomor urut, atau singkatan yang sulit dibaca. ' +
      'Sebut jarak dengan kata, misalnya "dua koma satu kilometer". ' +
      'Jangan mengarang zona atau angka di luar data. Zona pertama adalah prioritas, sisanya cadangan. ' +
      'Kalau daftar zona kosong, sampaikan dengan sopan bahwa belum ada zona ramai di jam ini.';
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: env.MODEL_AI || 'claude-haiku-5-5',
        max_tokens: 300,
        system: sistem,
        messages: [{ role: 'user', content: JSON.stringify(fakta) }],
      }),
    });
    if (!res.ok) return null;
    const out = await res.json();
    return out.content?.[0]?.text || null;
  } catch {
    return null;
  }
}

// ---------- Catat order ----------
function cocokZona(input) {
  const q = String(input || '').trim().toLowerCase();
  const semua = data.zona.map((z) => z.nama);
  if (!q) return { error: 'kosong', pilihan: semua };
  const exact = semua.find((n) => n.toLowerCase() === q);
  if (exact) return { nama: exact };
  const cocok = semua.filter((n) => n.toLowerCase().includes(q) || q.includes(n.toLowerCase()));
  if (cocok.length === 1) return { nama: cocok[0] };
  return { error: cocok.length ? 'ambigu' : 'tidak ada', pilihan: cocok.length ? cocok : semua };
}

function normBayar(x) {
  const s = String(x || '').toLowerCase();
  if (!s) return null;
  if (s.includes('gopay') && s.includes('tunai')) return 'GoPay + Tunai';
  if (s.includes('gopay')) return 'GoPay';
  if (s.includes('tunai') || s.includes('cash')) return 'Tunai';
  return String(x).slice(0, 30);
}

async function catat(request, env) {
  const gagalDB = butuhDB(env);
  if (gagalDB) return gagalDB;
  const P = panggilan(env);

  let b;
  try {
    const ct = request.headers.get('content-type') || '';
    b = ct.includes('application/json')
      ? await request.json()
      : Object.fromEntries(new URLSearchParams(await request.text()));
  } catch {
    return teks(`Maaf ${P}, datanya tidak terbaca. Kirim dalam bentuk JSON ya.`, 400);
  }
  if (!b || typeof b !== 'object') return teks(`Maaf ${P}, datanya kosong.`, 400);
  return await simpanOrder(b, env);
}

// Dipakai oleh /catat (data terstruktur) dan /tanya (hasil pengenalan suara).
async function simpanOrder(b, env) {
  const gagalDB = butuhDB(env);
  if (gagalDB) return gagalDB;
  const P = panggilan(env);

  // zona
  const z = cocokZona(b.zona);
  if (z.error) {
    const hint = z.pilihan.join(', ');
    return teks(
      z.error === 'ambigu'
        ? `Maaf ${P}, nama zonanya masih ambigu. Pilihannya: ${hint}.`
        : `Maaf ${P}, zonanya belum saya kenal. Pilihannya: ${hint}.`,
      400
    );
  }

  // angka
  const km = Number(String(b.km ?? '').replace(',', '.'));
  const ongkos = parseInt(String(b.ongkos ?? '').replace(/[^\d]/g, ''), 10);
  if (!Number.isFinite(km) || km <= 0 || km > 200) return teks(`Maaf ${P}, jaraknya belum masuk akal. Cek lagi ya.`, 400);
  if (!Number.isFinite(ongkos) || ongkos < 0) return teks(`Maaf ${P}, ongkosnya belum terbaca. Cek lagi ya.`, 400);

  // tanggal & jam
  const tanggal = b.tanggal ? String(b.tanggal) : hariIniJakarta();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) return teks(`Maaf ${P}, format tanggalnya harus tahun-bulan-hari.`, 400);

  const jamOk = (s) => /^\d{1,2}:\d{2}$/.test(String(s)) && menit(String(s)) < 24 * 60;
  const { jamTeks } = waktuJakarta(null);
  const selesai = b.selesai ? String(b.selesai) : jamTeks;
  if (!jamOk(selesai)) return teks(`Maaf ${P}, jam selesainya belum terbaca. Pakai format jam:menit.`, 400);

  let mulai;
  if (b.mulai) {
    mulai = String(b.mulai);
  } else if (b.durasi !== undefined && b.durasi !== '') {
    const d = parseInt(b.durasi, 10);
    if (!Number.isFinite(d) || d < 0 || d > 600) return teks(`Maaf ${P}, durasinya belum masuk akal.`, 400);
    const t = menit(selesai) - d;
    if (t < 0) return teks(`Maaf ${P}, order yang melewati tengah malam belum bisa saya catat.`, 400);
    mulai = hhmm(t);
  } else {
    return teks(`Maaf ${P}, jam mulai atau durasinya belum ada.`, 400);
  }
  if (!jamOk(mulai)) return teks(`Maaf ${P}, jam mulainya belum terbaca. Pakai format jam:menit.`, 400);
  mulai = hhmm(menit(mulai));
  const selesaiN = hhmm(menit(selesai));
  if (menit(selesaiN) < menit(mulai)) return teks(`Maaf ${P}, jam selesai tidak boleh lebih awal dari jam mulai.`, 400);

  const bayar = normBayar(b.bayar);
  const trx = b.id ? String(b.id).slice(0, 40) : null;
  const catatan = b.catatan ? String(b.catatan).slice(0, 200) : null;

  // order sebelumnya di hari yang sama (untuk jeda)
  const prev = await env.DB.prepare(
    'SELECT selesai FROM orders WHERE tanggal = ? AND mulai < ? ORDER BY mulai DESC LIMIT 1'
  ).bind(tanggal, mulai).first();

  try {
    await env.DB.prepare(
      'INSERT INTO orders (tanggal, mulai, selesai, zona, km, ongkos, bayar, trx_id, catatan) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(tanggal, mulai, selesaiN, z.nama, km, ongkos, bayar, trx, catatan).run();
  } catch (err) {
    if (String(err && err.message ? err.message : err).includes('UNIQUE')) {
      return teks(`Order dengan ID itu sudah tercatat, ${P}. Tidak saya catat dua kali ya.`, 409);
    }
    throw err;
  }

  const hari = await env.DB.prepare(
    'SELECT COUNT(*) AS n, COALESCE(SUM(ongkos), 0) AS total FROM orders WHERE tanggal = ?'
  ).bind(tanggal).first();

  const kmTeks = String(km).replace('.', ',');
  const perKm = Math.round(ongkos / km);
  const jeda = prev ? Math.max(0, menit(mulai) - menit(prev.selesai)) : null;

  const kalimat = [
    pilih([`Siap, ${P}, sudah saya catat ya.`, `Beres, ${P}! Order barusan sudah masuk catatan.`, `Oke ${P}, tercatat dengan rapi.`]),
    `Dari ${lisan(z.nama)}, ${kmTeks} kilometer, ongkos ${rp(ongkos)} rupiah, sekitar ${rp(perKm)} rupiah per kilometer.`,
    jeda === null ? '' : `Jeda dari order sebelumnya ${jeda} menit.`,
    `Hari ini sudah ${hari.n} order, total ${rp(hari.total)} rupiah.`,
    pilih([`Semangat terus ya, ${P}.`, `Jangan lupa minum dulu ya, ${P}.`, `Hati-hati di jalan ya, ${P}.`]),
  ];
  return teks(kalimat.filter(Boolean).join(' '), 201);
}

async function batal(env) {
  const gagalDB = butuhDB(env);
  if (gagalDB) return gagalDB;
  const P = panggilan(env);
  const last = await env.DB.prepare(
    'SELECT id, tanggal, mulai, zona, ongkos FROM orders ORDER BY id DESC LIMIT 1'
  ).first();
  if (!last) return teks(`Belum ada order yang bisa dibatalkan, ${P}.`, 404);
  await env.DB.prepare('DELETE FROM orders WHERE id = ?').bind(last.id).run();
  return teks(
    `Siap, ${P}. Order terakhir dari ${lisan(last.zona)} pukul ${last.mulai} dengan ongkos ${rp(last.ongkos)} rupiah sudah saya batalkan.`
  );
}

async function daftarOrder(p, env) {
  const gagalDB = butuhDB(env);
  if (gagalDB) return gagalDB;
  const limit = Math.min(Math.max(parseInt(p.get('limit') || '10', 10) || 10, 1), 100);
  const { results } = await env.DB.prepare(
    'SELECT id, tanggal, mulai, selesai, zona, km, ongkos, bayar, trx_id AS id_transaksi, catatan ' +
      'FROM orders ORDER BY tanggal DESC, mulai DESC LIMIT ?'
  ).bind(limit).all();
  return json({ jumlah: results.length, orders: results });
}

// ---------- Perintah suara (/tanya), tanpa AI ----------
const ANGKA = { nol: 0, satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9 };
const KATA_ANGKA = new Set([
  ...Object.keys(ANGKA), 'sepuluh', 'sebelas', 'belas', 'puluh', 'seratus', 'ratus', 'seribu', 'ribu', 'juta',
]);

const bersihKata = (t) => t.replace(/[.,]+$/, '');
const adaAngka = (w) => Object.prototype.hasOwnProperty.call(ANGKA, w);

// Mengubah deret kata bilangan Indonesia jadi angka, mis. ["dua","puluh","delapan","ribu","dua","ratus"] -> 28200.
function hitungKata(tokens) {
  let total = 0, cur = 0, pend = null;
  const flush = () => { if (pend !== null) { cur += pend; pend = null; } };
  for (const t of tokens) {
    if (adaAngka(t)) { flush(); pend = ANGKA[t]; }
    else if (t === 'sepuluh') { flush(); cur += 10; }
    else if (t === 'sebelas') { flush(); cur += 11; }
    else if (t === 'belas') { cur += (pend ?? 0) + 10; pend = null; }
    else if (t === 'puluh') { cur += (pend ?? 1) * 10; pend = null; }
    else if (t === 'seratus') { flush(); cur += 100; }
    else if (t === 'ratus') { cur += (pend ?? 1) * 100; pend = null; }
    else if (t === 'seribu') { flush(); total += 1000; }
    else if (t === 'ribu') { flush(); total += (cur > 0 ? cur : 1) * 1000; cur = 0; }
    else if (t === 'juta') { flush(); total += (cur > 0 ? cur : 1) * 1000000; cur = 0; }
  }
  flush();
  return total + cur;
}

// "lima koma tujuh kilo sebelas ribu" -> "5,7 kilo 11000"
// Pengali tanpa angka di depannya ("11 ribu") dibiarkan. Kalau sebuah deret bilangan diikuti kata satuan
// (menit/jam/km/kilo), bagian sesudah "ribu" dianggap angka tersendiri: "sebelas ribu lima belas menit" -> 11000 15 menit.
const PENGALI = new Set(['ribu', 'juta', 'ratus', 'puluh', 'belas']);
const BATAS_SATUAN = new Map([['menit', 600], ['mnt', 600], ['jam', 12], ['km', 200], ['kilo', 200], ['kilometer', 200]]);

function kataKeAngka(teksAsli) {
  const tokens = teksAsli.split(/\s+/).filter(Boolean);
  const out = [];
  let i = 0;
  while (i < tokens.length) {
    if (!KATA_ANGKA.has(bersihKata(tokens[i]))) { out.push(tokens[i]); i++; continue; }
    const run = [];
    while (i < tokens.length && KATA_ANGKA.has(bersihKata(tokens[i]))) { run.push(bersihKata(tokens[i])); i++; }
    while (run.length && PENGALI.has(run[0])) out.push(run.shift());
    if (!run.length) continue;

    let desimal = '';
    if (i + 1 < tokens.length && bersihKata(tokens[i]) === 'koma' && adaAngka(bersihKata(tokens[i + 1]))) {
      let j = i + 1;
      while (j < tokens.length && adaAngka(bersihKata(tokens[j]))) { desimal += ANGKA[bersihKata(tokens[j])]; j++; }
      i = j;
    }

    const batas = BATAS_SATUAN.get(bersihKata(tokens[i] || ''));
    if (batas !== undefined) {
      let idx = -1;
      run.forEach((w, k) => { if (w === 'ribu' || w === 'juta' || w === 'seribu') idx = k; });
      if (idx >= 0 && idx < run.length - 1) {
        const nb = hitungKata(run.slice(idx + 1));
        if (nb > 0 && nb <= batas) {
          out.push(String(hitungKata(run.slice(0, idx + 1))));
          out.push(String(nb) + (desimal ? ',' + desimal : ''));
          continue;
        }
      }
    }
    out.push(String(hitungKata(run)) + (desimal ? ',' + desimal : ''));
  }
  return out.join(' ');
}

const keAngka = (s) => parseFloat(String(s).replace(',', '.'));

function parseKm(t) {
  const m = t.match(/(\d+(?:[.,]\d+)?)\s*(?:km|kilometer|kilo)\b/);
  return m ? keAngka(m[1]) : null;
}

function parseDurasi(t) {
  const m = t.match(/(\d+)\s*(?:menit|mnt)\b/);
  if (m) return parseInt(m[1], 10);
  if (/setengah jam/.test(t)) return 30;
  const j = t.match(/(\d+(?:[.,]\d+)?)\s*jam\b/);
  return j ? Math.round(keAngka(j[1]) * 60) : null;
}

function parseOngkos(t) {
  let m = t.match(/\brp\.?\s*(\d[\d.,]*)/);
  if (m) { const v = parseInt(m[1].replace(/[.,]/g, ''), 10); if (v > 0) return v; }
  m = t.match(/(\d+(?:[.,]\d+)?)\s*(?:ribu|rb)\b/);
  if (m) return Math.round(keAngka(m[1]) * 1000);
  m = t.match(/\b(\d{1,3}(?:\.\d{3})+)\b/);
  if (m) return parseInt(m[1].replace(/\./g, ''), 10);
  m = t.match(/\b(\d{4,7})\b/);
  return m ? parseInt(m[1], 10) : null;
}

function parseBayar(t) {
  if (/gopay/.test(t) && /(tunai|cash)/.test(t)) return 'GoPay + Tunai';
  if (/gopay/.test(t)) return 'GoPay';
  if (/(tunai|cash)/.test(t)) return 'Tunai';
  return null;
}

// Mencocokkan zona dari kata khas tiap nama zona (kata yang hanya ada di satu zona).
function cariZonaDariTeks(t) {
  const pecah = (nama) => nama.toLowerCase().split(/[\s-]+/).filter((w) => w.length >= 4);
  const hitung = {};
  data.zona.forEach((z) => pecah(z.nama).forEach((w) => { hitung[w] = (hitung[w] || 0) + 1; }));
  let terbaik = null, skorTerbaik = 0, seri = false;
  for (const z of data.zona) {
    let s = 0;
    for (const w of pecah(z.nama)) if (hitung[w] === 1 && t.includes(w)) s += w.length >= 7 ? 2 : 1;
    if (s > skorTerbaik) { terbaik = z.nama; skorTerbaik = s; seri = false; }
    else if (s > 0 && s === skorTerbaik) seri = true;
  }
  if (!terbaik || seri) return { error: true };
  return { nama: terbaik };
}

async function tanya(request, env, p) {
  const P = panggilan(env);
  let mentah = '';
  let riwayat = [];
  if (request.method === 'POST') {
    const raw = await request.text();
    const ct = request.headers.get('content-type') || '';
    if (ct.includes('json')) {
      try {
        const j = JSON.parse(raw);
        mentah = String(j.q ?? j.teks ?? j.text ?? '');
        if (Array.isArray(j.h)) {
          riwayat = j.h.slice(-6).map((x) => ({ r: x && x.r === 'a' ? 'a' : 'u', t: String((x && x.t) || '').slice(0, 500) })).filter((x) => x.t);
        }
      } catch { mentah = ''; }
    } else if (/^\s*(q|teks|text)=/.test(raw)) {
      const f = new URLSearchParams(raw);
      mentah = f.get('q') || f.get('teks') || f.get('text') || '';
    } else {
      mentah = raw;
    }
  } else {
    mentah = p.get('q') || '';
  }
  mentah = mentah.slice(0, 500).trim();
  if (!mentah) return teks(`Maaf ${P}, saya belum dengar apa-apa. Coba ulangi ya.`);

  const t = kataKeAngka(mentah.toLowerCase().replace(/[^a-z0-9.,\s-]/g, ' '));

  let res;
  if (/\b(batal|batalkan|salah catat)\b/.test(t) || /\bhapus order\b/.test(t)) {
    res = await batal(env);
  } else if (/\bcatat\b/.test(t) || (/\b(simpan|tambah|tambahkan)\b/.test(t) && /\border\b/.test(t))) {
    res = await tanyaCatat(t, env);
  } else if (/\b(rekap|laporan|pendapatan|penghasilan|total|hasil)\b/.test(t)) {
    res = await tanyaRekap(t, env);
  } else if (/\b(zona|ramai|spot|mana|cek|cari|arah)\b/.test(t)) {
    res = await cekZona(p, env);
  } else {
    res = await obrol(mentah, riwayat, env, p);
  }
  // Selalu 200 supaya isi jawabannya bisa langsung dibacakan, apa pun hasilnya.
  const out = teks(await res.text());
  const de = res.headers.get('x-debug-error');
  if (de) out.headers.set('x-debug-error', de);
  return out;
}

async function tanyaRekap(t, env) {
  const q = new URLSearchParams();
  if (/\b(minggu|seminggu|7 hari)\b/.test(t)) q.set('periode', '7hari');
  else if (!/\b(semua|seluruh|awal|sejak)\b/.test(t)) q.set('periode', 'hariini');
  return await rekap(q, env);
}

async function tanyaCatat(t, env) {
  const P = panggilan(env);
  const z = cariZonaDariTeks(t);
  const km = parseKm(t);
  const ongkos = parseOngkos(t);
  const durasi = parseDurasi(t);
  const kurang = [];
  if (z.error) kurang.push('zona jemput');
  if (!km) kurang.push('jarak dalam kilometer');
  if (ongkos === null) kurang.push('ongkos');
  if (durasi === null) kurang.push('lama perjalanan dalam menit');
  if (kurang.length) {
    return teks(
      `Maaf ${P}, catatannya belum lengkap. Yang belum terdengar: ${kurang.join(', ')}. ` +
        'Coba ulangi dengan urutan: catat order, nama zona, jarak, ongkos, lalu lama menitnya.'
    );
  }
  return await simpanOrder({ zona: z.nama, km, ongkos, durasi, bayar: parseBayar(t), catatan: 'via suara' }, env);
}

// ---------- Debug ----------
const VERSI = 'debug-obrol-3';

function samarkan(s, env) {
  let t = String(s ?? '');
  for (const k of [env.KUNCI, env.GEMINI_API_KEY, env.ANTHROPIC_API_KEY]) {
    if (k) t = t.split(k).join('***');
  }
  return t;
}
function headerAman(s, env) {
  return samarkan(s, env).replace(/[^\x20-\x7e]/g, ' ').slice(0, 200);
}

// Hanya boolean dan status. Isi kunci tidak pernah ditampilkan.
async function debugInfo(p, env) {
  const { hariIdx, jamTeks } = waktuJakarta(new URLSearchParams());
  const out = {
    versi: VERSI,
    waktu: `${HARI[hariIdx]} ${jamTeks} WIB`,
    zona: data.zona.length,
    jadwal: data.jadwal.length,
    pakai_ai_zona: env.PAKAI_AI === 'true',
    panggilan: panggilan(env),
    db: { terpasang: !!env.DB, ok: false, order: null, error: '' },
    ai: {
      gemini_key: !!env.GEMINI_API_KEY,
      anthropic_key: !!env.ANTHROPIC_API_KEY,
      pakai: env.GEMINI_API_KEY ? 'gemini' : env.ANTHROPIC_API_KEY ? 'anthropic' : 'tidak ada',
    },
  };
  if (env.DB) {
    try {
      const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM orders').first();
      out.db.ok = true;
      out.db.order = r ? r.n : 0;
    } catch (e) {
      out.db.error = headerAman(e && e.message ? e.message : e, env);
    }
  }
  if (p.get('ai') === '1') {
    if (out.ai.pakai === 'tidak ada') {
      out.ai.tes = { ok: false, status: 0, detail: 'Belum ada API key AI terpasang.' };
    } else {
      const t = await panggilAI(env, 'Balas dengan satu kata saja.', [{ r: 'u', t: 'Tes. Balas: oke' }]);
      out.ai.tes = { ok: t.ok, status: t.status, detail: samarkan(t.detail || '', env).slice(0, 300) };
    }
  }
  return json(out);
}

// ---------- Ngobrol dengan AI ----------
function pesanGalat(raw) {
  try {
    const j = JSON.parse(raw);
    return (j.error && (j.error.message || j.error)) || raw;
  } catch {
    return raw;
  }
}

// Gemini dipakai kalau GEMINI_API_KEY ada (ada jatah gratis), kalau tidak Claude lewat ANTHROPIC_API_KEY.
async function panggilAI(env, sistem, riwayat) {
  try {
    let msgs = riwayat.slice();
    while (msgs.length && msgs[0].r !== 'u') msgs.shift();
    if (!msgs.length) return { ok: false, status: 0, detail: 'pesan kosong' };

    if (env.GEMINI_API_KEY) {
      const utama = env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
      const cadangan = env.GEMINI_MODEL_CADANGAN || 'gemini-3.5-flash';
      const base = env.GEMINI_BASE || 'https://generativelanguage.googleapis.com';
      const panggil = (model, config) => fetch(`${base}/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sistem }] },
          contents: msgs.map((m) => ({ role: m.r === 'a' ? 'model' : 'user', parts: [{ text: m.t }] })),
          ...(config ? { generationConfig: config } : {}),
        }),
      });
      // Satu model: coba, lalu ulangi bila server Google sedang penuh (503/500/504).
      const cobaModel = async (model) => {
        // Pengaturan thinkingBudget hanya untuk model 2.5. Model lain dibiarkan bawaan, dengan batas keluaran lebih longgar.
        const config = /2\.5/.test(model)
          ? { temperature: 0.8, maxOutputTokens: 500, thinkingConfig: { thinkingBudget: 0 } }
          : { temperature: 0.8, maxOutputTokens: 1024 };
        let r = await panggil(model, config);
        let raw = await r.text();
        // Pengaman: kalau Google menolak salah satu pengaturan ("invalid argument"), coba lagi tanpa pengaturan apa pun.
        if (r.status === 400) { r = await panggil(model, null); raw = await r.text(); }
        if (r.status === 503 || r.status === 500 || r.status === 504) {
          await new Promise((s) => setTimeout(s, 700));
          r = await panggil(model, config); raw = await r.text();
          if (r.status === 400) { r = await panggil(model, null); raw = await r.text(); }
        }
        return { r, raw, model };
      };
      let hasil = await cobaModel(utama);
      // Model utama masih penuh atau kena batas: pindah ke model cadangan.
      if ([429, 500, 503, 504].includes(hasil.r.status) && cadangan && cadangan !== utama) {
        const alt = await cobaModel(cadangan);
        if (alt.r.ok) hasil = alt;
        else hasil.detail2 = `cadangan ${cadangan}: ${alt.r.status}`;
      }
      const { r, raw } = hasil;
      if (!r.ok) return { ok: false, status: r.status, detail: pesanGalat(raw) + (hasil.detail2 ? ` (${hasil.detail2})` : '') };
      const d = JSON.parse(raw);
      const c = d.candidates && d.candidates[0];
      const t = ((c && c.content && c.content.parts) || []).map((x) => x.text || '').join('').trim();
      if (!t) return { ok: false, status: 200, detail: 'jawaban kosong (' + ((c && c.finishReason) || (d.promptFeedback && d.promptFeedback.blockReason) || 'tidak diketahui') + ')' };
      return { ok: true, status: 200, teks: t, model: hasil.model };
    }

    if (env.ANTHROPIC_API_KEY) {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({
          model: env.MODEL_AI || 'claude-haiku-5-5',
          max_tokens: 400,
          system: sistem,
          messages: msgs.map((m) => ({ role: m.r === 'a' ? 'assistant' : 'user', content: m.t })),
        }),
      });
      const raw = await r.text();
      if (!r.ok) return { ok: false, status: r.status, detail: pesanGalat(raw) };
      const d = JSON.parse(raw);
      const t = ((d.content && d.content[0] && d.content[0].text) || '').trim();
      if (!t) return { ok: false, status: 200, detail: 'jawaban kosong' };
      return { ok: true, status: 200, teks: t };
    }
    return { ok: false, status: 0, detail: 'Belum ada API key AI (GEMINI_API_KEY atau ANTHROPIC_API_KEY).' };
  } catch (e) {
    return { ok: false, status: 0, detail: String(e && e.message ? e.message : e) };
  }
}

async function obrol(mentah, riwayat, env, p) {
  const P = panggilan(env);
  if (!env.GEMINI_API_KEY && !env.ANTHROPIC_API_KEY) {
    return teks(`Maaf ${P}, saya belum paham. Coba bilang: cek zona, rekap hari ini, catat order, atau batal.`);
  }
  const fakta = hitungFakta(p);
  let rekapHariIni = '';
  try {
    if (env.DB) rekapHariIni = await (await rekap(new URLSearchParams({ periode: 'hariini' }), env)).text();
  } catch { /* konteks tambahan saja */ }

  const sistem =
    `Kamu adalah asisten suara pribadi seorang driver GoSend (antar barang). Panggil dia "${P}". ` +
    `Kepribadianmu: ${env.GAYA_BAHASA || GAYA_DEFAULT} ` +
    'Jawabanmu akan DIBACAKAN lewat suara, jadi tulis seperti orang ngobrol, bukan seperti tulisan: bahasa Indonesia sehari-hari, ' +
    'kalimat pendek dan panjangnya bervariasi, sesekali pakai kata seperti "ya", "dong", "lho", "nih" secukupnya (jangan berlebihan), ' +
    'pakai koma dan titik sebagai jeda napas, maksimal 4 kalimat, ' +
    'tanpa emoji, tanpa tanda bintang atau pagar, tanpa daftar bernomor, tanpa tanda kurung. ' +
    'Kalau ditanya hal umum, jawab seperlunya dan jujur; kalau tidak tahu, bilang tidak tahu. ' +
    'Jangan mengarang data order, zona, atau angka. Untuk melihat zona ramai, rekap, mencatat order, atau membatalkan, ' +
    'arahkan dia mengucapkan perintah: cek zona, rekap hari ini, catat order, atau batal. ' +
    'Ingat, dia sedang bekerja di jalan: singkat, hangat, dan ingatkan hati-hati kalau pantas. ' +
    `Konteks sekarang (hanya untuk rujukan): ${JSON.stringify(fakta)}. ` +
    (rekapHariIni ? `Ringkasan hari ini: ${rekapHariIni}` : 'Belum ada ringkasan order hari ini.');

  const msgs = [...riwayat, { r: 'u', t: mentah }];
  const r = await panggilAI(env, sistem, msgs);
  if (!r.ok) {
    const out = teks(`Maaf ${P}, saya lagi tidak bisa menghubungi AI-nya. Coba lagi sebentar ya.`);
    out.headers.set('x-debug-error', headerAman(`AI ${r.status}: ${r.detail}`, env));
    return out;
  }
  const bersih = r.teks.replace(/[*_#`>]+/g, '').replace(/\s*\n+\s*/g, ' ').trim();
  return teks(bersih);
}

// ---------- Rekap ----------
function hitungRekap(rows) {
  let totalOngkos = 0, totalKm = 0, totalJalan = 0, totalJeda = 0;
  const perZona = {};
  const perJam = {};
  rows.forEach((o, i) => {
    totalOngkos += o.ongkos;
    totalKm += o.km;
    totalJalan += menit(o.selesai) - menit(o.mulai);
    const prev = rows[i - 1];
    if (prev && prev.tanggal === o.tanggal) totalJeda += Math.max(0, menit(o.mulai) - menit(prev.selesai));
    perZona[o.zona] = (perZona[o.zona] || 0) + 1;
    const jam = Number(o.mulai.split(':')[0]);
    perJam[jam] = (perJam[jam] || 0) + 1;
  });
  const n = rows.length;
  return {
    jumlah_order: n,
    total_ongkos: totalOngkos,
    rata_ongkos: n ? Math.round(totalOngkos / n) : 0,
    total_km: Math.round(totalKm * 100) / 100,
    rp_per_km: totalKm ? Math.round(totalOngkos / totalKm) : 0,
    menit_mengantar: totalJalan,
    menit_jeda: totalJeda,
    porsi_mengantar: totalJalan + totalJeda ? Math.round((totalJalan / (totalJalan + totalJeda)) * 100) : 0,
    order_per_zona: perZona,
    order_per_jam: perJam,
  };
}

async function rekap(p, env) {
  const gagalDB = butuhDB(env);
  if (gagalDB) return gagalDB;

  const hariIni = hariIniJakarta();
  let dari = p.get('dari');
  let sampai = p.get('sampai');
  let label = 'sejak awal pencatatan';
  const periode = p.get('periode');
  if (periode === 'hariini') { dari = sampai = hariIni; label = 'hari ini'; }
  else if (periode === '7hari') { dari = geser(hariIni, -6); sampai = hariIni; label = 'tujuh hari terakhir'; }
  else if (dari || sampai) label = 'periode yang diminta';
  dari = /^\d{4}-\d{2}-\d{2}$/.test(dari || '') ? dari : '0000-00-00';
  sampai = /^\d{4}-\d{2}-\d{2}$/.test(sampai || '') ? sampai : '9999-12-31';

  const { results } = await env.DB.prepare(
    'SELECT tanggal, mulai, selesai, zona, km, ongkos FROM orders WHERE tanggal BETWEEN ? AND ? ORDER BY tanggal, mulai'
  ).bind(dari, sampai).all();

  const r = hitungRekap(results);
  if (p.get('format') === 'json') return json({ periode: label, dari, sampai, ...r });

  const P = panggilan(env);
  if (r.jumlah_order === 0) return teks(`Belum ada order yang tercatat untuk ${label}, ${P}.`);
  const zonaTop = Object.entries(r.order_per_zona).sort((a, b) => b[1] - a[1])[0];
  return teks(
    `Laporan ${label}, ${P}. Ada ${r.jumlah_order} order, total ongkos ${rp(r.total_ongkos)} rupiah, ` +
      `rata-rata ${rp(r.rp_per_km)} rupiah per kilometer. ` +
      `Waktu mengantar ${r.menit_mengantar} menit, sedangkan jeda antar order ${r.menit_jeda} menit, ` +
      `jadi porsi mengantarnya sekitar ${r.porsi_mengantar} persen. ` +
      `Zona yang paling sering jadi tempat jemput adalah ${lisan(zonaTop[0])}, ${zonaTop[1]} order.`
  );
}
