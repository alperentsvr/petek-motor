# petek-motor

Petek panel dayanıklılık simülatörünün çözücü motoru. 3B baskı petek paneller
(üçgen, kare 45°, beşgen, altıgen hücre; eşit gramaj) için 2 boyutlu elastoplastik
çerçeve sonlu eleman analizi yapar ve bunu bir HTTP servisi olarak sunar.
Simülatör sayfası da aynı servisten `/` adresinde yayınlanır.

## Motor

- **Model:** her duvar 2 Timoshenko kiriş elemanı, birleşimlerde rijit uç parçaları.
- **Malzeme:** N-M etkileşimli plastik mafsal, basmada ezilme, çekmede akma/kopma.
- **Stabilite:** her adımda geometrik rijitlikle global doğrusal burkulma kontrolü.
- **Çözüm:** olaydan olaya artımlı analiz, şeritli (bant) Cholesky.
- **Gramaj eşitleme:** duvarların birleşik alanı rasterleştirilerek kütle hesabı, hücre boyu veya duvar kalınlığı otomatik.

Çekirdek (`engine/core/`) tarayıcıdaki sayfayla birebir aynıdır; sunucu sonuçları
tarayıcıdakiyle bit bit aynı çıkar (`test/parity.test.js`).

## API

| Yöntem | Yol | Açıklama |
|---|---|---|
| GET | `/healthz` | Sağlık kontrolü |
| GET | `/api/version` | Sürüm, çekirdek özeti, çalışma bilgisi |
| GET | `/api/log` | Son 100 çözümün günlüğü (serbestlik derecesi, bant genişliği, adım, olay, süre) |
| POST | `/api/lab` | Kuvvet laboratuvarı: `{P, s, sup, loads}` → `{kind, s, D, R, P, log}` |
| POST | `/api/test` | Standart test (dört şekil): `{P}` (`P.sign` 1 basma, -1 çekme) → `{kind, out, P, log}`. `Accept: application/x-ndjson` ile her şekil bitince `{"partial":"tri"}` satırı akar |

`P`: `W, t, tf, h, rho, E, nu, st, sc, rot, mode (cell|wall|off), target, a` (mm, g/cm³, MPa, g).
`s`: `tri|sq|pen|hex`. `sup`: `alt|altust|dort`. `loads`: `[{id, x, y, F (N), ang (derece)}]`.

Yanıtlarda sonsuz değerler `{"$n":"Infinity"}` olarak gelir; `engine.revive` ile `JSON.parse` sırasında geri çevrilir.

## Çalıştırma

```
npm start        # PORT ortam değişkeni, yoksa 10000
npm test         # kapalı form doğrulamaları + tarayıcı/sunucu eşitliği
```

Bağımlılık yoktur, Node 20+ yeterli.

## Doğrulama testleri

- Konsol kiriş uç sehimi: PL³/3EI + PL/κGA
- İki ucu ankastre kiriş orta sehimi: PL³/192EI + PL/4κGA
- Mafsallı kolon burkulma yükü: π²EI/L² (kayma düzeltmeli)
- Çekmedeki çubukta akma yükü: σt·A
- Dört şeklin kütlesinin hedef gramajla 0,1 g içinde eşit olması
- API çıktısının tarayıcıdaki Web Worker çıktısıyla birebir aynı olması

Bilinen durum: saf eksenel çekmede olay "Plastik mafsal" olarak kaydediliyor ve analiz
"Kopma" ile bitmiyor (testte `todo`). Çekirdek sayfayla aynı kalsın diye henüz düzeltilmedi.

## Render

Ücretsiz web servisi: runtime node, build `npm install`, start `npm start`,
health check `/healthz`. Ücretsiz servis boşta uyur; ilk istek bir dakika kadar sürebilir.
Sayfa sunucuya ulaşamazsa hesabı tarayıcıda yapar (göstergede "Motor: yerel").
