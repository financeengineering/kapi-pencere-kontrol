import { depo, kvAl, kvYaz, kvSil, kvAnahtarlar, agHatasi } from './depo.js';
import { t, dil, dilDegis, sayfaBasligi } from './dil.js';
import { pdfAc, sayfaCiz, pdfOku } from './pdf.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const DURUM = { takili: ['✓', t('Takılı')], degil: ['✕', t('Takılı değil')], yok: ['?', t('Bilgi yok')] };
const TIP = { kapi: t('Kapı'), buyuk: t('Büyük kapı'), pencere: t('Pencere') };
const TEDARIK = { S: t('Severstal'), E: 'Esta' };
const sirala = (a, b) => a.localeCompare(b, 'tr', { numeric: true });
const tarih = z => z ? new Date(z).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
const gun = d => d ? d.split('-').reverse().join('.') : '';      // 2026-12-29 -> 29.12.2026
const bugun = () => { const n = new Date(); return [n.getFullYear(), String(n.getMonth() + 1).padStart(2, '0'), String(n.getDate()).padStart(2, '0')].join('-'); };
// Önerilecek firmalar: bilinen ikisi ve daha önce girilenler; büyük/küçük harf farkı ayrı firma sayılmaz.
const anahtar = f => f.trim().toLocaleUpperCase('tr');
function firmalar() { const m = new Map([['ESTA', 'Esta'], ['EMBAY', 'Embay']]); for (const k of kapilar.values()) { const f = hal(k).firma; if (f && !m.has(anahtar(f))) m.set(anahtar(f), f.trim()); } return m; }
// Planda ve listede yalnızca Esta'nın montajı yazılır; diğer firmalar kapının kendi penceresinde görünür.
const estaMontaj = k => k.durum === 'takili' && anahtar(k.firma ?? '') === 'ESTA' ? '✓ ' + t('Montaj Esta') : '';
const firmaAd = f => f ? firmalar().get(anahtar(f)) ?? f : '';
const tercih = { al: k => { try { return localStorage.getItem(k) } catch { return null } }, yaz: (k, v) => { try { localStorage.setItem(k, v) } catch {} } };

let ben = null, pdfler = [], kapilar = new Map(), kuyruk = [], sonHata = '', cekildi = '', bekleyen = 0, hazir = false, inen = null;   // hazir: liste en az bir kez tam geldi

/* ---------- dil ve tarih ---------- */
document.documentElement.lang = dil; document.title = $('baslik').textContent = t('Kapı pencere kontrol');
$('geri').ariaLabel = t('Binalar'); $('menuDugme').ariaLabel = t('Menü'); $('deneme').textContent = t($('deneme').textContent);
$('dil').textContent = dil === 'ru' ? 'TR' : 'RU'; $('dil').ariaLabel = dil === 'ru' ? 'Türkçe' : 'Русский'; $('dil').onclick = dilDegis;
const tarihYaz = () => { $('tarih').textContent = gun(bugun()); };
tarihYaz(); setInterval(tarihYaz, 30000);

/* ---------- veri ---------- */
// Henüz gönderilmemiş işaretler sunucudaki kaydın üstünde gösterilir.
function hal(k) {
  const bu = kuyruk.filter(q => q.kapi_id === k.id), b = bu.filter(q => q.tur !== 'yorum').at(-1), y = bu.filter(q => q.tur === 'yorum').length;
  if (y) k = { ...k, yorum: (k.yorum ?? 0) + y, bekler: true };
  return b ? { ...k, durum: b.durum, firma: b.firma, montajci: b.montajci, montaj_tarihi: b.montaj_tarihi, notu: b.notu, isaretleyen: ben.ad, isaret_zamani: b.zaman, bekler: true } : k;
}
const binaKapilari = bina => [...kapilar.values()].filter(k => k.bina === bina).map(hal).sort((a, b) => sirala(a.ad, b.ad));
const binalar = () => [...new Set([...pdfler.map(p => p.bina), ...[...kapilar.values()].map(k => k.bina)])].sort(sirala);
const yonetici = () => ben?.rol === 'yonetici', izleyici = () => ben?.rol === 'izleyici';

async function kuyrukOku() {
  const c = [];
  for (const k of await kvAnahtarlar()) if (k.startsWith('kuyruk:')) c.push(await kvAl(k));
  kuyruk = c.filter(q => q && q.uid === ben.id).sort((a, b) => a.zaman < b.zaman ? -1 : 1);
}

const AG_YOK = t('Bağlantı yok');
let cekTimer, suren = null, tekrar = false;
function esitle() {
  if (suren) { tekrar = true; return suren; }
  return suren = (async () => {
    do { tekrar = false; await esitleBir(); } while (tekrar);
  })().finally(() => suren = null);
}
async function esitleBir() {
  sonHata = '';
  try {
    if (depo.ortak) {                                // yönetici yetkiyi değiştirdiyse ekran hemen uysun
      const y = await depo.oturum();
      if (y && y.rol !== ben.rol) { setTimeout(basla); return; }
    }
    await kuyrukOku();
    for (const q of [...kuyruk]) {
      try { await (q.tur === 'yorum' ? depo.yorumGonder(q) : depo.isaretGonder(q)); }
      catch (e) {
        if (agHatasi(e)) throw e;
        if (e.code === 'KPK01') {                    // bu arada takılı olmuş: işaret geçersiz, kuyruktan çıkar
          await kvSil('kuyruk:' + q.id); kuyruk = kuyruk.filter(x => x.id !== q.id);
          bildir(t('{0} zaten takılı, son işaretin kaydedilmedi. Değişiklik için yöneticiye söyle.', kapilar.get(q.kapi_id)?.ad ?? t('Kapı')), 8000); continue;
        }
        sonHata = t('Bazı işaretler gönderilemedi: {0}', t(e.message)); continue;
      }
      // Sunucudaki kayıt hemen güncellensin ki kuyruktan çıkınca eski durum görünmesin.
      const k = kapilar.get(q.kapi_id);
      if (q.tur === 'yorum') { if (k) k.yorum = (k.yorum ?? 0) + 1; }
      else if (k && (!k.isaret_zamani || k.isaret_zamani <= q.zaman)) Object.assign(k, { durum: q.durum, firma: q.firma, montajci: q.montajci, montaj_tarihi: q.montaj_tarihi, notu: q.notu, isaretleyen: ben.ad, isaret_zamani: q.zaman });
      await kvSil('kuyruk:' + q.id);
      kuyruk = kuyruk.filter(x => x.id !== q.id);
    }
    const y = await depo.cek({ pdfler, kapilar: [...kapilar.values()], cekildi }, a => {
      if (cekildi) return;                           // telefonda tam liste varken yarım liste gösterme
      pdfler = a.pdfler; kapilar = new Map(a.kapilar.map(k => [k.id, k])); inen = a; durumYaz(); tazele();
    });
    pdfler = y.pdfler; kapilar = new Map(y.kapilar.map(k => [k.id, k])); cekildi = y.cekildi ?? ''; inen = null; hazir = true;
    if (yonetici() && depo.ortak) bekleyen = await depo.bekleyen();
    await kvYaz('onbellek', { pdfler, kapilar: [...kapilar.values()], cekildi });
  } catch (e) {
    sonHata = agHatasi(e) ? AG_YOK : t(e.message);
  }
  durumYaz(); tazele();
  if (!hazir && ben) { clearTimeout(cekTimer); cekTimer = setTimeout(esitle, 4000); }      // ilk liste gelene kadar sık dene
}
// Dönen halka, başlık, ilerleme çubuğu ve ayrıntı. oran bilinmiyorsa çubuk boş kalmaz, akar.
function yukCiz(kap, baslik, oran, ayrinti) {
  if (!kap.querySelector('.yuk')) kap.innerHTML = '<div class="yuk" role="status"><i class="halka"></i><b></b><div class="yol"><i></i></div><span></span></div>';
  const y = kap.querySelector('.yuk'), c = y.querySelector('.yol');
  y.querySelector('b').textContent = baslik; y.querySelector('span').textContent = ayrinti;
  c.classList.toggle('akar', oran == null); c.firstChild.style.width = oran == null ? '' : Math.min(100, oran * 100) + '%';
}
// Bu telefonda liste ilk kez iniyor. Yarım liste gösterilmez, toplamlar yanlış okunur.
function yuklemeEkrani() {
  $('baslik').textContent = t('Kapı pencere kontrol'); $('geri').hidden = true;
  yukCiz($('ana'), t('Kapılar yükleniyor…'), inen?.toplam ? inen.kapilar.length / inen.toplam : null,
    sonHata ? t('{0}, yeniden deneniyor.', sonHata === AG_YOK ? t('Bağlantı kesildi') : sonHata) : inen?.toplam ? `${inen.kapilar.length} / ${inen.toplam}` : t('İlk açılışta biraz sürebilir.'));
}

function durumYaz() {
  const d = $('durum'); d.hidden = !ben || !depo.ortak;
  d.className = kuyruk.length || sonHata ? t('bekliyor') : '';
  d.textContent = kuyruk.length ? t('{0} işaret bekliyor', kuyruk.length) : !hazir ? t('Yükleniyor') : sonHata === AG_YOK ? t('Çevrimdışı') : sonHata ? t('Hata') : t('Kayıtlı');
  d.title = sonHata;
}
let bilTimer;
function bildir(m, sure = 3500) { const b = $('bildirim'); b.textContent = m; b.className = 'var'; clearTimeout(bilTimer); bilTimer = setTimeout(() => b.className = '', sure); }

/* ---------- pencere ---------- */
function ac(html) { const p = $('pencere'); p.innerHTML = html; if (!p.open) p.showModal(); return p; }
const kapat = () => $('pencere').close();
$('pencere').addEventListener('click', e => { if (e.target.id === 'pencere' || e.target.closest('[data-kapat]')) kapat(); });
// Geri alınamayan işler için onay
function onayla(soru, dugme) {
  return new Promise(ok => {
    const p = ac(`<div class="govde"><h2>${esc(soru)}</h2><div class="alt"><button class="dugme" data-kapat>${t('Vazgeç')}</button><button class="dugme tehlike" id="evet">${esc(dugme)}</button></div></div>`);
    let c = false;
    $('evet').onclick = () => { c = true; kapat(); };
    p.addEventListener('close', () => ok(c), { once: true });
  });
}

/* ---------- giriş ---------- */
// 'kaydol': yalnızca ad ve firma. 'giris' ve 'kayit': e-posta ve şifreyle.
function girisEkrani(tur = 'kaydol') {
  const baslik = { kaydol: t('Kayıt'), giris: t('E-posta ile giriş'), kayit: t('E-posta ile kayıt') }[tur], dugme = { kaydol: t('Kaydol'), giris: t('Giriş yap'), kayit: t('Kayıt ol') }[tur];
  const ad = `<label for="gAd">${t('Ad soyad')}</label><input id="gAd" required maxlength="80" autocomplete="name">`;
  $('baslik').textContent = t('Kapı pencere kontrol');
  $('ana').innerHTML = `<div class="ic" style="max-width:420px"><h2>${baslik}</h2>
  <form id="giris">${tur === 'kaydol' ? `<p class="kucuk">${t('Adını ve firmanı yaz. Yönetici sana yetki verince binalar açılır.')}</p>${ad}
  <label id="gfl">${t('Çalıştığın firma')}</label><fieldset class="uclu" aria-labelledby="gfl">${[['Esta', 'Esta'], ['Embay', 'Embay'], ['', t('Başka')]].map(([v, a]) => `<label><input type="radio" name="gFirmaSec" value="${v}" required><span>${a}</span></label>`).join('')}</fieldset>
  <input id="gFirma" maxlength="80" placeholder="${t('Firma adı')}" aria-label="${t('Firma adı')}" autocomplete="organization" hidden>`
    : `${tur === 'kayit' ? ad : ''}<label for="gPosta">${t('E-posta')}</label><input id="gPosta" type="email" required autocomplete="username">
  <label for="gSifre">${t('Şifre')}</label><input id="gSifre" type="password" required minlength="8" autocomplete="${tur === 'kayit' ? 'new-password' : 'current-password'}">`}
  <p class="hata" id="gHata" role="alert"></p>
  <button class="dugme ana" style="width:100%">${dugme}</button></form>
  <p><button class="dugme" id="gDegis" style="width:100%">${tur === 'kaydol' ? t('E-posta hesabım var') : t('E-postasız kaydol')}</button></p>
  ${tur === 'giris' ? `<p><button class="dugme" id="gKayit" style="width:100%">${t('E-posta ile kayıt ol')}</button></p>` : ''}</div>`;
  $('gDegis').onclick = () => girisEkrani(tur === 'kaydol' ? 'giris' : 'kaydol');
  if ($('gKayit')) $('gKayit').onclick = () => girisEkrani('kayit');
  const f = $('giris');
  if (tur === 'kaydol') for (const r of f.gFirmaSec) r.onchange = () => { const b = f.gFirmaSec.value === ''; $('gFirma').hidden = !b; $('gFirma').required = b; if (b) $('gFirma').focus(); };
  f.onsubmit = async e => {
    e.preventDefault();
    const d = e.submitter ?? f.querySelector('.ana'); d.disabled = true; $('gHata').textContent = ''; d.textContent = t('Gönderiliyor…');
    try {
      if (tur === 'kaydol') {
        const ad = $('gAd').value.trim(), firma = f.gFirmaSec.value || $('gFirma').value.trim();
        if (!ad || !firma) throw new Error(t('Ad soyad ve firma gerekli.'));
        await depo.kaydol(ad, firma);
      } else if (tur === 'kayit') {
        if (!await depo.kayit($('gAd').value.trim(), $('gPosta').value.trim(), $('gSifre').value))
          { girisEkrani('giris'); bildir(t('E-postana gelen onay bağlantısına bas, sonra giriş yap.')); return; }
      } else await depo.giris($('gPosta').value.trim(), $('gSifre').value);
      await basla();
    } catch (h) {
      $('gHata').textContent = /invalid login/i.test(h.message) ? t('E-posta veya şifre yanlış.') : /already registered/i.test(h.message) ? t('Bu e-posta zaten kayıtlı.')
        : h.code === 'anonymous_provider_disabled' ? t('E-postasız kayıt henüz açılmadı. Yöneticiye haber ver.') : h.status === 429 ? t('Çok fazla deneme oldu. Biraz sonra tekrar dene.')
        : agHatasi(h) ? t('Bağlantı kurulamadı. Tekrar dene.') : t(h.message);
      d.disabled = false; d.textContent = dugme;
    }
  };
}

$('menuDugme').onclick = () => {
  ac(`<div class="govde"><h2>${esc(ben.ad)}</h2><p class="kucuk">${ben.rol === 'yonetici' ? t('Yönetici') : ben.rol === 'saha' ? t('Saha') : izleyici() ? t('Görüntüleme') : t('Onay bekliyor')}${ben.firma ? ' · ' + esc(firmaAd(ben.firma)) : ''}</p>
  <div class="alt" style="flex-direction:column">${yonetici() && depo.ortak ? `<button class="dugme" id="mKisi">${t('Kullanıcılar')}</button>` : ''}
  <button class="dugme" id="mExcel">${t('Excel indir')}</button>${depo.ortak ? `<button class="dugme" id="mCik">${t('Çıkış yap')}</button>` : ''}<button class="dugme" data-kapat>${t('Kapat')}</button></div></div>`);
  $('mExcel').onclick = () => { kapat(); excel(); };
  if ($('mKisi')) $('mKisi').onclick = () => { kapat(); location.hash = '#/kullanicilar'; };
  if ($('mCik')) $('mCik').onclick = async () => {
    if (!ben.eposta) {                               // e-postasız hesap çıkınca geri açılamaz
      if (!await onayla(t('Çıkarsan bu kayıt kapanır. Yeniden kaydolman ve yöneticinin yeniden yetki vermesi gerekir.') + (kuyruk.length ? ' ' + t('Gönderilmemiş {0} işaret de kaybolur.', kuyruk.length) : ''), t('Yine de çık'))) return;
      for (const q of kuyruk) await kvSil('kuyruk:' + q.id);
    } else if (kuyruk.length && !await onayla(t('{0} işaret henüz gönderilmedi. Aynı hesapla bu telefondan tekrar girince gönderilir.', kuyruk.length), t('Yine de çık'))) return;
    await depo.cikis(); location.hash = '#/'; location.reload();
  };
};
$('durum').onclick = () => { bildir(sonHata || (kuyruk.length ? t('Gönderiliyor…') : t('Her şey kaydedildi.'))); esitle(); };

/* ---------- binalar ---------- */
const say = (l, d) => l.filter(k => k.durum === d).length;
function cubuk(l) {
  const tk = say(l, 'takili'), d = say(l, 'degil'), n = l.length || 1;
  return `<div class="cubuk" role="img" aria-label="${t('{0} takılı, {1} takılı değil, {2} bilgi yok', tk, d, l.length - tk - d)}"><i class="t" style="width:${tk / n * 100}%"></i><i class="d" style="width:${d / n * 100}%"></i></div>`;
}
function binalarEkrani() {
  $('baslik').textContent = t('Kapı pencere kontrol');
  const l = binalar(), hepsi = [...kapilar.values()].map(hal);
  $('ana').innerHTML = `<div class="ic">${anaSekme()}<h2>${hepsi.length ? t('{0} / {1} takılı', say(hepsi, 'takili'), hepsi.length) : t('Binalar')}</h2>
  ${yonetici() && bekleyen ? `<p><a class="dugme bekleyen" href="#/kullanicilar">${t('{0} kişi yetki bekliyor', bekleyen)}</a></p>` : ''}
  ${yonetici() ? `<p><button class="dugme ana" id="yukle">${t('PDF yükle')}</button></p>` : ''}
  <div class="binalar">${l.map(b => {
    const k = binaKapilari(b);
    const tipler = Object.keys(TIP).map(a => [a, k.filter(x => x.tip === a)]).filter(x => x[1].length);
    return `<a class="bina" href="#/b/${encodeURIComponent(b)}"><b>${esc(b)}</b>${cubuk(k)}<span class="adet">${say(k, 'takili')}/${k.length}</span>
    <span class="kucuk">${tipler.map(([a, x]) => `${TIP[a]} ${say(x, 'takili')}/${x.length}`).join(' · ') || t('Kapı eklenmemiş')}${say(k, 'yok') ? ' · ' + t('{0} bilgi yok', say(k, 'yok')) : ''}</span></a>`;
  }).join('') || `<p class="bos">${yonetici() ? t('Başlamak için kontrol PDF\'lerini yükle.') : t('Henüz PDF yüklenmemiş.')}</p>`}</div></div>`;
  if ($('yukle')) $('yukle').onclick = yuklePenceresi;
}

/* ---------- PDF yükleme ---------- */
function yuklePenceresi() {
  ac(`<form id="yf"><h2>${t('PDF yükle')}</h2><p class="kucuk">${t('Kontrol PDF\'lerindeki kapı etiketleri kendiliğinden bulunur. Etiketsiz çizimde kapıları planın üstüne dokunarak eklersin.')}</p>
  <label for="yDosya">${t('PDF dosyaları')}</label><input id="yDosya" type="file" accept="application/pdf,.pdf" multiple>
  <label class="kutu"><input type="checkbox" id="yIsaret" checked> ${t('PDF\'teki ✓ ve ✕ işaretlerini de al')}</label>
  <div id="yListe"></div><p class="hata" id="yHata" role="alert"></p>
  <div class="alt"><button type="button" class="dugme" data-kapat>${t('Kapat')}</button><button class="dugme ana" id="yTamam" disabled>${t('Yükle')}</button></div></form>`);
  let is = [];
  $('yDosya').onchange = async e => {
    $('yTamam').disabled = true; $('yHata').textContent = ''; is = [];
    $('yListe').innerHTML = '';
    for (const dosya of e.target.files) {
      const i = is.length, x = { dosya, id: crypto.randomUUID() }; is.push(x);
      const bina = dosya.name.match(/(?:^|[^\d.])(\d\.\d+(?:\.\d+)?)(?!\d)/)?.[1] ?? '';
      $('yListe').insertAdjacentHTML('beforeend', `<div class="dosya"><b>${esc(dosya.name)}</b><label for="yb${i}">${t('Bina')}</label><input id="yb${i}" required maxlength="30" value="${esc(bina)}"><p class="kucuk" id="ys${i}">${t('Okunuyor…')}</p></div>`);
      try {
        if (dosya.size > 50 * 1024 * 1024) throw new Error(t('Dosya 50 MB sınırını aşıyor'));
        Object.assign(x, await pdfOku(dosya, x.id, (n, m) => $('ys' + i) && ($('ys' + i).textContent = t('Okunuyor: {0}/{1}', n, m))));
        const tl = Object.keys(TIP).map(a => [a, x.kapilar.filter(k => k.tip === a).length]).filter(y => y[1]);
        x.ozet = `${t('{0} sayfa', x.sayfalar.length)} · ${tl.map(([k, n]) => `${TIP[k]} ${n}`).join(', ') || t('etiket bulunamadı, kapıları elle ekleyeceksin')}`;
      } catch (h) { x.hata = true; x.ozet = t('Okunamadı: {0}', t(h.message)); }
      if (!$('ys' + i)) return;              // pencere kapandı
      $('ys' + i).textContent = x.ozet; $('ys' + i).className = x.hata ? 'hata' : 'kucuk';
    }
    $('yTamam').disabled = !is.some(x => !x.hata);
  };
  $('yf').onsubmit = async e => {
    e.preventDefault(); $('yTamam').disabled = $('yDosya').disabled = true;
    const isaretli = $('yIsaret').checked; let hata = 0;
    for (const [i, x] of is.entries()) {
      if (x.hata || x.bitti) continue;
      const s = $('ys' + i), bina = $('yb' + i).value.trim(); s.textContent = t('Yükleniyor…');
      try {
        await depo.pdfYukle({ id: x.id, bina, ad: x.dosya.name, sayfalar: x.sayfalar }, x.dosya,
          x.kapilar.map(k => isaretli ? k : { ...k, durum: 'yok' }));
        await kvYaz('pdf:' + x.id, x.dosya); x.bitti = true; s.textContent = t('Yüklendi · {0}', x.ozet);
      } catch (h) { hata++; s.className = 'hata'; s.textContent = agHatasi(h) ? t('Bağlantı koptu, tekrar dene.') : t('Yüklenemedi: {0}', t(h.message)); }
    }
    await esitle();
    if (!hata) { kapat(); bildir(t('PDF yüklendi.')); }
    else if ($('yTamam')) $('yTamam').disabled = false;
  };
}
let kesildi = 0;
async function pdfBlob(pdf, ilerle) {
  const k = 'pdf:' + pdf.id; let b = await kvAl(k);
  // Plan bu ağda kesildiyse bir süre yeniden isteme; yoksa işaretlerin gittiği bağlantı da donar.
  if (!b && Date.now() - kesildi < 3e5) throw Object.assign(new Error('timeout'), { kesildi: true });
  if (!b) { b = await depo.pdfIndir(pdf, ilerle).catch(e => { if (e.kesildi) kesildi = Date.now(); throw e; }); await kvYaz(k, b).catch(() => {}); }   // yer yoksa yine de göster
  return b;
}

/* ---------- bina: plan ve liste ---------- */
const genis = matchMedia('(min-width:1000px)');
genis.addEventListener('change', () => { if (G) binaTazele(); });
// Planda ve listede gösterilen tipler.
const GRUP = { hepsi: { ad: t('Hepsi'), tip: ['kapi', 'buyuk', 'pencere'] }, kapi: { ad: t('Kapı ve büyük kapı'), tip: ['kapi', 'buyuk'] }, pencere: { ad: dil === 'ru' ? 'Окна' : 'Pencere', tip: ['pencere'] } };
let grup = 'hepsi';
const gorunen = k => GRUP[grup].tip.includes(k.tip);
let G = null;   // açık binanın görünümü
function binaEkrani(bina, gorunum) {
  if (G?.bina === bina && $('binaSayfa')) { G.gorunum = gorunum; return binaTazele(); }
  G?.belge?.loadingTask.destroy();
  G = { bina, gorunum, x: 0, y: 0, z: 1, cizim: 0, sec: null };
  $('baslik').textContent = t('{0} binası', bina);
  $('ana').innerHTML = `<div id="binaSayfa"><div class="arac"><select id="sayfaSec" aria-label="${t('Kat veya cephe')}"></select>
  <div class="sekme"><button type="button" id="sPlan">${t('Plan')}</button><button type="button" id="sListe">${t('Liste')}</button></div>
  <div class="sekme" id="tipSuz" role="group" aria-label="${t('Gösterilecekler')}">${Object.entries(GRUP).map(([k, g]) => `<button type="button" data-grup="${k}">${g.ad}</button>`).join('')}</div>
  ${yonetici() ? `<button type="button" class="dugme" id="binaMenu" aria-label="${t('Bina işlemleri')}">⋯</button>` : ''}</div>
  <div id="govde"><div id="planSutun"><div id="plan"><div id="tuvalKap"><canvas id="tuval"></canvas><div id="etiketler"></div></div><p id="planYazi" hidden></p><div id="planYuk" hidden></div>
  <div id="planAlt"><button type="button" id="buyut" aria-label="${t('Yakınlaştır')}">+</button><button type="button" id="kucult" aria-label="${t('Uzaklaştır')}">−</button><button type="button" id="sigdir" aria-label="${t('Sığdır')}">⤢</button></div></div>
  <nav id="sayfaCubuk" aria-label="${t('Sayfalar')}"><button type="button" id="onceki" aria-label="${t('Önceki sayfa')}">‹</button><span id="kacinci" aria-live="polite"></span><button type="button" id="sonraki" aria-label="${t('Sonraki sayfa')}">›</button></nav></div>
  <div id="liste" hidden></div></div></div>`;
  $('sPlan').onclick = () => location.hash = '#/b/' + encodeURIComponent(bina);
  $('sListe').onclick = () => location.hash = '#/b/' + encodeURIComponent(bina) + '/liste';
  $('tipSuz').onclick = e => {
    const g = e.target.closest('[data-grup]')?.dataset.grup; if (!g || g === grup) return;
    grup = g; G.odak = null; binaTazele(); if (G.sayfa) sayfaAc(G.sayfa, true);
  };
  const sayfayaGec = v => { tercih.yaz('sayfa:' + bina, v); G.odak = null; sayfaAc(v); };
  $('sayfaSec').onchange = e => sayfayaGec(e.target.value);
  const atla = n => { const o = $('sayfaSec').options[$('sayfaSec').selectedIndex + n]; if (o) sayfayaGec(o.value); };
  $('onceki').onclick = () => atla(-1); $('sonraki').onclick = () => atla(1);
  $('buyut').onclick = () => yakinlas(1.5); $('kucult').onclick = () => yakinlas(1 / 1.5); $('sigdir').onclick = sigdir;
  if ($('binaMenu')) $('binaMenu').onclick = binaMenu;
  planDokun(); binaTazele();
  if (acilacak) { const k = kapilar.get(acilacak); acilacak = null; if (k) { planaGit(k); kapiPenceresi(k.id); } }
}
const sayfaAdi = (p, s) => (pdfler.filter(x => x.bina === p.bina).length > 1 ? p.ad.replace(/\.pdf$/i, '') + ' · ' : '') + sayfaBasligi(s.baslik);
function binaTazele() {
  // Geniş ekranda plan ve liste yan yana, telefonda sekmeyle.
  const yanYana = genis.matches, plan = yanYana || G.gorunum === 'plan';
  $('planSutun').hidden = $('sayfaSec').hidden = !plan; $('liste').hidden = plan && !yanYana;
  $('sPlan').setAttribute('aria-pressed', plan); $('sListe').setAttribute('aria-pressed', !plan);
  for (const b of $('tipSuz').children) b.setAttribute('aria-pressed', b.dataset.grup === grup);
  if (!$('liste').hidden) listeCiz();
  if (!plan) return;
  const k = binaKapilari(G.bina).filter(gorunen), sec = $('sayfaSec');
  const l = pdfler.filter(p => p.bina === G.bina).flatMap(p => p.sayfalar.map(s => {
    const b = k.filter(x => x.yerler.some(y => y.pdf === p.id && y.sayfa === s.no));
    return { v: p.id + ':' + s.no, n: b.length, ad: sayfaAdi(p, s) + (b.length ? ` (${say(b, 'takili')}/${b.length})` : '') };
  }));
  const html = l.map(o => `<option value="${esc(o.v)}">${esc(o.ad)}</option>`).join('');
  if (sec.dataset.h !== html) { sec.innerHTML = html; sec.dataset.h = html; }
  if (!l.length) { kacinciYaz(); $('planYazi').hidden = false; $('planYazi').textContent = t('Bu binada PDF yok.'); return; }
  const son = tercih.al('sayfa:' + G.bina), ister = G.sayfa ?? l.find(o => o.v === son && o.n)?.v;      // özet sayfasıyla açılmaz, kapı bulunan ilk plan gelir
  const v = l.some(o => o.v === ister) ? ister : (l.find(o => o.n) ?? l[0]).v;
  sec.value = v; kacinciYaz();
  if (G.sayfa !== v) sayfaAc(v); else etiketCiz();
}
function kacinciYaz() {
  const s = $('sayfaSec'), i = s.selectedIndex, n = s.options.length;
  $('sayfaCubuk').hidden = !n; $('kacinci').textContent = `${i + 1} / ${n}`;
  $('onceki').disabled = i <= 0; $('sonraki').disabled = i >= n - 1;
}
async function sayfaAc(v, yerindeKal = false) {
  const g = G, no = ++g.cizim; g.sayfa = v; $('sayfaSec').value = v; kacinciYaz();
  const [pid, sn] = v.split(':'), pdf = pdfler.find(p => p.id === pid), s = pdf.sayfalar.find(x => x.no === +sn);
  const kap = $('tuvalKap'); kap.style.width = s.w + 'px'; kap.style.height = s.h + 'px'; g.w = s.w; g.h = s.h;
  const tv = $('tuval'); if (!yerindeKal) tv.width = tv.width; etiketCiz();
  if (yerindeKal) ; else if (g.odak) odakla(g.odak); else ilkGorunum();
  const yazi = m => { if (G === g && no === g.cizim) { $('planYuk').hidden = true; $('planYazi').hidden = !m; $('planYazi').textContent = m; } };
  const yuk = (b, oran, a = '') => { if (G === g && no === g.cizim) { $('planYazi').hidden = true; $('planYuk').hidden = false; yukCiz($('planYuk'), b, oran, a); } };
  if (!yerindeKal) yuk(t('Plan açılıyor…'));
  try {
    if (g.pdf !== pid) {
      const blob = await pdfBlob(pdf, (n, m) => yuk(t('Plan iniyor…'), m ? n / m : null, t('{0} MB', (n / 1e6).toFixed(1) + (m ? ' / ' + (m / 1e6).toFixed(1) : '')))); if (G !== g || no !== g.cizim) return;
      if (!yerindeKal) yuk(t('Plan açılıyor…')); const belge = await pdfAc(blob); if (G !== g || no !== g.cizim) return belge.loadingTask.destroy();
      g.belge?.loadingTask.destroy(); g.belge = belge; g.pdf = pid;
    }
    const sayfa = await g.belge.getPage(+sn), gecici = document.createElement('canvas');
    await sayfaCiz(sayfa, gecici, 9e6, cizimSuzgeci(pid, +sn)); sayfa.cleanup();
    if (G !== g || no !== g.cizim) return;
    tv.width = gecici.width; tv.height = gecici.height; tv.getContext('2d').drawImage(gecici, 0, 0); gecici.width = 0;
    yazi(g.kutular.length || grup === 'hepsi' ? '' : t(grup === 'pencere' ? t('Bu sayfada pencere yok.') : t('Bu sayfada kapı yok.')));
  } catch (e) { yazi(e.kesildi ? t('Bu internet bağlantısı planı indirmiyor. Kapıları Liste bölümünden işaretleyebilirsin.') : agHatasi(e) ? t('Bu plan telefonda kayıtlı değil. Bağlantı gelince açılır.') : t('Plan açılamadı: {0}', t(e.message))); }
}
// PDF'in içine basılı işaretlerden gizlenecek olanlar.
function cizimSuzgeci(pid, sn) {
  if (grup === 'hepsi') return null;
  const b = [...kapilar.values()].filter(k => k.bina === G.bina).flatMap(k => k.yerler.filter(y => y.pdf === pid && y.sayfa === sn).map(y => ({ k, y })));
  return { acik: b.filter(x => gorunen(x.k)).map(x => x.y), gizli: b.filter(x => !gorunen(x.k)).map(x => x.y), tipler: new Set(GRUP.hepsi.tip.filter(a => !GRUP[grup].tip.includes(a))) };
}
function etiketCiz() {
  if (!G.sayfa) return;
  const [pid, sn] = G.sayfa.split(':');
  G.kutular = binaKapilari(G.bina).filter(gorunen).flatMap(k => k.yerler.filter(y => y.pdf === pid && y.sayfa === +sn).map(y => ({ k, y })));
  $('etiketler').innerHTML = G.kutular.map(({ k, y }, i) => `<button type="button" data-i="${i}" class="etiket ${esc(k.tip)} ${esc(k.durum)}${k.bekler ? ' bekler' : ''}${G.sec === k.id || G.odak === k.id ? ' sec' : ''}"
   aria-label="${esc(`${TIP[k.tip]} ${k.ad}, ${DURUM[k.durum][1]}${estaMontaj(k) ? ', ' + t('Montaj Esta') : ''}${k.yorum ? ', ' + t('yorum var') : ''}`)}" style="left:${+y.x}px;top:${+y.y}px;width:${+y.w}px;height:${+y.h}px;font-size:${Math.min(y.h * .4, (y.w - y.h * .75) / (k.ad.length * .62 + .9)).toFixed(2)}px"><span>${esc(k.ad)}${estaMontaj(k) ? `<i>${estaMontaj(k)}</i>` : ''}</span><em>${DURUM[k.durum][0]}</em><small>${esc(k.tedarik)}</small>${k.yorum ? '<u>!</u>' : ''}</button>`).join('');
}
const uygula = () => { $('tuvalKap').style.transform = `translate(${G.x}px,${G.y}px) scale(${G.z})`; };
function sinirla() {
  const p = $('plan'), W = p.clientWidth, H = p.clientHeight;
  G.z = Math.min(8, Math.max(Math.min(W / G.w, H / G.h) * .8, G.z));
  G.x = Math.min(W * .7, Math.max(W * .3 - G.w * G.z, G.x)); G.y = Math.min(H * .7, Math.max(H * .3 - G.h * G.z, G.y));
  uygula();
}
function sigdir() {
  const p = $('plan'), W = p.clientWidth, H = p.clientHeight; if (!W || !G.w) return;
  G.z = Math.min(W / G.w, H / G.h); G.x = (W - G.w * G.z) / 2; G.y = (H - G.h * G.z) / 2; uygula();
}
// Dar ekranda sayfanın tamamı okunmaz: kapıların bulunduğu bölgeyle başla.
function ilkGorunum() {
  const p = $('plan'), W = p.clientWidth, H = p.clientHeight, k = (G.kutular ?? []).map(b => b.y);
  if (W > 700 && H > 500 || !k.length) return sigdir();
  const x0 = Math.min(...k.map(y => y.x)) - 20, y0 = Math.min(...k.map(y => y.y)) - 30, x1 = Math.max(...k.map(y => y.x + y.w)) + 20, y1 = Math.max(...k.map(y => y.y + y.h)) + 30;
  G.z = Math.min(1.6, Math.max(Math.min(W / (x1 - x0), H / (y1 - y0)), Math.min(W / G.w, H / G.h)));
  G.x = W / 2 - (x0 + x1) / 2 * G.z; G.y = H / 2 - (y0 + y1) / 2 * G.z; uygula();
}
function yakinlas(o, cx = $('plan').clientWidth / 2, cy = $('plan').clientHeight / 2) {
  const e = G.z; G.z = Math.min(8, Math.max(.05, e * o)); const f = G.z / e;
  G.x = cx - (cx - G.x) * f; G.y = cy - (cy - G.y) * f; sinirla();
}
function odakla(id) {
  const k = G.kutular.find(b => b.k.id === id); if (!k) return sigdir();
  const p = $('plan'); G.z = Math.min(8, 130 / k.y.w);
  G.x = p.clientWidth / 2 - (k.y.x + k.y.w / 2) * G.z; G.y = p.clientHeight / 2 - (k.y.y + k.y.h / 2) * G.z; uygula();
}
function planDokun() {
  const p = $('plan'), par = new Map(); let bas = null, oynadi = false;
  const yer = e => { const r = p.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const olc = () => { const [a, b] = [...par.values()]; return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 } : { ...a, d: 0 }; };
  p.addEventListener('pointerdown', e => {
    if (e.target.closest('#planAlt')) return;
    if (!par.size) oynadi = false; else oynadi = true;
    par.set(e.pointerId, yer(e)); bas = olc(); bas.ilk = { ...bas };
    p.setPointerCapture(e.pointerId);
  });
  p.addEventListener('pointermove', e => {
    if (!par.has(e.pointerId)) return;
    par.set(e.pointerId, yer(e)); const s = olc();
    if (!oynadi && Math.hypot(s.x - bas.ilk.x, s.y - bas.ilk.y) < 8) return;
    oynadi = true; G.x += s.x - bas.x; G.y += s.y - bas.y;
    if (bas.d && s.d) yakinlas(s.d / bas.d, s.x, s.y); else sinirla();
    bas = { ...s, ilk: bas.ilk };
  });
  const birak = e => {
    if (!par.has(e.pointerId)) return;
    par.delete(e.pointerId);
    if (par.size) { bas = olc(); bas.ilk = { ...bas }; return; }
  };
  p.addEventListener('pointerup', birak); p.addEventListener('pointercancel', birak);
  p.addEventListener('wheel', e => { e.preventDefault(); const s = yer(e); yakinlas(Math.exp(-e.deltaY * .002), s.x, s.y); }, { passive: false });
  // Pencere 'click' ile açılır. 'pointerup' ile açılırsa telefonun ardından gönderdiği click yeni pencereye düşüp onu kapatır.
  p.addEventListener('click', e => {
    if (e.target.closest('#planAlt')) return;
    const b = e.target.closest('[data-i]');
    if (e.detail === 0) { if (b) kapiPenceresi(G.kutular[b.dataset.i].k.id); }      // klavye
    else if (!oynadi) dokundu(yer(e));
  });
}
// Uzaktan bakarken etiketler parmaktan küçüktür: dokunulan yere en yakın kapı seçilir.
function dokundu(s) {
  const x = (s.x - G.x) / G.z, y = (s.y - G.y) / G.z;
  if (G.ekle) { if (x >= 0 && y >= 0 && x <= G.w && y <= G.h) yeniKapi(x, y); return; }
  let en = null, ed = 24 / G.z;
  for (const b of G.kutular ?? []) {
    const d = Math.hypot(Math.max(b.y.x - x, 0, x - b.y.x - b.y.w), Math.max(b.y.y - y, 0, y - b.y.y - b.y.h));
    if (d < ed) { ed = d; en = b; }
  }
  if (en) kapiPenceresi(en.k.id);
}
// Listeden seçilen kapıyı yandaki planda gösterir; açık sayfada yoksa ilk bulunduğu sayfayı açar.
function planaGit(k) {
  const v = k.yerler.map(y => y.pdf + ':' + y.sayfa);
  if (v.includes(G.sayfa)) return odakla(k.id);
  if (v[0] && pdfler.some(p => p.id === k.yerler[0].pdf)) { G.odak = k.id; sayfaAc(v[0]); }
}
function listeCiz() {
  const e = $('liste');
  if (!e.firstChild) {
    e.innerHTML = `<div class="arac suz"><input id="ara" type="search" placeholder="${t('Numara ara')}" aria-label="${t('Numara ara')}"><select id="sDurum" aria-label="${t('Duruma göre süz')}"><option value="">${t('Hepsi')}</option>${Object.entries(DURUM).map(([k, v]) => `<option value="${k}">${v[1]}</option>`).join('')}</select></div><div id="siralar"></div>`;
    $('ara').oninput = $('sDurum').onchange = listeCiz;
    $('siralar').onclick = o => { const b = o.target.closest('[data-id]'); if (!b) return;
      if (genis.matches) planaGit(kapilar.get(b.dataset.id));
      kapiPenceresi(b.dataset.id);
    };
  }
  const a = $('ara').value.trim().toLocaleLowerCase('tr'), d = $('sDurum').value;
  const l = binaKapilari(G.bina).filter(k => (!d || k.durum === d) && gorunen(k) && k.ad.toLocaleLowerCase('tr').includes(a));
  $('siralar').innerHTML = l.map(k => `<button type="button" class="sira" data-id="${esc(k.id)}"><em class="${esc(k.durum)}" aria-label="${DURUM[k.durum][1]}">${DURUM[k.durum][0]}</em>
   <span><b>${esc(k.ad)}</b>${k.yorum ? ` <u class="unlem" role="img" aria-label="${t('yorum var')}">!</u>` : ''} <span class="kucuk">${TIP[k.tip]} · ${esc(k.olcu)}</span>${k.montajci || k.montaj_tarihi ? `<br><span class="kucuk">${[esc(k.montajci), gun(k.montaj_tarihi)].filter(Boolean).join(' · ')}</span>` : ''}${k.notu ? `<br><span class="kucuk">${esc(k.notu)}</span>` : ''}</span><span class="kucuk">${esc(k.bekler ? t('bekliyor') : estaMontaj(k))}</span></button>`).join('') || `<p class="bos">${t('Eşleşen kapı yok.')}</p>`;
}

/* ---------- işaretleme ---------- */
function kapiPenceresi(id) {
  const k = hal(kapilar.get(id)); G.sec = id; G.odak = null; if (!$('plan').hidden) etiketCiz();
  const kilitli = izleyici() || k.durum === 'takili' && !yonetici();        // sunucu da aynı kuralı uygular
  const yerler = k.yerler.map(y => { const p = pdfler.find(p => p.id === y.pdf), s = p?.sayfalar.find(s => s.no === y.sayfa); return s && { v: y.pdf + ':' + y.sayfa, ad: sayfaAdi(p, s) }; }).filter(Boolean);
  const p = ac(`<form id="kf"><h2>${esc(k.ad)}</h2><p class="kucuk" style="margin:2px 0">${[TIP[k.tip], k.olcu && t('{0} mm', k.olcu), k.tedarik && t('Tedarik: {0}', TEDARIK[k.tedarik])].filter(Boolean).map(esc).join(' · ')}</p>
  <fieldset class="uclu buyukce" aria-label="${t('Durum')}">${Object.entries(DURUM).map(([v, [i, a]]) => `<label><input type="radio" name="durum" value="${v}" ${k.durum === v ? 'checked' : ''}><span><b>${i}</b>${a}</span></label>`).join('')}</fieldset>
  <div id="kMontaj"><label for="kKisi">${t('Montajı yapan, ad soyad')}</label><input id="kKisi" maxlength="80" autocomplete="name">
  <label for="kTarih">${t('Montaj tarihi')}</label><input id="kTarih" type="date" max="${bugun()}">
  <label id="fl">${t('Çalıştığı firma')}</label><fieldset class="uclu" aria-labelledby="fl">${[['Esta', 'Esta'], ['Embay', 'Embay'], ['', t('Başka')]].map(([v, a]) => `<label><input type="radio" name="firmaSec" value="${v}"><span>${a}</span></label>`).join('')}</fieldset>
  <input id="kFirma" maxlength="80" placeholder="${t('Firma adı')}" aria-label="${t('Firma adı')}" list="firmalar" autocomplete="organization"><datalist id="firmalar">${[...firmalar().values()].slice(2).map(f => `<option value="${esc(f)}">`).join('')}</datalist></div>
  <label for="kNot">${t('Not')}</label><textarea id="kNot" rows="2" maxlength="1000">${esc(k.notu)}</textarea>
  <p class="kucuk">${k.isaret_zamani ? t('Son işaret: {0}, {1}', esc(k.isaretleyen), tarih(k.isaret_zamani)) + (k.bekler ? ' ' + t('(gönderilmeyi bekliyor)') : '') : t('Uygulamada henüz işaretlenmedi. Görünen durum PDF\'ten geliyor.')}</p>
  ${izleyici() ? `<p><b>${t('Yalnızca görüntüleme yetkin var.')}</b></p>` : kilitli ? `<p><b>${t('Takılı kapıyı yalnızca yönetici değiştirebilir.')}</b></p>` : `<p id="kUyari" class="kucuk" hidden>${t('Takılı olarak kaydettikten sonra yalnızca yönetici değiştirebilir.')}</p>`}
  ${k.durum === 'takili' || k.yorum ? `<section id="kYorum"><h3>${t('Yorumlar')}</h3><div id="kYorumlar"></div>${izleyici() ? '' : `<label for="kYeni">${t('Yorum yaz')}</label><textarea id="kYeni" rows="2" maxlength="1000"></textarea><button type="button" class="dugme" id="kGonder">${t('Yorumu gönder')}</button>`}</section>` : ''}
  <div class="alt sabit"><button type="button" class="dugme" data-kapat>${t('Kapat')}</button>${kilitli ? '' : `<button class="dugme ana">${t('Kaydet')}</button>`}</div>
  <details id="kGecmis"><summary class="kucuk" style="padding:12px 0">${t('Geçmiş ve yerler')}</summary><div id="kGec" class="kucuk"></div>
  <div class="satir">${yerler.map((y, i) => `<button type="button" class="dugme" data-yer="${i}">${esc(y.ad)}</button>`).join('')}${yonetici() ? `<button type="button" class="dugme tehlike" id="kSil">${t('Kapıyı sil')}</button>` : ''}</div></details></form>`);
  const f = $('kf').elements;
  // Ad ve firma bir kez yazılır, sonraki kapılarda hazır gelir. Tarih boşsa bugün.
  $('kKisi').value = k.montajci || (k.durum === 'takili' && k.firma ? '' : tercih.al('montajci') || (depo.ortak ? ben.ad : ''));
  $('kTarih').value = k.montaj_tarihi || bugun();
  const firmaKoy = v => { for (const r of f.firmaSec) r.checked = !!v && (r.value === v || (!r.value && v !== 'Esta' && v !== 'Embay')); $('kFirma').value = v; };
  firmaKoy(firmaAd(k.firma || (kilitli ? '' : tercih.al('firma') || ben.firma) || ''));
  const goster = () => { const tk = f.durum.value === 'takili'; $('kMontaj').hidden = !tk; for (const i of ['kKisi', 'kTarih']) $(i).required = tk; for (const r of f.firmaSec) r.required = tk;
    const baska = f.firmaSec.value === '' && [...f.firmaSec].some(r => r.checked); if (baska && ['Esta', 'Embay'].includes($('kFirma').value)) $('kFirma').value = ''; $('kFirma').hidden = !baska; $('kFirma').required = tk && baska; if ($('kUyari')) $('kUyari').hidden = !tk || yonetici(); };
  if (kilitli) {
    $('kKisi').value = k.montajci; $('kTarih').value = k.montaj_tarihi || ''; 
    for (const i of f) if (i.matches('input,textarea') && i.id !== 'kYeni') i.disabled = true;
    $('kMontaj').hidden = !k.montajci && !k.firma; $('kKisi').hidden = $('kf').querySelector('[for=kKisi]').hidden = !k.montajci; $('kFirma').hidden = !k.firma || ['Esta', 'Embay'].includes(firmaAd(k.firma));
  } else { $('kf').addEventListener('change', goster); goster(); }
  p.addEventListener('close', () => { if (G) { G.sec = null; if ($('etiketler') && !$('plan').hidden) etiketCiz(); } }, { once: true });
  $('kf').onsubmit = async e => {
    e.preventDefault(); if (kilitli) return;
    const durum = f.durum.value, q = { id: crypto.randomUUID(), uid: ben.id, kapi_id: id, durum, firma: '', montajci: '', montaj_tarihi: null, notu: $('kNot').value.trim(), zaman: new Date().toISOString() };
    if (durum === 'takili') {
      const yazilan = f.firmaSec.value || $('kFirma').value.trim();
      q.montajci = $('kKisi').value.trim(); q.montaj_tarihi = $('kTarih').value; q.firma = firmalar().get(anahtar(yazilan)) ?? yazilan;
      if (!q.montajci || !q.firma) return bildir(t('Ad soyad ve firma boş olamaz.'));
      tercih.yaz('firma', q.firma); tercih.yaz('montajci', q.montajci);
    }
    try { await kvYaz('kuyruk:' + q.id, q); } catch (h) { return bildir(t('Kaydedilemedi: {0}', t(h.message))); }
    kuyruk.push(q); kapat(); bildir(`${k.ad}: ${DURUM[durum][1]}`); durumYaz(); tazele(); esitle();
  };
  if ($('kYorum')) {
    let gelen = null;                                  // null: iniyor, false: bağlantı yok
    const bekleyenler = () => kuyruk.filter(q => q.tur === 'yorum' && q.kapi_id === id).reverse().map(q => ({ ...q, kullanici_ad: ben.ad, bekler: true }));
    const ciz = () => {
      if (!$('kYorumlar')) return;
      const b = bekleyenler(), l = [...b, ...(gelen || []).filter(y => !b.some(x => x.id === y.id))];
      $('kYorumlar').innerHTML = l.map(yorumHtml).join('') || (gelen ? `<p class="kucuk">${t('Henüz yorum yok.')}</p>` : '');
      if (!gelen) $('kYorumlar').insertAdjacentHTML('beforeend', `<p class="kucuk">${gelen === null ? t('Yükleniyor…') : t('Yorumları görmek için bağlantı gerekli.')}</p>`);
    };
    const getir = async () => { try { gelen = await depo.yorumlar(id); } catch { gelen ||= false; } ciz(); };
    if (k.yorum || depo.ortak) getir(); else gelen = [];
    ciz();
    if ($('kGonder')) $('kGonder').onclick = async () => {
      const metin = $('kYeni').value.trim(); if (!metin) return $('kYeni').focus();
      const q = { id: crypto.randomUUID(), uid: ben.id, tur: 'yorum', kapi_id: id, metin, zaman: new Date().toISOString() };
      try { await kvYaz('kuyruk:' + q.id, q); } catch (h) { return bildir(t('Kaydedilemedi: {0}', t(h.message))); }
      kuyruk.push(q); $('kYeni').value = ''; ciz(); durumYaz(); tazele(); bildir(t('Yorum kaydedildi.'));
      await esitle(); if ($('kYorumlar')) getir();
    };
    $('kYorumlar').onclick = async e => { if (await yorumKapat(e)) getir(); };
  }
  $('kGecmis').ontoggle = async () => {
    const h = $('kGec'); if (!$('kGecmis').open || h.dataset.ok) return; h.dataset.ok = 1; h.textContent = t('Yükleniyor…');
    try { const l = await depo.gecmis(id); h.innerHTML = l.map(g => `<p>${tarih(g.zaman)} · ${esc(g.kullanici_ad)} · ${esc(DURUM[g.durum]?.[1])}${g.firma ? ' · ' + t('Montaj: {0}', [esc(g.montajci), esc(firmaAd(g.firma)), gun(g.montaj_tarihi)].filter(Boolean).join(', ')) : ''}${g.notu ? ' · ' + esc(g.notu) : ''}</p>`).join('') || `<p>${t('Kayıt yok.')}</p>`; }
    catch { h.textContent = t('Geçmiş için bağlantı gerekli.'); }
  };
  $('kf').addEventListener('click', e => {
    const b = e.target.closest('[data-yer]'); if (!b) return;
    const v = yerler[b.dataset.yer].v; kapat();
    G.odak = id; G.gorunum = 'plan'; G.sayfa = null; tercih.yaz('sayfa:' + G.bina, v);
    if (location.hash.endsWith('/liste')) $('sPlan').click(); else binaTazele();
  });
  if ($('kSil')) $('kSil').onclick = async () => {
    if (!await onayla(t('{0} ve işaret geçmişi silinsin mi?', k.ad), t('Sil'))) return;
    try { await depo.kapiSil(id); await esitle(); bildir(t('Silindi.')); } catch (h) { bildir(t('Silinemedi: {0}', t(h.message))); }
  };
}

/* ---------- yorumlar ---------- */
const yorumHtml = y => `<div class="yorum${y.kapandi ? ' kapali' : ''}"><p>${esc(y.metin)}</p><span class="kucuk">${esc(y.kullanici_ad)} · ${tarih(y.zaman)}${y.bekler ? ' · ' + t('(gönderilmeyi bekliyor)') : ''}${y.kapandi ? ' · ' + t('tamamlandı') : ''}</span>${yonetici() && !y.kapandi && !y.bekler ? `<button type="button" class="dugme" data-tamam="${esc(y.id)}">${t('Tamamlandı')}</button>` : ''}</div>`;
async function yorumKapat(e) {
  const b = e.target.closest('[data-tamam]'); if (!b) return false;
  b.disabled = true;
  try { await depo.yorumKapat(b.dataset.tamam); await esitle(); return true; }
  catch (h) { b.disabled = false; bildir(agHatasi(h) ? t('Bağlantı yok.') : t(h.message)); return false; }
}
const yorumSayisi = () => [...kapilar.values()].reduce((n, k) => n + (hal(k).yorum ?? 0), 0);
const anaSekme = () => yonetici() ? `<div class="sekme" id="anaSekme"><a href="#/" ${location.hash === '#/yorumlar' ? '' : 'aria-current="page"'}>${t('Binalar')}</a><a href="#/yorumlar" ${location.hash === '#/yorumlar' ? 'aria-current="page"' : ''}>${t('Yorumlar')}${yorumSayisi() ? ` <u class="unlem">${yorumSayisi()}</u>` : ''}</a></div>` : '';
let acilacak = null, yorumlu = -1;
async function yorumlarEkrani() {
  $('baslik').textContent = t('Yorumlar'); $('geri').hidden = false; yorumlu = yorumSayisi();
  if (!$('yorumListe')) $('ana').innerHTML = `<div class="ic">${anaSekme()}<div id="yorumListe"><p class="bos">${t('Yükleniyor…')}</p></div></div>`;
  else $('anaSekme').outerHTML = anaSekme();
  let l;
  try { l = await depo.yorumlar(); } catch (e) { if ($('yorumListe')) $('yorumListe').innerHTML = `<p class="bos">${agHatasi(e) ? t('Yorumları görmek için bağlantı gerekli.') : esc(t(e.message))}</p>`; yorumlu = -1; return; }
  if (!$('yorumListe')) return;
  const satir = y => { const k = kapilar.get(y.kapi_id); return `<div class="yorumSatir"><button type="button" class="kapiAdi" data-kapi="${esc(y.kapi_id)}"><b>${esc(k ? `${t('{0} binası', k.bina)} · ${k.ad}` : '?')}</b> <span class="kucuk">${k ? TIP[k.tip] : ''}</span></button>${yorumHtml(y)}</div>`; };
  const acik = l.filter(y => !y.kapandi), bitti = l.filter(y => y.kapandi);
  $('yorumListe').innerHTML = (acik.map(satir).join('') || `<p class="bos">${t('Bekleyen yorum yok.')}</p>`) + (bitti.length ? `<details><summary>${t('Tamamlananlar')} (${bitti.length})</summary>${bitti.map(satir).join('')}</details>` : '');
  $('yorumListe').onclick = async e => {
    if (await yorumKapat(e)) return yorumlarEkrani();
    const k = kapilar.get(e.target.closest('[data-kapi]')?.dataset.kapi);
    if (k) { acilacak = k.id; location.hash = '#/b/' + encodeURIComponent(k.bina); }
  };
}

/* ---------- yönetici: kapı ekleme, PDF silme ---------- */
let sonKapi = { ad: '', tip: 'kapi', olcu: '', tedarik: '' };
const sonraki = a => { const y = a.replace(/-(\d+)$/, (_, n) => '-' + (+n + 1)); return y === a ? '' : y; };
function yeniKapi(x, y) {
  const o = sonKapi;
  ac(`<form id="ef"><h2>${t('Kapı ekle')}</h2><label for="eAd">${t('Numara')}</label><input id="eAd" required maxlength="40" value="${esc(sonraki(o.ad))}" placeholder="1.1.1-1" autocomplete="off">
  <p class="kucuk">${t('Bu numara binada varsa yeni kapı açılmaz, bu yer ona eklenir.')}</p>
  <label for="eTip">${t('Tip')}</label><select id="eTip">${Object.entries(TIP).map(([k, v]) => `<option value="${k}" ${o.tip === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
  <label for="eOlcu">${t('Ölçü, mm')}</label><input id="eOlcu" maxlength="20" value="${esc(o.olcu)}" placeholder="1120×2160">
  <label for="eTed">${t('Tedarik')}</label><select id="eTed"><option value="">${t('Belirsiz')}</option>${Object.entries(TEDARIK).map(([k, v]) => `<option value="${k}" ${o.tedarik === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
  <p class="hata" id="eHata" role="alert"></p><div class="alt"><button type="button" class="dugme" data-kapat>${t('Vazgeç')}</button><button class="dugme ana">${t('Ekle')}</button></div></form>`);
  $('ef').onsubmit = async e => {
    e.preventDefault(); e.submitter.disabled = true;
    const [pdf, s] = G.sayfa.split(':'), w = G.w * .055, h = w * .32;
    const k = { ad: $('eAd').value.trim(), tip: $('eTip').value, olcu: $('eOlcu').value.trim().replace(/[xх*]/gi, '×'), tedarik: $('eTed').value };
    try {
      await depo.kapiEkle(G.bina, { ...k, durum: 'yok', yerler: [{ pdf, sayfa: +s, x: +(x - w / 2).toFixed(1), y: +(y - h / 2).toFixed(1), w: +w.toFixed(1), h: +h.toFixed(1) }] });
      sonKapi = k; kapat(); await esitle(); bildir(t('{0} eklendi.', k.ad));
    } catch (h) { $('eHata').textContent = agHatasi(h) ? t('Kapı eklemek için bağlantı gerekli.') : t(h.message); e.submitter.disabled = false; }
  };
}
function binaMenu() {
  const l = pdfler.filter(p => p.bina === G.bina);
  ac(`<div class="govde"><h2>${t('{0} binası', esc(G.bina))}</h2><div class="alt" style="flex-direction:column">
  <button class="dugme" id="bEkle">${G.ekle ? t('Kapı eklemeyi bitir') : t('Planda kapı ekle')}</button><button class="dugme" id="bExcel">${t('Bu binanın Excel\'ini indir')}</button>
  ${l.map((p, i) => `<button class="dugme tehlike" data-pdf="${i}">${t('PDF\'i sil: {0}', esc(p.ad))}</button>`).join('')}<button class="dugme" data-kapat>${t('Kapat')}</button></div></div>`);
  $('bEkle').onclick = () => {
    G.ekle = !G.ekle; $('plan').classList.toggle('ekle', G.ekle); kapat();
    if (G.gorunum !== 'plan') $('sPlan').click();
    bildir(G.ekle ? t('Kapının yerine dokun. Bitince ⋯ menüsünden kapat.') : t('Kapı ekleme kapandı.'));
  };
  $('bExcel').onclick = () => { kapat(); excel(G.bina); };
  for (const b of document.querySelectorAll('[data-pdf]')) b.onclick = async () => {
    const p = l[b.dataset.pdf];
    if (!await onayla(t('{0} silinsin mi? Sahada işaretlenmemiş kapıları da silinir, işaretlenenler listede kalır.', p.ad), t('Sil'))) return;
    try { await depo.pdfSil(p); await kvSil('pdf:' + p.id); if (G) G.sayfa = null; await esitle(); bildir(t('PDF silindi.')); }
    catch (h) { bildir(t('Silinemedi: {0}', t(h.message))); }
  };
}

/* ---------- kullanıcılar ---------- */
async function kullanicilarEkrani() {
  $('baslik').textContent = t('Kullanıcılar'); $('ana').innerHTML = `<p class="bos">${t('Yükleniyor…')}</p>`;
  try {
    const l = (await depo.kullanicilar()).sort((a, b) => (b.rol === 'bekliyor') - (a.rol === 'bekliyor'));     // yetki bekleyenler üstte
    const ayni = u => l.some(x => x !== u && x.rol !== 'bekliyor' && anahtar(x.ad) === anahtar(u.ad));
    if (location.hash !== '#/kullanicilar') return;
    $('ana').innerHTML = `<div class="ic"><p class="kucuk">${t('Kayıt olan kişi, sen yetki seçene kadar hiçbir şey göremez.')}</p>${l.map((u, i) => `<div class="dosya"><b>${esc(u.ad)}</b> <span class="kucuk">${[firmaAd(u.firma), u.eposta, t('kayıt {0}', tarih(u.kayit_zamani))].filter(Boolean).map(esc).join(' · ')}</span>${u.rol === 'bekliyor' && ayni(u) ? `<p class="kucuk">${t('Aynı adla yetkili bir kayıt daha var. Kişi telefon değiştirdiyse eskisini kapat.')}</p>` : ''}
    ${u.id === ben.id ? `<p class="kucuk">${t('Yönetici (sen)')}</p>` : `<label for="r${i}">${t('Yetki')}</label><select id="r${i}" data-u="${i}">${[[t('bekliyor'), t('Yetki yok')], ['izleyici', t('Görüntüleme: yalnızca bakar')], ['saha', t('Saha: işaretler')], ['yonetici', t('Yönetici: her şey')]].map(([v, a]) => `<option value="${v}" ${u.rol === v ? 'selected' : ''}>${a}</option>`).join('')}</select>`}</div>`).join('')}</div>`;
    for (const s of document.querySelectorAll('[data-u]')) s.onchange = async () => {
      const u = l[s.dataset.u];
      try { await depo.rolVer(u.id, s.value); u.rol = s.value; bildir(t('Yetki kaydedildi.')); } catch (h) { s.value = u.rol; bildir(t('Kaydedilemedi: {0}', t(h.message))); }
    };
  } catch (e) { $('ana').innerHTML = `<p class="bos">${agHatasi(e) ? t('Bağlantı yok.') : esc(t(e.message))}</p>`; }
}

/* ---------- Excel ---------- */
async function excel(bina) {
  try {
    if (!window.writeXlsxFile) await new Promise((ok, h) => { const s = document.createElement('script'); s.src = 'vendor/write-excel-file.min.js'; s.onload = ok; s.onerror = () => h(new Error(t('Excel bileşeni açılamadı'))); document.head.append(s); });
    const b = l => l.map(value => ({ value, fontWeight: 'bold' })), bl = bina ? [bina] : binalar(), fr = [...firmalar()];
    const ozet = [b([t('Bina'), t('Tip'), t('Toplam'), t('Takılı'), ...fr.map(x => x[1]), t('Firma belirsiz'), t('Takılı değil'), t('Bilgi yok')])];
    const liste = [b([t('Bina'), t('Numara'), t('Tip'), t('Ölçü, mm'), t('Tedarik'), t('Durum'), t('Montajı yapan'), t('Firma'), t('Montaj tarihi'), t('Not'), t('İşaretleyen'), t('İşaret zamanı')])];
    for (const x of bl) {
      const k = binaKapilari(x);
      for (const a in TIP) {
        const l = k.filter(y => y.tip === a); if (!l.length) continue;
        const m = l.filter(y => y.durum === 'takili'), f = z => m.filter(y => anahtar(y.firma) === z).length;
        ozet.push([x, TIP[a], l.length, m.length, ...fr.map(x => f(x[0])), f(''), say(l, 'degil'), say(l, 'yok')].map(value => ({ value })));
      }
      for (const y of k) liste.push([x, y.ad, TIP[y.tip], y.olcu, TEDARIK[y.tedarik] ?? '', DURUM[y.durum][1], y.montajci, firmaAd(y.firma), gun(y.montaj_tarihi), y.notu, y.isaretleyen, tarih(y.isaret_zamani)].map(value => ({ value: value || null })));
    }
    const blob = await window.writeXlsxFile([
      { sheet: t('Özet'), data: ozet, columns: [8, 12, 9, 9, ...fr.map(() => 14), 14, 13, 11].map(width => ({ width })), stickyRowsCount: 1 },
      { sheet: t('Liste'), data: liste, columns: [8, 12, 12, 13, 11, 13, 22, 18, 14, 40, 20, 18].map(width => ({ width })), stickyRowsCount: 1 },
    ]).toBlob();
    const a = document.createElement('a'), n = new Date(); a.href = URL.createObjectURL(blob);
    a.download = `Kapi_kontrol_${bina ? bina + '_' : ''}${[n.getDate(), n.getMonth() + 1, n.getFullYear()].map(s => String(s).padStart(2, '0')).join('-')}.xlsx`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  } catch (e) { bildir(t('Excel hazırlanamadı: {0}', t(e.message))); }
}

/* ---------- yönlendirme ---------- */
function yonlendir() {
  if (!ben) return;
  const [, a, b, c] = location.hash.split('/');
  $('geri').hidden = !a;
  if (!hazir && !(a === 'kullanicilar' && yonetici())) return yuklemeEkrani();
  if (a === 'b' && b) return binaEkrani(decodeURIComponent(b), c === 'liste' ? 'liste' : 'plan');
  G?.belge?.loadingTask.destroy(); G = null;
  if (a === 'kullanicilar' && yonetici() && depo.ortak) return kullanicilarEkrani();
  if (a === 'yorumlar' && yonetici()) return yorumlarEkrani();
  binalarEkrani();
}
// Yeni veri gelince açık ekranı bozmadan yeniler.
function tazele() {
  if (!ben || ben.rol === 'bekliyor') return;
  if (location.hash === '#/yorumlar' && $('yorumListe')) { if (yorumlu !== yorumSayisi()) yorumlarEkrani(); }
  else if (G) binaTazele(); else if (location.hash !== '#/kullanicilar') { const y = $('ana').scrollTop; yonlendir(); $('ana').scrollTop = y; }
}
let onayTimer;
async function basla() {
  clearTimeout(onayTimer);
  try { ben = await depo.oturum(); } catch (e) {
    $('ana').innerHTML = `<div class="ic"><h2>${t('Bağlantı zayıf')}</h2><p>${agHatasi(e) ? t('Kaydın duruyor. Kendiliğinden yeniden deneniyor.') : t('Açılamadı: {0}', esc(t(e.message)))}</p><button class="dugme ana" id="yenile">${t('Tekrar dene')}</button></div>`;
    $('yenile').onclick = () => basla(); clearTimeout(onayTimer); onayTimer = setTimeout(basla, 5000); return;
  }
  $('deneme').hidden = depo.ortak; $('menuDugme').hidden = !ben;
  if (!ben) return girisEkrani();
  if (ben.rol === 'bekliyor') {
    for (const k of await kvAnahtarlar()) if (/^(onbellek|parca|pdf:)/.test(k)) await kvSil(k);      // yetkisi alınan kişide veri kalmasın
    G?.belge?.loadingTask.destroy(); G = null; if ($('pencere').open) kapat(); $('durum').hidden = true;
    $('ana').innerHTML = `<div class="ic"><h2>${t('Kaydın alındı')}</h2><p>${t('{0}, şimdi yetki bekliyorsun. Yönetici yetki verince binalar burada kendiliğinden açılır.', `<b>${esc(ben.ad)}</b>`)}</p><button class="dugme ana" id="yenile">${t('Tekrar bak')}</button></div>`;
    $('yenile').onclick = () => basla(); clearTimeout(onayTimer); onayTimer = setTimeout(() => ben?.rol === 'bekliyor' && basla(), 20000); return;
  }
  const o = await kvAl('onbellek'); if (o) { pdfler = o.pdfler; kapilar = new Map(o.kapilar.map(k => [k.id, k])); cekildi = o.cekildi ?? ''; hazir = !!cekildi || !depo.ortak; }
  await kuyrukOku(); durumYaz(); yonlendir(); await esitle();
}
addEventListener('hashchange', yonlendir);
addEventListener('online', () => ben && esitle());
addEventListener('resize', () => { if (G?.w) sinirla(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && ben && ben.rol !== 'bekliyor') esitle(); });
setInterval(() => { if (!document.hidden && ben && ben.rol !== 'bekliyor' && depo.ortak) esitle(); }, 30000);
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
basla();
