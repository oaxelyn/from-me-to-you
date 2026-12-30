# PRD: Personal Digital Scrapbook Letter

**Versi:** 2.0
**Tanggal:** 29 Desember 2026
**Status:** Draft

> Bagian bertanda **[Usulan]** belum disepakati dan bisa diubah atau dihapus.

---

## 1. Ringkasan

Website personal berbentuk scrapbook atau surat digital dengan scroll panjang. Pengunjung memilih satu dari lima profil, memasukkan PIN, membaca surat pembuka yang ditulis khusus untuknya, lalu mengisi lima section. Jawaban disimpan privat dan hanya bisa dibaca owner lewat dashboard.

Versi ini menggantikan konsep *interactive virtual room*. Tidak ada lagi eksplorasi kamar atau klik furnitur.

## 2. Tujuan

- Memberi pengalaman personal yang terasa seperti membuka surat kenangan.
- Mengumpulkan jawaban dari lima orang dalam satu sistem.
- Memudahkan owner mengubah surat dan membaca jawaban tanpa mengedit kode.

**Ukuran keberhasilan**

- Kelima profil bisa menyelesaikan alur di HP tanpa dibantu.
- Tidak ada jawaban yang hilang saat koneksi putus atau halaman di-refresh.
- Satu profil tidak bisa melihat surat atau jawaban profil lain.

## 3. Pengguna

| Peran | Bisa melakukan |
|---|---|
| Pengunjung (5 profil) | Pilih profil, masukkan PIN, baca surat, isi dan kirim jawaban |
| Owner | Login dashboard, kelola profil, PIN, surat, dan pertanyaan, baca jawaban |

## 4. Alur utama

1. Halaman **Who's Watching?** menampilkan lima profil.
2. Pengunjung memilih profil.
3. Pengunjung memasukkan PIN.
4. Jika benar, surat pembuka muncul. Jika salah, muncul pesan yang ramah dan sisa percobaan.
5. Pengunjung scroll dan mengisi lima section.
6. **[Usulan]** Pengunjung meninjau jawaban.
7. Pengunjung menekan kirim.
8. **[Usulan]** Muncul halaman penutup berisi ucapan terima kasih.
9. Owner membaca jawaban di dashboard.

## 5. Lima section **[Usulan]**

| No | Section | Contoh pertanyaan | Jenis input |
|---|---|---|---|
| 1 | First Impression | Apa kesan pertamamu tentang aku? | Teks panjang |
| 2 | Favorite Memory | Kenangan mana yang paling kamu ingat? | Teks panjang |
| 3 | Honest Corner | Apa yang belum pernah sempat kamu bilang? | Teks panjang |
| 4 | Little Things | Pilih kata yang menggambarkan pertemanan kita | Pilihan ganda + alasan |
| 5 | A Letter Back | Tulis pesan untukku | Teks panjang |

Judul dan pertanyaan bisa diubah owner, dan bisa berbeda per profil.

## 6. Kebutuhan fungsional

### 6.1 Wajib (MVP)

**Profil dan PIN**
- Lima profil dengan nama dan avatar.
- PIN 6 digit, berbeda tiap profil.
- Setelah 5 kali salah, profil dikunci 15 menit.
- Tombol keluar atau ganti profil yang mengakhiri sesi.

**Surat dan form**
- Surat dimuat dari server hanya setelah PIN benar.
- Lima section dalam satu halaman scroll.
- **[Usulan]** Autosave draft ke server, dengan status "Tersimpan" atau "Gagal menyimpan".
- **[Usulan]** Indikator progres, misalnya "3 dari 5".
- **[Usulan]** Tinjau jawaban sebelum kirim.
- Setelah dikirim, jawaban terkunci. Owner bisa membukanya lagi dari dashboard.
- **[Usulan]** Catatan singkat sebelum mengisi: "Jawabanmu akan dibaca oleh pemilik halaman ini."

**Dashboard owner**
- Login terpisah dengan username dan password.
- Daftar lima profil beserta status: belum dibuka, draft, terkirim.
- Baca jawaban per profil.
- Ubah nama, avatar, PIN, surat, dan pertanyaan.
- **[Usulan]** Preview surat seperti yang dilihat pengunjung.
- Draft hanya bisa dibaca owner setelah dikirim.

### 6.2 Tahap berikutnya **[Usulan]**

- Export jawaban ke PDF sebagai kenang-kenangan.
- Foto kenangan bergaya polaroid per profil.
- Musik latar, mati secara default, dengan tombol putar.
- Surat balasan dari owner setelah membaca jawaban.
- Surat terkunci sampai tanggal tertentu, misalnya ulang tahun.

## 7. Desain

### 7.1 Tipografi

| Pemakaian | Font | Weight |
|---|---|---|
| Judul halaman dan section | Montserrat | 600, 700 |
| Isi surat, pertanyaan, form, tombol | Poppins | 400, 500 |

Ukuran isi minimal 16px dengan line-height 1.6 sampai 1.8. Fallback: `sans-serif`.

```css
:root {
  --font-heading: 'Montserrat', sans-serif;
  --font-body: 'Poppins', sans-serif;
}
```

### 7.2 Visual **[Usulan]**

- Latar krem bertekstur kertas, teks cokelat gelap, aksen dusty pink.
- Elemen scrapbook: washi tape, stiker, polaroid, sobekan kertas.
- Dekorasi tidak boleh menutupi teks atau kolom isian.

### 7.3 Animasi dan aksesibilitas

- Fade-in ringan saat section muncul dan animasi amplop saat surat dibuka.
- Animasi dimatikan jika perangkat memakai `prefers-reduced-motion`.
- Mobile-first, mulai dari lebar 360px.
- Kontras teks cukup, form bisa dipakai dengan keyboard, setiap input punya label.

## 8. Teknologi

| Bagian | Pilihan |
|---|---|
| Frontend | Vue 3, Vite, Vue Router, Pinia |
| Backend | PHP Native (REST API, PDO) |
| Database | MySQL |

Tidak memakai Laravel maupun Prisma.

## 9. Struktur data

| Tabel | Kolom utama |
|---|---|
| `owners` | id, username, password_hash |
| `profiles` | id, name, avatar_path, pin_hash, letter_body, failed_attempts, locked_until |
| `sections` | id, profile_id, position (1-5), title, question, input_type, options_json |
| `submissions` | id, profile_id (unik), status (draft/submitted), opened_at, updated_at, submitted_at |
| `answers` | id, submission_id, section_id, answer_text, selected_json |

`answers` unik pada kombinasi `submission_id` dan `section_id`.

## 10. Endpoint API

| Method | Endpoint | Fungsi | Akses |
|---|---|---|---|
| GET | `/api/profiles` | Nama dan avatar saja | Publik |
| POST | `/api/auth/pin` | Verifikasi PIN | Publik |
| GET | `/api/me/content` | Surat, pertanyaan, draft | Sesi profil |
| PUT | `/api/me/draft` | Simpan draft | Sesi profil |
| POST | `/api/me/submit` | Kirim jawaban | Sesi profil |
| POST | `/api/logout` | Akhiri sesi | Semua sesi |
| POST | `/api/owner/login` | Login owner | Publik |
| GET | `/api/owner/submissions` | Daftar status | Owner |
| GET | `/api/owner/submissions/{id}` | Detail jawaban terkirim | Owner |
| PUT | `/api/owner/profiles/{id}` | Ubah profil, PIN, surat, pertanyaan | Owner |
| POST | `/api/owner/submissions/{id}/reopen` | Buka kunci jawaban | Owner |

## 11. Keamanan dan privasi

- PIN dan password disimpan dengan `password_hash()`, dicek dengan `password_verify()`.
- Pembatasan percobaan dilakukan di server, per profil dan per IP.
- Session cookie `HttpOnly`, `Secure`, `SameSite=Strict`; ID sesi diganti setelah login.
- ID profil diambil dari sesi, bukan dari kiriman browser.
- Semua query memakai prepared statement.
- Request yang mengubah data dilindungi token CSRF.
- Jawaban ditampilkan sebagai teks biasa (tanpa `v-html`) untuk mencegah XSS.
- Surat, PIN, dan jawaban tidak ditulis di kode Vue.
- Wajib HTTPS. File konfigurasi database berada di luar folder publik.
- Backup database berkala.
- "Privat" berarti tidak bisa dilihat publik atau profil lain. Pengelola server dan database tetap punya akses teknis.

## 12. Struktur folder

```
project/
├── frontend/
│   └── src/ (views, components, stores, router, styles)
├── backend/
│   ├── public/index.php
│   ├── src/ (controllers, middleware, models)
│   └── config/
└── database/
    └── schema.sql
```

## 13. Kriteria penerimaan

- [ ] PIN salah tidak menampilkan isi surat apa pun, termasuk di Network tab.
- [ ] Profil terkunci setelah 5 kali salah.
- [ ] Sesi profil A tidak bisa mengambil data profil B.
- [ ] Draft tetap ada setelah refresh dan login ulang.
- [ ] Klik kirim dua kali tidak membuat data ganda.
- [ ] Jawaban terkirim muncul di dashboard.
- [ ] Dashboard tidak bisa diakses tanpa login owner.
- [ ] Tampilan rapi di lebar 360px dan di desktop.
- [ ] Hanya Montserrat dan Poppins yang dipakai.

## 14. Tahapan

1. Skema database, login owner, verifikasi PIN.
2. Halaman profil, PIN, dan surat.
3. Lima section, autosave, dan kirim.
4. Dashboard owner.
5. Styling scrapbook dan animasi.
6. Pengujian keamanan, HP, dan deploy.
7. Fitur tahap berikutnya.

## 15. Yang perlu diputuskan

1. Nama kelima profil.
2. Judul dan pertanyaan final tiap section, sama atau berbeda per profil.
3. Apakah ada section yang boleh dikosongkan. Asumsi draft ini: section 3 opsional, lainnya wajib.
4. Hosting dan domain.
5. Apakah foto dan musik masuk versi pertama. Asumsi draft ini: tidak.
