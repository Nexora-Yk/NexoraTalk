# NexoraTalk 💬

**Semua akun Muse kamu, dalam satu aplikasi Android.**

NexoraTalk adalah aplikasi chat Android untuk mengelola banyak akun Muse sekaligus — tanpa bolak-balik keluar-masuk akun. Chat langsung, grup divisi, voice note, sampai telepon suara, semuanya dari satu tempat. Gratis dan terbuka untuk siapa saja.

![Kontak NexoraTalk](screenshots/kontak.png)

## Tangkapan layar

| Chat | Kontak | Dashboard |
|---|---|---|
| ![Chat](screenshots/chat.png) | ![Kontak](screenshots/kontak.png) | ![Dashboard](screenshots/dashboard.png) |

| Pengaturan | Telepon suara | Menu lampiran |
|---|---|---|
| ![Pengaturan](screenshots/pengaturan.png) | ![Telepon](screenshots/telepon.png) | ![Lampiran](screenshots/lampiran.png) |

## Fitur utama

- **Multi-akun Muse** — banyak akun dalam satu aplikasi, tiap akun punya sesi web terpisah yang terisolasi.
- **Chat langsung + grup** — grup bawaan NexoraTalk, Divisi 1, dan Divisi 2, lengkap dengan chip ringkasan (Ringkas / Absen / Jadwal / Status upload).
- **Kelola pesan** — tarik pesan, hapus, salin, balas, sematkan, beri reaksi, dan mode Pilih untuk menghapus/menarik banyak pesan sekaligus.
- **Menu aksi nempel gelembung** — tekan lama pesan, menu kecil melayang tepat di dekat gelembungnya, seperti aplikasi chat modern.
- **Lampiran melayang** — tombol + membuka kartu Kamera, Foto, Video, File. Foto/video tampil sebagai pratinjau kecil rapi, ketuk untuk layar penuh.
- **Voice note** — rekam dan kirim pesan suara langsung dari composer, lengkap dengan pemutar dan progres.
- **Telepon suara** — ngobrol suara dengan akun Muse: suara kamu diubah jadi teks, balasannya dibacakan. Polanya giliran bicara.
- **Siaran** — satu pesan dikirim ke semua akun pilihan sekaligus, dengan status terkirim/gagal per akun.
- **Kontak berkartu status** — kartu Profil saya, Status kerja saya, dan daftar akun dengan chip divisi, titik status, dan aktivitas terakhir.
- **Tema + ikon per tema** — Pixel Pastel, Gradasi Gelap (ungu–teal–magenta), Kertas Ceria, Simpel; ikon aplikasi mengikuti tema.
- **Keamanan** — kunci PIN + sidik jari, cadangan & pulihkan terenkripsi (`.maam`).
- **Jaringan** — panel VPN & cek IP, proxy per akun, chip zona waktu mengikuti IP.
- **12 bahasa** — termasuk Arab (RTL).
- **Jadwal Dashboard** — pesan terjadwal berjalan selama aplikasi hidup.
- **Token Mingguan** — di profil tiap akun: sisa %, tanggal reset, dan token tambahan yang tidak hangus.

## Cara instal

1. Unduh `nexoratalk-v1.0.apk` dari halaman **Releases** repo ini: https://github.com/Nexora-Yk/NexoraTalk/releases
2. Buka berkasnya di HP Android, izinkan instal dari sumber ini bila diminta.
3. Instal seperti biasa. Menginstal versi baru menimpa versi lama — **akun dan sesi tetap aman**, tidak perlu login ulang.
4. Buka NexoraTalk, ketuk **+ Tambah akun Muse**, lalu login akun Muse kamu.

Syarat: Android 7.0 (API 24) atau lebih baru, arsitektur arm64.

## Catatan jujur (batas aplikasi)

Supaya tidak ada yang kaget, ini batas yang memang ada:

- **Tarik pesan bersifat lokal** — pesan ditarik dari tampilan NexoraTalk; Muse mungkin sudah menerimanya. Tidak ada "unsend" di sisi server.
- **Telepon suara bergantung HP** — kelancaran dan kualitas suara mengikuti layanan speech-to-text dan text-to-speech di HP kamu. Polanya giliran bicara per kalimat, bukan streaming real-time penuh.
- **Login Google di WebView terbatas** — sebagian halaman login Google menolak WebView; bila login tersendat, gunakan jalur login yang disediakan aplikasi.
- **Media grup** — foto/video/voice note tampil dan bisa diputar di NexoraTalk; anggota Muse di grup menerima catatan teks tertaut, bukan berkas medianya langsung.

## Kredit & lisensi

Dikembangkan oleh **SoftGuNz & HannaZu**.

NexoraTalk dibangun di atas engine **Nexora**, yang merupakan fork dari [multi-agent-account-manager](https://github.com/) berlisensi Apache-2.0. Terima kasih untuk proyek asalnya.

Lisensi: **Apache License 2.0** — lihat berkas [LICENSE](LICENSE) dan [NOTICE](NOTICE).

---

*NexoraTalk adalah aplikasi pihak ketiga dan tidak berafiliasi dengan Anthropic/Muse. Gunakan dengan bijak dan patuhi ketentuan layanan yang berlaku.*
