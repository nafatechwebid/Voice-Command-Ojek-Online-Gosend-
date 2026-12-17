// Halaman push-to-talk + panel debug. Berisi banyak baris pendek (bukan satu baris panjang)
// supaya tahan saat diunggah lewat HP. Tidak ada kunci di dalamnya.
export const HALAMAN_BICARA = String.raw`<!doctype html>
<html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#0b1d12">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" href="/ikon-192.png">
<meta name="mobile-web-app-capable" content="yes">
<title>Bicara</title>
<style>
:root{color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;min-height:100svh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:20px 20px 80px;background:#0b1d12;color:#e8f5ec;font-family:system-ui,sans-serif;text-align:center}
#tombol{width:min(62vw,280px);aspect-ratio:1;border-radius:50%;border:0;background:#1faa59;color:#fff;font-size:26px;font-weight:700;box-shadow:0 0 0 12px #1faa5933;touch-action:manipulation}
#tombol.dengar{background:#e5484d;box-shadow:0 0 0 14px #e5484d44}
#tombol.proses{background:#c99a06;box-shadow:0 0 0 12px #c99a0644}
#status{font-size:18px;min-height:1.4em;opacity:.85}
#dengar,#jawab{max-width:640px;width:100%;font-size:18px;line-height:1.5}
#dengar{opacity:.7;font-style:italic}
#jawab{background:#12301e;border-radius:14px;padding:14px 16px;text-align:left;display:none;white-space:pre-wrap}
.baris{display:flex;gap:8px;max-width:640px;width:100%}
.baris input{flex:1;min-width:0;padding:13px;font-size:17px;border-radius:12px;border:1px solid #2c6b44;background:#12301e;color:#fff}
.baris button,#simpan{padding:0 18px;border:0;border-radius:12px;background:#1faa59;color:#fff;font-size:17px;font-weight:700}
.kecil{font-size:13px;opacity:.55;max-width:560px}
#dbgBtn{position:fixed;right:12px;bottom:12px;z-index:50;border:0;border-radius:999px;background:#2a2f2d;color:#fff;font:600 13px system-ui;padding:10px 15px;cursor:pointer}
#dbgBtn.bad{background:#d92d20}
#dbg{position:fixed;left:0;right:0;bottom:0;z-index:60;background:#070b09;color:#d7e3df;border-top:2px solid #1faa59;max-height:72vh;display:none;flex-direction:column;font:12px/1.45 ui-monospace,Menlo,Consolas,monospace;text-align:left}
#dbg.on{display:flex}
#dbgBar{display:flex;flex-wrap:wrap;gap:6px;padding:8px;border-bottom:1px solid #20302a}
#dbgBar button{border:1px solid #3a4a47;background:#14201b;color:#d7e3df;border-radius:8px;padding:7px 10px;font:inherit;cursor:pointer}
#dbgInfo{padding:6px 8px;color:#8fa59d;border-bottom:1px solid #20302a;white-space:pre-wrap;word-break:break-word}
#dbgLog{overflow:auto;padding:8px;flex:1;min-height:130px}
#dbg{overflow:auto}
#dbgSuara{padding:8px;border-bottom:1px solid #20302a;font-size:12px}
#dbgSuara select{width:100%;padding:8px;background:#14201b;color:#d7e3df;border:1px solid #3a4a47;border-radius:8px;font:inherit;margin:4px 0 8px}
#dbgSuara input[type=range]{width:100%}
.dl{padding:3px 0;border-bottom:1px dashed #1b2823;white-space:pre-wrap;word-break:break-word}
.dl.error{color:#ff8a80}.dl.warn{color:#ffd166}.dl.ok{color:#7ee0a1}.dl.info{color:#9ec5ff}
</style></head><body>
<div id="kunci" style="display:none;max-width:420px;width:100%">
<p>Masukkan kunci sekali saja. Nanti diingat di HP ini.</p>
<input id="isi" type="password" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Kunci" style="width:100%;padding:14px;font-size:18px;border-radius:10px;border:1px solid #2c6b44;background:#12301e;color:#fff">
<label style="display:block;margin-top:10px;font-size:15px;opacity:.8"><input type="checkbox" id="lihat"> Tampilkan kunci (supaya bisa dicek salah ketik)</label>
<button id="simpan" style="margin-top:12px;width:100%;padding:14px">Simpan</button>
</div>
<button id="tombol">Ketuk lalu bicara</button>
<div id="status">Siap, Bos Rifki</div>
<div id="dengar"></div>
<div id="jawab"></div>
<div class="baris" id="ketik"><input id="teksIn" placeholder="atau ketik di sini..." autocomplete="off" aria-label="Ketik pesan"><button id="kirimTeks">Kirim</button></div>
<div class="kecil">Contoh: "cek zona", "rekap hari ini", "catat order Pedurungan 5 kilo 11 ribu 15 menit", "batal". Atau ngobrol biasa kalau kunci AI sudah dipasang.</div>
<button id="dbgBtn" aria-label="Buka panel debug">Debug</button>
<div id="dbg" role="dialog" aria-label="Panel debug">
<div id="dbgBar"><button id="bServer">Cek server</button><button id="bSuara">Tes suara</button><button id="bLokasi">Tes lokasi</button><button id="bSalin">Salin log</button><button id="bHapus">Hapus</button><button id="bTutup">Tutup</button></div>
<div id="dbgSuara">
<div>Suara jawaban (pilih yang berlabel Indonesia, id-ID)</div>
<select id="pSuara" aria-label="Pilih suara"></select>
<div>Kecepatan: <b id="vRate"></b></div><input id="pRate" type="range" min="0.7" max="1.3" step="0.05" aria-label="Kecepatan bicara">
<div>Nada (makin tinggi makin ceria): <b id="vPitch"></b></div><input id="pPitch" type="range" min="0.8" max="1.5" step="0.05" aria-label="Nada suara">
</div>
<div id="dbgInfo"></div><div id="dbgLog"></div></div>
<script>
var $ = function (id) { return document.getElementById(id); };
var DBG = [], dbgBad = 0;
function dbg(level, msg) {
  var t = new Date().toLocaleTimeString('id-ID', { hour12: false });
  DBG.push({ t: t, l: level, m: String(msg) }); if (DBG.length > 300) DBG.shift();
  if (level === 'error') { dbgBad++; var b = $('dbgBtn'); if (b) { b.classList.add('bad'); b.textContent = 'Debug (' + dbgBad + ')'; } }
  dbgRender();
}
function dbgRender() {
  var box = $('dbgLog'); if (!box) return; box.textContent = '';
  DBG.forEach(function (x) { var d = document.createElement('div'); d.className = 'dl ' + x.l; d.textContent = x.t + ' [' + x.l + '] ' + x.m; box.appendChild(d); });
  box.scrollTop = box.scrollHeight;
}
function dbgSafe(v) { try { return typeof v === 'string' ? v : JSON.stringify(v); } catch (e) { return String(v); } }
window.addEventListener('error', function (e) { dbg('error', 'JS: ' + e.message + ' (baris ' + e.lineno + ')'); });
window.addEventListener('unhandledrejection', function (e) { dbg('error', 'Promise ditolak: ' + ((e.reason && e.reason.message) || e.reason)); });
['error', 'warn'].forEach(function (k) { var o = console[k]; console[k] = function () { try { dbg(k, 'console.' + k + ': ' + [].map.call(arguments, dbgSafe).join(' ')); } catch (e) {} o.apply(console, arguments); }; });

// Semua panggilan ke server dicatat: alamat (tanpa kunci), status, waktu, dan pesan galat dari server.
(function () {
  var of = window.fetch;
  window.fetch = function (u, o) {
    var path = String(u), t0 = performance.now(), info = '';
    try { if (o && o.body) { var j = JSON.parse(o.body); info = ' kirim: ' + Object.keys(j).join(','); } } catch (e) {}
    return of.apply(this, arguments).then(function (r) {
      var ms = Math.round(performance.now() - t0), line = (o && o.method || 'GET') + ' ' + path + ' -> ' + r.status + ' (' + ms + ' ms)' + info;
      var de = r.headers.get('x-debug-error');
      if (de) { dbg('error', line + '\nPesan dari server: ' + de); return r; }
      if (r.ok) { dbg('ok', line); return r; }
      return r.clone().text().then(function (tx) { dbg('error', line + '\nJawaban server: ' + tx.slice(0, 400)); return r; }).catch(function () { dbg('error', line); return r; });
    }, function (err) { dbg('error', (o && o.method || 'GET') + ' ' + path + ' GAGAL KONEKSI: ' + err.message + ' (cek sinyal/internet)'); throw err; });
  };
})();

var KUNCI = '';
try {
  var dariUrl = new URLSearchParams(location.search).get('key');
  if (dariUrl) { localStorage.setItem('kunci', dariUrl); history.replaceState(null, '', location.pathname); }
  KUNCI = localStorage.getItem('kunci') || '';
} catch (e) { dbg('warn', 'Penyimpanan HP tidak bisa dibaca: ' + e.message); }
function tampilanKunci() {
  var ada = !!KUNCI;
  $('kunci').style.display = ada ? 'none' : 'block';
  $('tombol').style.display = ada ? '' : 'none';
  $('ketik').style.display = ada ? '' : 'none';
}
tampilanKunci();
$('lihat').addEventListener('change', function () { $('isi').type = this.checked ? 'text' : 'password'; });
$('simpan').addEventListener('click', function () {
  var v = $('isi').value.trim(); if (!v) return;
  try { localStorage.setItem('kunci', v); } catch (e) {}
  KUNCI = v; tampilanKunci(); dbg('info', 'Kunci disimpan di HP ini (' + v.length + ' karakter).');
});

var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
var sibuk = false, rec = null, riwayat = [];
var lblStatus = $('status'), dengar = $('dengar'), jawab = $('jawab'), tombol = $('tombol');
function atur(kelas, teks, st) { tombol.className = kelas; tombol.textContent = teks; lblStatus.textContent = st; }
function siap() { sibuk = false; atur('', 'Ketuk lalu bicara', 'Siap, Bos Rifki'); }

function ambilPosisi() {
  return new Promise(function (res) {
    if (!navigator.geolocation) { dbg('warn', 'Lokasi: browser tidak mendukung'); return res(null); }
    navigator.geolocation.getCurrentPosition(
      function (p) { dbg('ok', 'Lokasi: ' + p.coords.latitude.toFixed(4) + ', ' + p.coords.longitude.toFixed(4) + ' (akurasi ' + Math.round(p.coords.accuracy) + ' m)'); res({ lat: p.coords.latitude, lng: p.coords.longitude }); },
      function (e) { dbg('warn', 'Lokasi gagal: kode ' + e.code + ' ' + e.message + (e.code === 1 ? ' (izin lokasi ditolak)' : '')); res(null); },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 });
  });
}

var PREF = { uri: '', rate: 1.0, pitch: 1.15 };
try {
  var tersimpan = JSON.parse(localStorage.getItem('suara') || '{}');
  if (tersimpan.uri) PREF.uri = tersimpan.uri;
  if (tersimpan.rate) PREF.rate = Number(tersimpan.rate) || 1.0;
  if (tersimpan.pitch) PREF.pitch = Number(tersimpan.pitch) || 1.15;
} catch (e) {}
function simpanPref() { try { localStorage.setItem('suara', JSON.stringify(PREF)); } catch (e) {} }
function daftarSuara() { try { return speechSynthesis.getVoices() || []; } catch (e) { return []; } }
function suaraIndo(x) { return !!(x.lang && x.lang.toLowerCase().replace('_', '-').indexOf('id') === 0); }
function pilihSuara() {
  var v = daftarSuara();
  if (PREF.uri) { var p = v.find(function (x) { return x.voiceURI === PREF.uri; }); if (p) return p; }
  return v.find(suaraIndo) || null;
}
// Kalimat dipecah supaya ada jeda napas, dan tidak ada potongan yang terlalu panjang (Chrome kadang berhenti di tengah kalimat panjang).
function pecahKalimat(teks) {
  var out = [];
  String(teks).replace(/\s+/g, ' ').trim().split(/(?<=[.!?;])\s+/).forEach(function (k) {
    if (k.length <= 140) { out.push(k); return; }
    var cur = '';
    k.split(/(?<=,)\s+/).forEach(function (p) {
      if (cur && (cur + ' ' + p).length > 140) { out.push(cur); cur = p; } else { cur = cur ? cur + ' ' + p : p; }
    });
    if (cur) out.push(cur);
  });
  return out.filter(Boolean);
}
function ucapkan(teks) {
  return new Promise(function (res) {
    try {
      speechSynthesis.cancel();
      var kal = pecahKalimat(teks), i = 0, v = pilihSuara();
      if (!v) dbg('warn', 'Suara bahasa Indonesia tidak ditemukan, memakai suara bawaan. Pasang suara Indonesia di pengaturan Text-to-speech HP, lalu pilih di panel ini.');
      (function lanjut() {
        if (i >= kal.length) return res();
        var u = new SpeechSynthesisUtterance(kal[i++]);
        u.lang = 'id-ID'; if (v) u.voice = v; u.rate = PREF.rate; u.pitch = PREF.pitch;
        u.onend = function () { setTimeout(lanjut, 140); };
        u.onerror = function (e) { if (e.error !== 'interrupted' && e.error !== 'canceled') dbg('error', 'Suara gagal: ' + (e.error || 'tidak diketahui')); res(); };
        speechSynthesis.speak(u);
      })();
    } catch (e) { dbg('error', 'Suara gagal: ' + e.message); res(); }
  });
}
function isiDaftarSuara() {
  var sel = $('pSuara'); if (!sel) return;
  var v = daftarSuara(), id = v.filter(suaraIndo), lain = v.filter(function (x) { return !suaraIndo(x); });
  sel.textContent = '';
  var o = document.createElement('option'); o.value = ''; o.textContent = 'Otomatis (suara Indonesia pertama)'; sel.appendChild(o);
  id.forEach(function (x) { var op = document.createElement('option'); op.value = x.voiceURI; op.textContent = x.name + ' (' + x.lang + ')'; sel.appendChild(op); });
  if (lain.length) {
    var g = document.createElement('optgroup'); g.label = id.length ? 'Bahasa lain (aksen asing)' : 'Belum ada suara Indonesia. Bahasa lain:';
    lain.forEach(function (x) { var op = document.createElement('option'); op.value = x.voiceURI; op.textContent = x.name + ' (' + x.lang + ')'; g.appendChild(op); });
    sel.appendChild(g);
  }
  sel.value = PREF.uri || '';
  if (sel.value !== (PREF.uri || '')) sel.value = '';
}
function tampilPref() { $('pRate').value = PREF.rate; $('pPitch').value = PREF.pitch; $('vRate').textContent = PREF.rate.toFixed(2); $('vPitch').textContent = PREF.pitch.toFixed(2); }

async function kirim(kalimat) {
  atur('proses', 'Sebentar...', 'Bos Rifki lagi dicek');
  dbg('info', 'Kalimat: "' + kalimat + '"');
  var pos = await ambilPosisi();
  var q = '/tanya' + (pos ? '?lat=' + pos.lat + '&lng=' + pos.lng : '');
  var balas;
  try {
    var r = await fetch(q, { method: 'POST', headers: { 'content-type': 'application/json', 'x-key': KUNCI }, body: JSON.stringify({ q: kalimat, h: riwayat.slice(-6) }) });
    balas = await r.text();
    if (r.status === 401) { try { localStorage.removeItem('kunci'); } catch (e) {} KUNCI = ''; balas = 'Kuncinya belum cocok, Bos. Masukkan kunci lagi ya.'; tampilanKunci(); }
    else { riwayat.push({ r: 'u', t: kalimat }); riwayat.push({ r: 'a', t: balas }); }
  } catch (e) { balas = 'Maaf Bos, sinyalnya lagi bermasalah. Coba ketuk lagi ya.'; }
  jawab.style.display = 'block'; jawab.textContent = balas;
  atur('proses', 'Bicara...', 'Lagi dijawab');
  await ucapkan(balas);
  siap();
}

function mulai() {
  if (sibuk) { if (rec) try { rec.stop(); } catch (e) {} return; }
  if (!SR) { lblStatus.textContent = 'Browser ini belum bisa pengenalan suara. Pakai Chrome ya.'; dbg('error', 'SpeechRecognition tidak tersedia di browser ini.'); return; }
  sibuk = true; jawab.style.display = 'none'; dengar.textContent = '';
  try { speechSynthesis.cancel(); } catch (e) {}
  rec = new SR(); rec.lang = 'id-ID'; rec.interimResults = true; rec.maxAlternatives = 1; rec.continuous = false;
  var akhir = '', terkirim = false;
  rec.onstart = function () { dbg('info', 'Mikrofon mulai mendengar'); atur('dengar', 'Saya dengar...', 'Silakan bicara, Bos'); };
  rec.onspeechstart = function () { dbg('info', 'Suara terdeteksi'); };
  rec.onnomatch = function () { dbg('warn', 'Suara terdengar tapi tidak dikenali'); };
  rec.onresult = function (e) {
    var t = '';
    for (var i = 0; i < e.results.length; i++) { var r = e.results[i]; t += r[0].transcript; if (r.isFinal) { akhir = t; dbg('info', 'Hasil akhir (keyakinan ' + Math.round((r[0].confidence || 0) * 100) + '%): ' + t); } }
    dengar.textContent = '"' + t + '"'; rec._terakhir = t;
  };
  rec.onerror = function (e) {
    dbg('error', 'Pengenalan suara error: ' + e.error + (e.message ? ' - ' + e.message : ''));
    if (terkirim) return; terkirim = true;
    var pesan = e.error === 'not-allowed' ? 'Izin mikrofon belum diberikan. Buka pengaturan situs di Chrome, izinkan mikrofon.'
      : e.error === 'no-speech' ? 'Tidak ada suara terdengar. Ketuk lagi ya, Bos.'
      : e.error === 'network' ? 'Pengenalan suara butuh internet. Cek sinyal ya.'
      : 'Suaranya belum tertangkap. Ketuk lagi ya.';
    siap(); lblStatus.textContent = pesan;
  };
  rec.onend = function () {
    dbg('info', 'Mikrofon berhenti');
    if (terkirim) return; terkirim = true;
    var kalimat = (akhir || rec._terakhir || '').trim();
    if (!kalimat) { siap(); lblStatus.textContent = 'Tidak ada suara terdengar. Ketuk lagi ya, Bos.'; return; }
    kirim(kalimat);
  };
  try { rec.start(); } catch (e) { dbg('error', 'Gagal memulai mikrofon: ' + e.message); siap(); }
}
tombol.addEventListener('click', mulai);

function kirimKetikan() {
  var v = $('teksIn').value.trim(); if (!v || sibuk) return;
  $('teksIn').value = ''; sibuk = true; jawab.style.display = 'none'; dengar.textContent = '"' + v + '"'; kirim(v);
}
$('kirimTeks').addEventListener('click', kirimKetikan);
$('teksIn').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); kirimKetikan(); } });

// ---- Panel debug ----
function infoPerangkat() {
  var standalone = false; try { standalone = window.matchMedia('(display-mode: standalone)').matches; } catch (e) {}
  return 'Browser: ' + navigator.userAgent + '\nOnline: ' + navigator.onLine + ' | HTTPS: ' + window.isSecureContext + ' | Mode aplikasi: ' + standalone +
    '\nPengenalan suara: ' + !!SR + ' | Suara jawaban: ' + !!window.speechSynthesis + ' | Lokasi: ' + !!navigator.geolocation +
    '\nService worker aktif: ' + !!(navigator.serviceWorker && navigator.serviceWorker.controller) + ' | Kunci tersimpan: ' + (KUNCI ? 'ya, ' + KUNCI.length + ' karakter' : 'belum');
}
function cekIzin() {
  if (!navigator.permissions) return;
  ['microphone', 'geolocation'].forEach(function (n) {
    navigator.permissions.query({ name: n }).then(function (s) { dbg(s.state === 'denied' ? 'error' : 'info', 'Izin ' + (n === 'microphone' ? 'mikrofon' : 'lokasi') + ': ' + s.state); }).catch(function () {});
  });
}
$('dbgInfo').textContent = infoPerangkat();
$('dbgBtn').onclick = function () { isiDaftarSuara(); $('dbgInfo').textContent = infoPerangkat(); $('dbg').classList.toggle('on'); dbgRender(); };
$('bTutup').onclick = function () { $('dbg').classList.remove('on'); };
$('bHapus').onclick = function () { DBG = []; dbgBad = 0; $('dbgBtn').classList.remove('bad'); $('dbgBtn').textContent = 'Debug'; dbgRender(); };
$('bSalin').onclick = function () {
  var tx = infoPerangkat() + '\n\n' + DBG.map(function (x) { return x.t + ' [' + x.l + '] ' + x.m; }).join('\n');
  (navigator.clipboard ? navigator.clipboard.writeText(tx) : Promise.reject(new Error('clipboard tidak tersedia')))
    .then(function () { $('bSalin').textContent = 'Tersalin'; setTimeout(function () { $('bSalin').textContent = 'Salin log'; }, 1200); })
    .catch(function (e) { dbg('warn', 'Gagal menyalin: ' + e.message); });
};
$('bServer').onclick = function () {
  if (!KUNCI) { dbg('error', 'Kunci belum diisi.'); return; }
  dbg('info', 'Memeriksa server...');
  fetch('/debug?ai=1', { headers: { 'x-key': KUNCI } }).then(function (r) { return r.ok ? r.json() : r.text().then(function (t) { throw new Error(r.status + ' ' + t); }); }).then(function (d) {
    dbg(d.db.ok ? 'ok' : 'error', 'Versi: ' + d.versi + ' | ' + d.waktu + '\nZona: ' + d.zona + ', jadwal: ' + d.jadwal + '\nDatabase: ' + (d.db.terpasang ? (d.db.ok ? 'OK, ' + d.db.order + ' order' : 'ERROR ' + d.db.error) : 'TIDAK TERPASANG'));
    var a = d.ai, t = a.tes;
    dbg(a.pakai === 'tidak ada' ? 'warn' : (t && t.ok ? 'ok' : 'error'), 'AI: ' + a.pakai + ' (Gemini key: ' + (a.gemini_key ? 'ada' : 'belum') + ', Claude key: ' + (a.anthropic_key ? 'ada' : 'belum') + ')' + (t ? '\nTes AI: ' + (t.ok ? 'OK' : 'GAGAL status ' + t.status + ' ' + t.detail) : ''));
  }).catch(function (e) { dbg('error', 'Cek server gagal: ' + e.message); });
};
$('bSuara').onclick = function () {
  var v = daftarSuara(), id = v.filter(suaraIndo), pakai = pilihSuara();
  dbg(id.length ? 'info' : 'warn', 'Suara terpasang: ' + v.length + ', bahasa Indonesia: ' + id.length + (id.length ? ' (' + id.map(function (x) { return x.name; }).join(', ') + ')' : ' (pasang suara Indonesia di pengaturan Text-to-speech HP)') + '\nDipakai: ' + (pakai ? pakai.name + ' (' + pakai.lang + ')' : 'bawaan') + ', kecepatan ' + PREF.rate.toFixed(2) + ', nada ' + PREF.pitch.toFixed(2));
  ucapkan('Tes suara ya, Bos Rifki. Kalau sudah enak didengar, tinggal bilang saja. Kalau masih kaku, kita atur pelan-pelan lagi.');
};
$('pSuara').onchange = function () { PREF.uri = this.value; simpanPref(); dbg('info', 'Suara dipilih: ' + (this.value ? this.options[this.selectedIndex].textContent : 'otomatis')); };
$('pRate').oninput = function () { PREF.rate = Number(this.value); $('vRate').textContent = PREF.rate.toFixed(2); simpanPref(); };
$('pPitch').oninput = function () { PREF.pitch = Number(this.value); $('vPitch').textContent = PREF.pitch.toFixed(2); simpanPref(); };
$('bLokasi').onclick = function () { ambilPosisi(); };
tampilPref(); isiDaftarSuara();
if (window.speechSynthesis) { try { speechSynthesis.onvoiceschanged = function () { isiDaftarSuara(); var v = pilihSuara(); dbg('info', 'Suara Indonesia: ' + (v ? v.name : 'tidak ada')); }; } catch (e) {} }
dbg('info', 'Halaman siap. Ketuk Debug kapan saja untuk melihat log.');
cekIzin();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(function (e) { dbg('warn', 'Service worker gagal: ' + e.message); });
</script></body></html>
`;
