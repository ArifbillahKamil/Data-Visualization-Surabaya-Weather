# Dashboard Interaktif Analisis Pola Cuaca di Kota Surabaya Periode 2021–2025

Dashboard satu halaman untuk mengeksplorasi pola suhu dan curah hujan Kota Surabaya menggunakan data historis Open-Meteo.

**Demo Vercel** — [Buka dashboard publik](https://data-visualization-surabaya-weather.vercel.app/#ringkasan). [Repositori GitHub](https://github.com/ArifbillahKamil/Data-Visualization-Surabaya-Weather)

## Isi Dashboard

| Visualisasi | Data yang ditampilkan |
| --- | --- |
| Tren suhu bulanan | Line chart suhu rata-rata harian yang direratakan per bulan |
| Curah hujan bulanan | Bar chart jumlah curah hujan harian per bulan |
| Proporsi hari hujan | Doughnut chart hari dengan curah hujan ≥ 1 mm dan hari di bawah ambang |
| Hubungan suhu dan curah hujan | Scatter plot pasangan suhu dan curah hujan harian, dengan korelasi Pearson |
| Perbandingan curah hujan antartahun | Bar chart kelima tahun. Filter bulan membandingkan bulan yang sama, dan filter tahun menyorot tahun pilihan. |

Filter tahun dan bulan memperbarui KPI, grafik dan tabel angka. Tooltip menampilkan nilai grafik. Grafik memakai animasi Chart.js dan kartu KPI memakai count-up, dengan dukungan preferensi pengurangan gerakan dari perangkat. Tata letak menyesuaikan layar ponsel dan desktop.

Bagian **Insight periode** menjelaskan pola curah hujan, frekuensi hari hujan, dan perbedaan suhu antara hari hujan dan hari di bawah ambang 1 mm. Narasi mengikuti filter. Saat satu bulan dan tahun dipilih, curah hujannya dibandingkan dengan rata-rata bulan yang sama di tahun lain dalam dataset.

Referensi tampilan: [Snow Dashboard UI Kit dari ByeWind](https://www.figma.com/community/file/1210542873091115123).

## Sumber Data

- [Open-Meteo Historical Weather API](https://open-meteo.com/en/docs/historical-weather-api), data berlisensi [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Ekspor asli `data/open-meteo-7.28S112.79E10m.csv` mencakup 1 Januari 2021 sampai 31 Desember 2025 di koordinat sekitar 7,28° LS dan 112,79° BT, elevasi 10 m, zona `Asia/Jakarta` (WIB).
- CSV berisi 1.826 baris harian dan 43.824 baris per jam. Dashboard memakai suhu rata-rata harian 2 m (`temperature_2m_mean`) dan jumlah presipitasi harian (`precipitation_sum`), yang ditampilkan sebagai curah hujan.
- CSV menyimpan koordinat, elevasi dan zona waktu. Model historis spesifik belum terverifikasi karena file tidak mencatat parameter `models` atau URL permintaan asli. Data mewakili satu titik dan periode lima tahun.

## Cara Jalankan di Lokal

Jalankan dari root repositori dengan Python 3.10 atau lebih baru.

```powershell
python -m http.server 8000 --bind 127.0.0.1 --directory public
```

Buka [http://127.0.0.1:8000](http://127.0.0.1:8000). Muatan JSON untuk dashboard sudah tersedia. Chart.js dimuat dari jsDelivr dengan salinan versi yang sama sebagai fallback lokal.

### Reproduksi preprocessing dan EDA

```powershell
python scripts/preprocess.py
python scripts/eda.py
```

- `data/processed/daily.csv` dan `hourly.csv` menyimpan data yang telah divalidasi dan dinormalisasi. `quality.json` mencatat audit kelengkapan, pemeriksaan silang dan SHA-256 sumber.
- `data/analysis/` menyimpan ringkasan per bulan, per tahun, per bulan kalender dan statistik keseluruhan. [Notebook EDA](docs/eda.ipynb) menjelaskan metode, temuan dan batas interpretasi.
- `public/data/weather.json` memuat tanggal, suhu dan curah hujan harian yang dipakai dashboard.

## Dokumen Proyek

- [Laporan PDF](docs/laporan-cuaca-surabaya.pdf) — 6 halaman.
- [Slide presentasi PDF](docs/slide-cuaca-surabaya.pdf) — 7 slide.

## Teknologi dan Deployment

HTML, CSS, JavaScript, Chart.js 4.4.9, Python untuk preprocessing dan EDA, serta hosting statis di Vercel.

Untuk deployment ulang, impor repositori GitHub di Vercel dan pilih preset **Other**. Root proyek tetap di root repositori. Konfigurasi `vercel.json` menyajikan folder `public` tanpa perintah build. [Dokumentasi build Vercel](https://vercel.com/docs/builds/configure-a-build)

## Anggota

Muhammad Arifbillah Kamil (1203230028)

M Iqbal Ilham Prabowo (1203230088)

Jehova Putra Yan Nehru (1203230107)

