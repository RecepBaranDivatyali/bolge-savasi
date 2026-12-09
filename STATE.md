# Proje Durumu (STATE) — Territory War (Bölge Savaşı)

## Özet
- Oyun: **Territory War (Bölge Savaşı)** (`com.bolgesavasi.game` · slug: `territory-war`)
- Teknoloji: Node/TypeScript (`client/`, `server/`, `shared/`) + Render Web + Capacitor Mobil · Kod kökü: `Risk Oyun\bolge-savasi`
- Güncel Sürüm: **v1.0.1 (kod 2)**
- Web: 🟢 `https://territory-war-idc5.onrender.com`
- Mağazalar: Google Play (—) · Apple App Store (—) · Huawei AppGallery (—) · Portföy APK: `territory-war.apk` (3.4 MB)
- Otomasyon: `npm run release:android`, `release:android:bump`, `.github/workflows/build-apps.yml` ve `deploy-ios.yml` mevcut

## Aktif Görev
AKTIF_GOREV: yok
SOHBET_ROLU: yok

## Sohbetler Arası Devir (Kaldığımız Yerler)
- **Geliştirici:** Tek paket içinde tam çift dil (EN varsayılan + TR, cihaz dili algılama + `?lang=` + dil seçici), 2 yeni harita senaryosu (`islands` / Takımadalar, `fortress` / Kale Surları), Sabotaj/Kalkan kırılma sesleri + titreşim cilası ve kırık workspace symlink onarımı tamamlandı. `typecheck`, `test` (136/136) ve `build` yeşil — **Yayınlayıcı** yeni sürüm derleyip yayınlayabilir.
- **Pazarlama:** EN (varsayılan) + TR mağaza vitrin metinleri (`store-metadata.json`), strateji/masa oyunu ASO anahtar kelimeleri ve ekran görüntüsü brief'i hazırlanacak.
- **Yayınlayıcı:** v1.0.1 Web ve HQ APK güncel; yeni çift dilli + 5 haritalı sürümü (v1.0.2+) derleyip Web, HQ APK ve ilk mağaza kayıtlarına gönderebilir.

## Bilinen Sorunlar
- Bilinen açık P0 sorun yok. (`android/` ve `ios/` yerel klasörleri gerekirse `mobile:sync` / `release:android` öncesi kontrol edilmeli.)

## Son Değişiklikler
- 2026-12-09: Tam çift dil desteği (EN varsayılan + TR, dil seçici & sunucu hata çevirisi), 2 yeni harita (`islands`, `fortress`), Sabotaj/Kalkan ses+titreşim efektleri eklendi; kırık workspace symlink'leri onarılıp `typecheck` + 136 test + `build` doğrulandı.
- 2026-12-05: Üç sohbet kural kitapçığı (`AGENTS.md`), `STATE.md` ve `BACKLOG.md` standardı kuruldu.
- 2026-11-28: Mobil uygulamalar için varsayılan bulut sunucu adresi tanımlandı ve sürüm v1.0.1 (kod 2) yapıldı.
- 2026-11-25: Tek komutla imzalı Android derleme otomasyonu ve Mac'siz iOS App Store CI akışı eklendi.
