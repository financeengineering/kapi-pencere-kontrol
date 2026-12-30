# Kapı pencere kontrol

Sahada telefondan kapı, büyük kapı ve pencere montajını plan üzerinde işaretlemek için web sitesi.

- **Saha:** binayı ve katı seçer, planda kapıya dokunur, *Takılı / Takılı değil / Bilgi yok* seçip kaydeder. *Takılı* için montajı yapanın adı, montaj tarihi ve çalıştığı firma zorunludur; not eklenebilir. Takılı işaretlenen kapıyı artık yalnızca yönetici değiştirebilir. Takılı kapıya yorum yazılabilir; yorumu olan kapıda **!** çıkar, yönetici hepsini *Yorumlar* sekmesinde görür ve *Tamamlandı* ile kapatır. Bağlantı yoksa işaret telefonda bekler, bağlantı gelince gönderilir. Bir plan, telefonda bir kez açıldıysa bağlantısız da açılır.
- **Görüntüleme:** planları, listeyi ve Excel'i görür, hiçbir şeyi değiştiremez.
- **Yönetici:** PDF yükler, kullanıcılara yetki verir, planda elle kapı ekler, Excel indirir.
- Kontrol PDF'lerindeki etiketler (numara, ölçü, S/E, ✓/✕) kendiliğinden okunur. Etiketsiz çizimde kapılar elle eklenir.

Site ilk açılışta Rusça gelir, sağ üstteki **TR / RU** düğmesi dili değiştirir. Metinler `dil.js` içindedir.

Bu depoda yalnızca kod var. PDF'ler ve işaretler buraya konmaz; Supabase'de, girişin arkasında durur. `config.js` boşken site **deneme modunda** açılır ve her şey yalnızca o tarayıcıda kalır.

## Kurulum

### 1. Supabase (ortak kayıt)
1. [supabase.com](https://supabase.com) üzerinde bir proje aç.
2. **SQL Editor**'de `supabase/kurulum.sql` dosyasının tamamını çalıştır.
3. **Authentication → Sign In / Providers → Email** içinde **Confirm email** seçeneğini kapat. Yeni kayıtlar yine de yönetici onayı olmadan hiçbir şey göremez.
4. Projenin API ayarlarından **Project URL** ve **publishable** (eski adıyla *anon*) anahtarı `config.js` içine yaz. *secret / service_role* anahtarını asla yazma.
5. **Authentication → Sign In / Providers** içinde **Allow anonymous sign-ins** seçeneğini aç. Sahadakiler böylece e-postasız, yalnızca ad ve firma yazarak kaydolur.

### 2. GitHub Pages (site)
1. GitHub'ın ücretsiz planında Pages yalnızca herkese açık depoda çalışır. **Settings → General → Change visibility** ile depoyu herkese açık yap veya ücretli plana geç.
2. **Settings → Pages → Deploy from a branch → main / (root)**.
3. Site `https://<kullanıcı>.github.io/kapi-pencere-kontrol/` adresinde açılır.

### 3. İlk giriş
**E-postayla ilk kayıt olan kişi yönetici olur.** Adresi kimseye vermeden önce siteye girip *E-posta hesabım var → E-posta ile kayıt ol* ile kendin kayıt ol. Sonrakiler kayıt olunca menü → **Kullanıcılar** ekranından *Görüntüleme*, *Saha* veya *Yönetici* yetkisi ver.

E-postasız kayıt o telefondaki tarayıcıya bağlıdır. Telefon değişirse, tarayıcı verisi silinirse veya kişi çıkış yaparsa yeniden kaydolur ve yeniden yetki alır.

## Dosyalar
`app.js` ekranlar · `depo.js` veri ve çevrimdışı kuyruk · `pdf.js` PDF çizme ve etiket okuma · `sw.js` çevrimdışı açılış · `supabase/kurulum.sql` tablolar ve yetkiler · `vendor/` dış kütüphaneler (pdf.js, supabase-js, write-excel-file)

Yerelde denemek için: `python3 -m http.server` ve `http://localhost:8000`.
