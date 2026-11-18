# Territory War

Web tabanlı, gerçek zamanlı çok oyunculu (2–8 kişi), sıra tabanlı ızgara bölge ele geçirme oyunu.
Sınır komşuna saldır, kaç kare istediğini söyle, yazı-turayı bil — ya da kaybet.

## Hızlı başlangıç

```bash
npm install
npm run dev        # sunucu :3001 + istemci :5173
```

Tarayıcıda <http://localhost:5173> → oda kur → davet kodunu/linkini paylaş.
Aynı bilgisayarda iki oyuncu denemek için ikinci oyuncuyu `http://127.0.0.1:5173` üzerinden aç
(farklı origin = ayrı oturum).

| Komut | Açıklama |
| --- | --- |
| `npm run dev` | Geliştirme (sunucu hot-reload + Vite) |
| `npm test` | Kural motoru testleri (Vitest) |
| `npm run typecheck` | Tüm paketlerde TypeScript kontrolü |
| `npm run build && npm start` | Üretim: sunucu `client/dist`'i de servis eder (tek port, `PORT` env) |
| `npm run simulate -- 6` | 6 botla soket üzerinden tam oyun oynatır, her durumda değişmezleri doğrular (`LOCALS=2` ile yerel oyuncular da eklenir) |

> Simülasyon için sunucuyu animasyon beklemesi kısaltılmış başlat: `FLIP_MS=20 npm run dev -w server`

## Mimari

```
bolge-savasi/
├── shared/                 # Sunucu + istemcinin ortak kullandığı saf TypeScript
│   ├── src/constants.ts    # Oyun sabitleri (eşikler, renkler, süreler)
│   ├── src/types.ts        # RoomView, GameState, PendingAttack, LogEntry…
│   ├── src/events.ts       # Tip güvenli Socket.io olay sözleşmesi
│   ├── src/grid.ts         # Komşuluk, bağlılık, eklem noktası (Tarjan)
│   ├── src/territory.ts    # Kural motoru: kapasite, transfer planı, seçim doğrulama
│   ├── src/mapgen.ts       # Eşit + tek parça başlangıç haritası
│   └── test/               # 92 test (rastgele oyun simülasyonları dahil)
├── server/                 # Node + Express + Socket.io (otoriter sunucu)
│   ├── src/index.ts        # HTTP/WebSocket, olay işleyicileri, statik dosya
│   ├── src/RoomManager.ts  # Davet kodu üretimi, oda yaşam döngüsü/temizlik
│   ├── src/Room.ts         # Lobi + oyun döngüsü, zamanlayıcılar, istatistik
│   └── scripts/simulate.ts # Uçtan uca bot simülasyonu
└── client/                 # React 18 + Vite + Zustand
    └── src/
        ├── store.ts        # Soket ↔ durum, oturum kalıcılığı, yeniden bağlanma
        ├── screens/        # Home, Lobby, Game
        └── components/     # Board, AttackPanel, CoinFlip, Leaderboard, GameLog, TurnBanner, GameOver
```

**Neden bu yapı?**

- **Otoriter sunucu:** Yazı-tura sonucu sunucuda `crypto.randomInt` ile üretilir; istemci hiçbir sonucu belirleyemez.
  Her hamle sunucuda yeniden doğrulanır.
- **Ortak kural motoru:** İstemci, sunucunun kullandığı fonksiyonun aynısıyla (`planAttack`) canlı önizleme
  gösterir. Algoritma deterministik olduğu için ekranda "kazanırsan şu kareler, kaybedersen şu kareler" diye
  gördüğün, sunucunun uygulayacağıyla birebir aynıdır.
- **Tam durum yayını:** Her değişiklikte odanın tamamı (`RoomView`, en fazla ~600 kare) yayınlanır. Basit,
  senkron sorunu yok; yeniden bağlanan oyuncu anında güncel durumu alır.

### Olay sözleşmesi (`shared/src/events.ts`)

İstemci → sunucu: `room:create`, `room:join`, `room:rejoin`, `room:leave`, `room:kick`, `room:backToLobby`,
`lobby:ready`, `lobby:settings`, `lobby:start`, `lobby:addLocal`, `lobby:removeLocal`, `game:propose`, `game:cancel`, `game:call`, `game:pass`
(hepsi `{ ok, error? }` ack döner).
Sunucu → istemci: `room:state` (tam oda görünümü), `room:kicked`.

### Tur akışı

```
planning ──propose──▶ calling ──call──▶ flipping ──(2.8 sn)──▶ sonuç uygulanır ──▶ sıradaki oyuncu
   ▲                    │cancel
   └────────────────────┘
 süre dolarsa / pas / bağlantı koparsa (20 sn) → sıra geçer
```

## Kurallar ve uygulanışları

| Kural | Uygulama |
| --- | --- |
| Eşit başlangıç | `generateMap`: oyuncular bantlara dizilir, her bantta yılankavi (boustrophedon) yolda ardışık `N` kare alır → herkes tam `N` kare, tek parça. Tüm kara birleşik olduğu için herkesin daima bir komşusu vardır. |
| Sadece komşuya saldırı | `areAdjacent` (4-komşuluk) |
| Kapasite | `maxRequest`: en fazla kendi kare sayın (ve rakibin sahip olduğu kadar) |
| Son Şans | 10'dan az karesi olan 10 kare isteyebilir; kaybederse elindeki her şeyi kaybeder |
| Kazanma | İstenen kareler rakibin ortak sınırından koparılır |
| Kaybetme | Aynı sayıda kare saldıranın rakibe komşu sınırından başlayarak savunana geçer |
| **Bölgeler tek parça** | `planTransfer` sınırdan içeri doğru kare kare ilerler, eklem noktası (bölgeyi bölen kare) olan kareyi asla tek başına almaz. Sınırdaki tüm kareler eklem noktasıysa (ince boğaz), kare + kopacak küçük parça birlikte alınır; en büyük parça sahibinde kalır. Haritadan elle seçimde `validateSelection` hem saldıranın hem savunanın tek parça kaldığını kontrol eder. |
| Eleme | 0 karesi kalan elenir ve izleyici olur |
| Bitiş | Haritada aktif tek oyuncu kalınca biter; istatistik ekranı gösterilir |

Not: Şekil buna izin vermiyorsa (ör. çok ince bir bölge) istenen miktardan daha az kare el değiştirebilir;
arayüz bunu onaydan önce açıkça gösterir ("bölünmeden en fazla X kare alınabiliyor").

### Ek davranışlar

- **Tek cihazda çoklu oyuncu:** Lobide "Aynı cihazdan oyuncu ekle" ile yerel oyuncular eklenir; hamlelerini
  ekleyen oyuncunun bağlantısı yapar, sıra kimdeyse ekran onun gözünden gösterilir. Çevrimiçi oyuncularla
  karışık oynanabilir (ör. bir bilgisayarda 3 kişi + uzaktan 2 kişi).
- **Hamle süresi:** Kurucu 30/45/60/90 sn ya da sınırsız seçer; süre dolarsa sıra geçer.
- **Pas geç:** Oyuncu turunu pas geçebilir ama üst üste iki kez geçemez; pas geçtikten sonraki turunda saldırmak
  zorundadır (yapılabilecek hiçbir saldırı yoksa pas yine serbesttir).
- **Oyuncu atma:** Kurucu lobide ya da oyun sırasında oyuncu atabilir; oyunda atılan oyuncu ayrılmış sayılır.
- **Yeniden bağlanma:** Oturum `localStorage`'da tutulur; sayfa yenilense de oyuncu kaldığı yerden devam eder.
  Sırası gelen oyuncu 20 sn içinde dönmezse sırası atlanır. Lobide 60 sn dönmeyen oyuncu çıkarılır.
- **Oyundan ayrılma:** Oyuncunun sırası hep atlanır ama bölgesi haritada kalır ve saldırıya açıktır
  (bu sayede "tüm oyuncu kareleri birleşik" değişmezi bozulmaz).
- **Oda temizliği:** Kimsenin bağlı olmadığı oda 10 dk sonra silinir.

## Ayarlar

`shared/src/constants.ts` içinden: oyuncu başına kare seçenekleri (12–60), süre seçenekleri,
Son Şans eşiği/miktarı, renk paleti, animasyon süreleri.
Harita boyutu oyuncu sayısı ve kare sayısından otomatik hesaplanır (ör. 8 oyuncu × 50 kare ≈ 22×21).

## Yayına alma

Oyun kalıcı bir WebSocket bağlantısı ve bellekte oda durumu tutan, sürekli çalışan bir Node süreci ister.
**Vercel ve Netlify bunun için uygun değil**: ikisi de isteği yanıtlayıp kapanan (serverless) fonksiyonlar
çalıştırır; Socket.io sunucusu orada barınamaz. Uygun seçenekler:

| Platform | Ücret | Not |
| --- | --- | --- |
| **Render** (önerilen) | Ücretsiz plan var | En kolayı. 15 dk kimse girmezse uyur, ilk açılış ~1 dk sürer; uyuyunca açık odalar silinir. Sürekli açık için ücretli plan. |
| Railway | Kullandıkça öde | Uyumaz, kurulumu benzer kolaylıkta. |
| Fly.io | Kullandıkça öde | `Dockerfile` ile; bölge seçilebilir (ör. Frankfurt/İstanbul'a yakın). |

**Render ile (depodaki `render.yaml` hazır):**

1. Projeyi GitHub'a gönder.
2. render.com → New → Blueprint → depoyu seç → Apply.
3. Verilen `https://….onrender.com` adresini arkadaşlarınla paylaş.

Elle kurmak istersen: Build `npm install --include=dev && npm run build`, Start `npm start`.
Tek servis hem oyunu hem arayüzü aynı adresten yayınlar; ayrıca bir ön yüz barındırmaya gerek yok.

Railway/Fly.io için depodaki `Dockerfile` kullanılabilir (`fly launch` ya da Railway'de depoyu bağlamak yeterli).

Kendi makinende üretim modunda denemek için:

```bash
npm run build
PORT=8080 npm start
```

Oda durumu bellekte tutulur: sunucu yeniden başlarsa açık oyunlar kaybolur ve tek sunucu örneğiyle çalışmalıdır.
