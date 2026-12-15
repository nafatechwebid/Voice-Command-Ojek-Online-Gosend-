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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const p = url.searchParams;
    const key = p.get('key') || request.headers.get('x-key');

    if (!env.KUNCI || !samaAman(key, env.KUNCI)) {
      return teks('Maaf ya, kuncinya belum cocok.', 401);
    }

    const path = url.pathname.replace(/\/+$/, '') || '/';
    const m = request.method;
    try {
      if (path === '/' && m === 'GET') return await cekZona(p, env);
      if (path === '/rekap' && m === 'GET') return await rekap(p, env);
      if (path === '/orders' && m === 'GET') return await daftarOrder(p, env);
      if (path === '/catat' && m === 'POST') return await catat(request, env);
      if (path === '/batal' && m === 'POST') return await batal(env);
      if (path === '/catat' || path === '/batal') return teks('Endpoint ini memakai metode POST ya.', 405);
      return teks('Alamat tidak ditemukan.', 404);
    } catch (err) {
      console.error(err);
      return teks('Maaf, ada gangguan di sisi server. Coba lagi sebentar ya.', 500);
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
async function cekZona(p, env) {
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
      nama: k.nama,
      jarak_km: k.km === null ? null : Math.round(k.km * 10) / 10,
      skor: k.skor,
    })),
  };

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
    `Dari ${z.nama}, ${kmTeks} kilometer, ongkos ${rp(ongkos)} rupiah, sekitar ${rp(perKm)} rupiah per kilometer.`,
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
    `Siap, ${P}. Order terakhir dari ${last.zona} pukul ${last.mulai} dengan ongkos ${rp(last.ongkos)} rupiah sudah saya batalkan.`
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
      `Zona yang paling sering jadi tempat jemput adalah ${zonaTop[0]}, ${zonaTop[1]} order.`
  );
}
