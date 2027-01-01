# Kurier Kota — Simulator Kurier Dunia Terbuka (Malaysia)

Simulator kurier 3D dalam browser: pandu motosikal, van dan lori di bandar grid
1.4 km × 1.4 km, ambil parcel di hub, hantar ke rumah pelanggan. Dibina dengan
**Three.js r188** (WebGL2), tanpa backend, tanpa API berbayar — semua fail statik.

## Main

Buka `index.html` melalui server statik (modul ES perlukan http, bukan `file://`):

```bash
npx serve .        # atau: python -m http.server 8080
```

## Kawalan

| Kunci | Fungsi |
|---|---|
| W A S D / anak panah | pandu / jalan |
| E | ambil parcel, naik kenderaan, sahkan hantaran |
| Q | turun kenderaan |
| V | tukar pandangan (orang pertama / ketiga) |
| H | hon |
| 1 / 2 / 3 | motosikal / van / lori |
| R | tarik kenderaan ke jalan |

Di telefon: butang sentuh muncul automatik.

## Apa yang ada

- **Bandar grid 9×9 simpang** — jalan tar, lorong, lampu jalan, lampu isyarat
  (25 simpang bersinyal), pondok, pokok, lampu suluh.
- **Zon** — kediaman (160 rumah), pusat komersial, industri, gudang, 2 stesen minyak.
- **3 kenderaan boleh pandu** — motosikal (105 km/j), van (83), lori (62);
  pecutan, brek, stereng, kerosakan, minyak.
- **Trafik AI 46 kenderaan** — kereta, van, trak, bas, motosikal; ikut lorong kiri,
  berhenti di lampu merah, pandu ikut jalan bersambung.
- **30 pejalan kaki** — berjalan di kaki lima, tunggu, pusing.
- **Misi penghantaran** — ambil parcel → pandu ke anak panah hijau → turun →
  jalan ke pintu → tekan E → bayaran + XP. Gagal jika masa tamat.
- **Kitaran siang/malam 4 minit**, hujan berkala, jalan basah, lampu depan menyala.
- **HUD** — wang, level, XP, speedometer, minyak, kerosakan, peta mini, anak panah.
- **PWA** — boleh dipasang di telefon (Add to Home Screen), cache offline.

## Struktur

```
index.html          HUD + menu
style.css
src/main.js         gelung utama, misi, HUD, kamera
src/world.js        bandar, jalan, bangunan, lampu isyarat, cuaca
src/vehicles.js     fizik + model motosikal/van/lori, pemain berjalan
src/traffic.js      trafik AI + pejalan kaki
src/weather.js      hujan
src/audio.js        bunyi enjin/hon/hujan (Web Audio)
vendor/             three.module.js + three.core.js (r188)
tools/              ujian headless (Chrome + puppeteer-core)
```

## Ujian

```bash
node tools/test_game.mjs     # aliran misi + tiada ralat konsol
node tools/test_physics.mjs  # kelajuan puncak, brek, stereng
node tools/test_soak.mjs     # 60 saat simulasi, semak NaN/tersekat
```

## Had & nota

- Model kenderaan dan bangunan ialah geometri ringkas (bukan model GLB bertekstur).
- Trafik AI menggunakan laluan grid; ia tidak memandu masuk ke lot parkir.
- Simpanan: `localStorage` (wang, level, XP, minyak, posisi).
- Nama jenama rekaan; tiada aset pihak ketiga berhak cipta.
