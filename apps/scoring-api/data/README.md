# Data OpenStreetMap Bandung

`bandung-osm.json.gz` berisi fitur OpenStreetMap untuk Bandung dan sekitarnya
dari Overpass, dengan koordinat pusat untuk objek area. Berkas mencantumkan
batas pengambilan data dan waktu data sumber di `osm_updated_at`.

Data dari [kontributor OpenStreetMap](https://www.openstreetmap.org/copyright),
berlisensi ODbL. Untuk memperbarui data, jalankan
`python download_bandung_data.py` dari `apps/scoring-api`, lalu mulai ulang API.

## Estimasi penduduk Kota Bandung

`bandung-population.json.gz` menggabungkan [jumlah penduduk per kecamatan dari
Disdukcapil](https://opendata.bandung.go.id/dataset/jumlah-penduduk-kota-bandung-berdasarkan-kecamatan)
dengan [poligon kelurahan Bandung Geodata](https://geodata.bandung.go.id/), layer
`geonode:administrasi_ar_5k`. Jalankan `python download_bandung_population.py`
dari `apps/scoring-api` untuk memperbarui data, lalu mulai ulang API.

Estimasi mengalikan jumlah penduduk setiap kecamatan dengan proporsi luas
kecamatan dalam radius analisis. Metode mengasumsikan sebaran penduduk merata.
Untuk radius yang tidak hampir sepenuhnya tercakup, API memakai estimasi hunian
OpenStreetMap jika tersedia.

## Garis jalan Bandung

`bandung-roads.json.gz` menyimpan LineString jalan utama, sekunder, dan kolektor
dari OpenStreetMap. Jalankan `python download_bandung_roads.py` dari
`apps/scoring-api` untuk memperbarui, lalu mulai ulang API. Tanggal data tersimpan
di dalam berkas dan ditampilkan pada panel analisis.

Jarak merupakan jarak lurus terpendek dari titik analisis ke garis jalan dalam
proyeksi meter lokal, dengan radius pencarian 500 meter. Data lama yang hanya
memiliki titik tetap didukung dan diberi label perkiraan jarak.
