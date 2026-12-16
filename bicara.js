// Halaman push-to-talk: satu tombol besar. Ketuk, bicara, lalu dijawab dengan suara.
// Dilayani oleh Worker di /bicara?key=KUNCI. Kunci dibaca dari alamat halaman, tidak ditanam di sini.
export const HALAMAN_BICARA = `<!doctype html>
<html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#0b1d12">
<meta name="mobile-web-app-capable" content="yes">
<title>Bicara</title>
<style>
:root{color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;min-height:100svh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;padding:20px;background:#0b1d12;color:#e8f5ec;font-family:system-ui,sans-serif;text-align:center}
#tombol{width:min(70vw,300px);aspect-ratio:1;border-radius:50%;border:0;background:#1faa59;color:#fff;font-size:26px;font-weight:700;box-shadow:0 0 0 12px #1faa5933;touch-action:manipulation}
#tombol.dengar{background:#e5484d;box-shadow:0 0 0 14px #e5484d44}
#tombol.proses{background:#c99a06;box-shadow:0 0 0 12px #c99a0644}
#status{font-size:18px;min-height:1.4em;opacity:.85}
#dengar,#jawab{max-width:640px;width:100%;font-size:18px;line-height:1.5}
#dengar{opacity:.7;font-style:italic}
#jawab{background:#12301e;border-radius:14px;padding:14px 16px;text-align:left;display:none;white-space:pre-wrap}
.kecil{font-size:13px;opacity:.55}
</style></head><body>
<button id="tombol">Ketuk lalu bicara</button>
<div id="status">Siap, Bos Rifki</div>
<div id="dengar"></div>
<div id="jawab"></div>
<div class="kecil">Contoh: "cek zona", "rekap hari ini", "catat order Pedurungan 5 kilo 11 ribu 15 menit", "batal"</div>
<script>
const KUNCI = new URLSearchParams(location.search).get('key') || '';
const $ = id => document.getElementById(id);
const tombol = $('tombol'), status = $('status'), dengar = $('dengar'), jawab = $('jawab');
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let sibuk = false, rec = null, posisi = null;

function atur(kelas, teks, st) { tombol.className = kelas; tombol.textContent = teks; status.textContent = st; }
function siap() { sibuk = false; atur('', 'Ketuk lalu bicara', 'Siap, Bos Rifki'); }

function ambilPosisi() {
  return new Promise(res => {
    if (!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition(
      p => res({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => res(null),
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 });
  });
}

function ucapkan(teks) {
  return new Promise(res => {
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(teks);
      u.lang = 'id-ID';
      const v = speechSynthesis.getVoices().find(x => x.lang && x.lang.toLowerCase().startsWith('id'));
      if (v) u.voice = v;
      u.rate = 1.0; u.pitch = 1.15;
      u.onend = u.onerror = () => res();
      speechSynthesis.speak(u);
    } catch (e) { res(); }
  });
}

async function kirim(kalimat) {
  atur('proses', 'Sebentar...', 'Bos Rifki lagi dicek');
  const pos = await ambilPosisi();
  let q = '/tanya?key=' + encodeURIComponent(KUNCI);
  if (pos) q += '&lat=' + pos.lat + '&lng=' + pos.lng;
  let balas;
  try {
    const r = await fetch(q, { method: 'POST', headers: { 'content-type': 'text/plain;charset=utf-8' }, body: kalimat });
    balas = await r.text();
  } catch (e) { balas = 'Maaf Bos, sinyalnya lagi bermasalah. Coba ketuk lagi ya.'; }
  jawab.style.display = 'block'; jawab.textContent = balas;
  atur('proses', 'Bicara...', 'Lagi dijawab');
  await ucapkan(balas);
  siap();
}

function mulai() {
  if (sibuk) { if (rec) try { rec.stop(); } catch (e) {} return; }
  if (!SR) { status.textContent = 'Browser ini belum bisa pengenalan suara. Pakai Chrome ya.'; return; }
  sibuk = true; jawab.style.display = 'none'; dengar.textContent = '';
  speechSynthesis.cancel();
  rec = new SR(); rec.lang = 'id-ID'; rec.interimResults = true; rec.maxAlternatives = 1; rec.continuous = false;
  let akhir = '', terkirim = false;
  rec.onstart = () => atur('dengar', 'Saya dengar...', 'Silakan bicara, Bos');
  rec.onresult = e => {
    let t = '';
    for (const r of e.results) { t += r[0].transcript; if (r.isFinal) akhir = t; }
    dengar.textContent = '"' + t + '"';
    if (!akhir) akhir = '';
    rec._terakhir = t;
  };
  rec.onerror = e => {
    if (terkirim) return;
    terkirim = true;
    const pesan = e.error === 'not-allowed' ? 'Izin mikrofon belum diberikan. Buka pengaturan situs di Chrome, izinkan mikrofon.'
      : e.error === 'no-speech' ? 'Tidak ada suara terdengar. Ketuk lagi ya, Bos.'
      : 'Suaranya belum tertangkap. Ketuk lagi ya.';
    siap(); status.textContent = pesan;
  };
  rec.onend = () => {
    if (terkirim) return;
    terkirim = true;
    const kalimat = (akhir || rec._terakhir || '').trim();
    if (!kalimat) { siap(); status.textContent = 'Tidak ada suara terdengar. Ketuk lagi ya, Bos.'; return; }
    kirim(kalimat);
  };
  try { rec.start(); } catch (e) { siap(); }
}
tombol.addEventListener('click', mulai);
if (speechSynthesis) speechSynthesis.getVoices();
</script></body></html>`;
