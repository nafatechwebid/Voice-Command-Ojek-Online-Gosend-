-- Data awal: 5 order GoSend tanggal 14 Desember 2026 (dari riwayat Trip aplikasi Gojek)
INSERT OR IGNORE INTO orders (tanggal, mulai, selesai, zona, km, ongkos, bayar, trx_id, catatan) VALUES
  ('2026-12-14', '09:55', '10:18', 'Semarang Timur - Mlatibaru', 6.4,   12800, 'GoPay',         'GK-91-360481981', 'Jemput Jl. Ngembun; antar Jl. Kapas Tengah Raya'),
  ('2026-12-14', '11:21', '11:55', 'Pedurungan - Tlogosari',     13.35, 28200, 'GoPay + Tunai',  'GK-91-360522224', 'Jemput Jl. Tlogo Mukti Barat; antar Tawangsari, Semarang Barat'),
  ('2026-12-14', '12:20', '13:04', 'Semarang Barat - Karangayu', 19.08, 38600, 'GoPay',          'GK-91-360545327', 'Jemput Jl. Damarwulan I; antar CV Mekar Cahaya Mas, Jl. Raya Kuripan'),
  ('2026-12-14', '13:17', '13:33', 'Mranggen - Kalitengah',      5.91,  14000, 'GoPay',          'GK-91-360565817', 'Jemput Jl. Kalitengah; antar Ameera Cosmetik, Jetis'),
  ('2026-12-14', '16:03', '16:17', 'Pedurungan - Tlogosari',     5.69,  11600, 'Tunai',          'GK-91-360639009', 'Jemput Klinik Pratama Super Skin, Jl. Fatmawati; antar Batursari, Mranggen');

-- Tambahan: order 15 dan 17 Desember 2026 (dari riwayat Trip aplikasi Gojek)
INSERT OR IGNORE INTO orders (tanggal, mulai, selesai, zona, km, ongkos, bayar, trx_id, catatan) VALUES
  ('2026-12-15', '09:54', '10:08', 'Semarang Timur - Mlatibaru',    4.36,  11600, 'GoPay', 'GK-91-360817862', 'Jemput Jl. Kampung Djadhoel, Rejomulyo; antar Jl. MH Thamrin 132, Miroto'),
  ('2026-12-15', '10:16', '11:15', 'Semarang Tengah - Gajah Mada', 30.17, 58800, 'Tunai', 'GK-91-360829429', 'Jemput Toko Pusat, Jl. Gajah Mada, Kembangsari; antar PT Macroprima, Jl. Raya Karangjati - Pringapus'),
  ('2026-12-17', '14:09', '15:37', 'Semarang Tengah - Gajah Mada', 27.32, 52400, 'Tunai', 'GK-91-361632713', 'Jemput Toko Putra Kencana, Jl. Petolongan 46, Purwodinatan; antar Jl. Cendrawasih RT04 RW01');

-- Tambahan: order 18 Desember 2026 (dari riwayat Trip aplikasi Gojek)
INSERT OR IGNORE INTO orders (tanggal, mulai, selesai, zona, km, ongkos, bayar, trx_id, catatan) VALUES
  ('2026-12-18', '10:00', '10:27', 'Semarang Utara - Kota Lama',   4.8,  10400, 'GoPay', 'GK-91-361866773', 'Jemput Bobobox Kota Lama, Jl. Letjen Suprapto; antar Candiland Apartment, Jl. Diponegoro'),
  ('2026-12-18', '10:42', '11:00', 'Semarang Selatan - Mugassari', 4.29, 11600, 'GoPay', 'GK-91-361886485', 'Jemput 5ASec, Jl. Veteran 35, Mugassari; antar Shera Suites, Jl. Indraprasta 67, Pindrikan Lor'),
  ('2026-12-18', '11:07', '11:26', 'Semarang Tengah - Paragon',    2.6,  10800, 'Tunai', 'GK-91-361902911', 'Jemput Mako Bakery, Paragon Mall, Sekayu; antar Jl. Kaligarang 28, Petompon'),
  ('2026-12-18', '13:44', '14:05', 'Semarang Timur - Mlatibaru',   5.23, 10800, 'GoPay', 'GK-11-903657073', 'Jemput Cat Sapporo, Jl. Halmahera Raya 26; antar Jl. Condrorejo 11'),
  ('2026-12-18', '14:18', '14:49', 'Pedurungan - Tlogosari',       8.15, 18600, 'Tunai', 'GK-91-362014286', 'Jemput Kusuma Jaya Apotik, Jl. Parang Klitik Raya, Perumnas Tlogosari; antar Jl. Pucang Gading Raya 156'),
  ('2026-12-18', '16:00', '16:09', 'Pedurungan - Tlogosari',       2.99, 8800,  'GoPay', 'GK-91-362066596', 'Jemput Toko Anugrah Ilmu, Jl. Majapahit, Pedurungan Lor; antar Jl. Plamongan Permai IV 448'),
  ('2026-12-18', '16:31', '16:45', 'Pedurungan - Tlogosari',       4.78, 10400, 'Tunai', 'GK-91-362081597', 'Jemput Kumon Supriyadi, Jl. Supriyadi 78, Kalicari; antar Jl. Graha Mukti Residence 108, Tlogosari');
