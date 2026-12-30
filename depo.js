// Veri katmanı. İki uygulaması var: Supabase (ortak kayıt) ve yerel (deneme modu).
import { SUPABASE_URL, SUPABASE_ANAHTAR } from './config.js';

/* ---- tarayıcı içi küçük anahtar-değer deposu ---- */
const acik = new Promise((ok, hata) => {
  const r = indexedDB.open('kapi-kontrol', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => hata(r.error);
});
const kv = (mod, is) => acik.then(db => new Promise((ok, hata) => {
  const t = db.transaction('kv', mod), r = is(t.objectStore('kv'));
  t.oncomplete = () => ok(r?.result);
  t.onerror = t.onabort = () => hata(t.error);
}));
export const kvAl = k => kv('readonly', s => s.get(k));
export const kvYaz = (k, v) => kv('readwrite', s => s.put(v, k));
export const kvSil = k => kv('readwrite', s => s.delete(k));
export const kvAnahtarlar = () => kv('readonly', s => s.getAllKeys());

export const agHatasi = e => !navigator.onLine ||
  /fetch|network|load failed|timeout|abort/i.test(`${e?.name} ${e?.message}`) || (e?.status ?? 0) >= 500;

/* ---- Supabase ---- */
function supabaseDepo() {
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANAHTAR, { global: {
    // Zayıf bağlantıda yanıtsız kalan giriş isteği ekranı kilitlemesin
    fetch: (u, o) => fetch(u, String(u?.url ?? u).includes('/auth/v1/') && !o?.signal ? { ...o, signal: AbortSignal.timeout(20000) } : o) } });
  const al = async sorgu => {
    const { data, error, status } = await sorgu;
    if (error) throw Object.assign(new Error(error.message), { status: status || error.status || 0, code: error.code });
    return data;
  };
  // Bazı ağlar bir bağlantıdan gelen yanıtı ~16 KB'tan sonra kesiyor. Bu yüzden istekler küçük tutulur,
  // yanıtsız kalan istek kısa sürede bırakılıp yeniden denenir ve inen parça kaybolmaz.
  const PARCA = 40;
  const sabirli = async yap => {
    for (let i = 1; ; i++) {
      try { return await yap(AbortSignal.timeout(7000)); }
      catch (e) { if (i >= 5 || !navigator.onLine || !agHatasi(e)) throw e; }
    }
  };
  async function parcaliCek(p, sonra, inince) {
    for (let bitti = false; !bitti;) {
      const d = await sabirli(s => {
        let q = sb.from('kapilar').select('*');
        if (sonra) q = q.gt('guncellendi', sonra);
        if (p.son) q = q.gt('id', p.son);
        return al(q.order('id').limit(PARCA).abortSignal(s));
      });
      p.satir.push(...d); if (d.length) p.son = d.at(-1).id;
      bitti = d.length < PARCA; await inince?.(p);
    }
    return p.satir;
  }
  return {
    ortak: true,
    async oturum() {
      const { data: { session }, error } = await sb.auth.getSession();
      if (!session) {
        // Bağlantı yokken süresi dolan oturum yenilenemez; son bilinen kişiyle çalışmaya devam.
        return !navigator.onLine || (error && agHatasi(error)) ? (await kvAl('ben')) ?? null : null;
      }
      try {
        const k = await al(sb.from('kullanicilar').select('id,ad,firma,eposta,rol').eq('id', session.user.id).abortSignal(AbortSignal.timeout(8000)).maybeSingle());
        if (!k) return { id: session.user.id, ad: session.user.email, rol: 'bekliyor' };
        await kvYaz('ben', k);
        return k;
      } catch (e) {
        const b = await kvAl('ben');
        if (b?.id === session.user.id && agHatasi(e)) return b;
        throw e;
      }
    },
    giris: (eposta, password) => al(sb.auth.signInWithPassword({ email: eposta, password })),
    async kayit(ad, eposta, password) {
      const d = await al(sb.auth.signUp({ email: eposta, password, options: { data: { ad } } }));
      return !!d.session;               // false: e-posta onayı bekleniyor
    },
    // E-postasız kayıt: kişi bu tarayıcıda tanınır, yönetici yetki verene kadar hiçbir şey göremez.
    kaydol: (ad, firma) => al(sb.auth.signInAnonymously({ options: { data: { ad, firma } } })),
    async cikis() {
      await sb.auth.signOut({ scope: 'local' });
      for (const k of await kvAnahtarlar()) if (!k.startsWith('kuyruk:')) await kvSil(k);
    },
    // eski: telefonda duran { pdfler, kapilar, cekildi }. Tam kopya varsa yalnızca değişenler iner.
    async cek(eski, ilerle) {
      const idler = (await sabirli(s => al(sb.from('pdfler').select('id').order('id').abortSignal(s)))).map(x => x.id);
      const eksik = idler.filter(id => !eski.pdfler.some(p => p.id === id));
      const yeni = eksik.length ? await sabirli(s => al(sb.from('pdfler').select('*').in('id', eksik).abortSignal(s))) : [];
      const pdfler = idler.map(id => yeni.find(p => p.id === id) ?? eski.pdfler.find(p => p.id === id)).filter(Boolean);
      const adet = () => sabirli(async s => {
        const { count, error, status } = await sb.from('kapilar').select('id', { count: 'exact', head: true }).abortSignal(s);
        if (error) throw Object.assign(new Error(error.message || 'network'), { status }); return count;
      });
      if (eski.cekildi) {
        const m = new Map(eski.kapilar.map(k => [k.id, k])); let cekildi = eski.cekildi;
        // Son çekimden 10 sn geriden başla: aynı anda yazılan kayıtlar kaçmasın.
        for (const k of await parcaliCek({ satir: [] }, new Date(new Date(cekildi) - 10000).toISOString())) { m.set(k.id, k); if (k.guncellendi > cekildi) cekildi = k.guncellendi; }
        if (m.size === await adet()) return { pdfler, kapilar: [...m.values()], cekildi };
      }
      // İlk açılış veya silinen kapı var: baştan, kaldığı yerden sürerek.
      let p = await kvAl('parca');
      if (!p || p.zaman < Date.now() - 6e5) {
        const son = await sabirli(s => al(sb.from('kapilar').select('guncellendi').order('guncellendi', { ascending: false }).limit(1).abortSignal(s)));
        p = { satir: [], son: '', zaman: Date.now(), cekildi: son[0]?.guncellendi ?? '' };
      }
      const toplam = await adet();
      ilerle?.({ pdfler, kapilar: p.satir, toplam });
      const kapilar = await parcaliCek(p, '', async p => { await kvYaz('parca', p); ilerle?.({ pdfler, kapilar: p.satir, toplam }); });
      await kvSil('parca');
      return { pdfler, kapilar, cekildi: p.cekildi };
    },
    isaretGonder: k => al(sb.rpc('isaretle', {
      p_id: k.id, p_kapi: k.kapi_id, p_durum: k.durum, p_montajci: k.montajci, p_montaj_tarihi: k.montaj_tarihi, p_firma: k.firma, p_not: k.notu, p_zaman: k.zaman }).abortSignal(AbortSignal.timeout(10000))),
    async pdfYukle(pdf, dosya, liste) {
      const yol = pdf.id + '.pdf';
      await al(sb.storage.from('pdfler').upload(yol, dosya, { contentType: 'application/pdf' }));
      try {
        await al(sb.from('pdfler').insert({ ...pdf, yol }));
        if (liste.length) await al(sb.rpc('kapi_ekle', { p_bina: pdf.bina, p_liste: liste }));
      } catch (e) {
        await sb.rpc('pdf_sil', { p_pdf: pdf.id });
        await sb.storage.from('pdfler').remove([yol]);
        throw e;
      }
    },
    // Akış 12 sn durursa bırakır; yoksa kesilen bağlantıda sonsuza kadar beklerdi.
    async pdfIndir(pdf, ilerle) {
      const { data: { session } } = await sb.auth.getSession(), kes = new AbortController();
      let t; const kur = () => { clearTimeout(t); t = setTimeout(() => kes.abort(), 12000); };
      try {
        kur();
        const r = await fetch(`${SUPABASE_URL}/storage/v1/object/pdfler/${pdf.yol}`, { signal: kes.signal, headers: { apikey: SUPABASE_ANAHTAR, authorization: 'Bearer ' + session?.access_token } });
        if (!r.ok) throw Object.assign(new Error('PDF alınamadı'), { status: r.status });
        const boy = +r.headers.get('content-length') || 0, c = []; let n = 0;
        for (const o = r.body.getReader(); ;) { const { done, value } = await o.read(); if (done) break; kur(); c.push(value); n += value.length; ilerle?.(n, boy); }
        return new Blob(c, { type: 'application/pdf' });
      } catch (e) { throw kes.signal.aborted ? Object.assign(new Error('timeout'), { kesildi: true }) : e; }
      finally { clearTimeout(t); }
    },
    async pdfSil(pdf) {
      await al(sb.rpc('pdf_sil', { p_pdf: pdf.id }));
      await al(sb.storage.from('pdfler').remove([pdf.yol]));
    },
    kapiEkle: (bina, kapi) => al(sb.rpc('kapi_ekle', { p_bina: bina, p_liste: [kapi] })),
    kapiSil: id => al(sb.from('kapilar').delete().eq('id', id)),
    gecmis: id => al(sb.from('isaretler').select('*').eq('kapi_id', id).order('zaman', { ascending: false }).limit(20)),
    yorumGonder: k => al(sb.rpc('yorum_yaz', { p_id: k.id, p_kapi: k.kapi_id, p_metin: k.metin, p_zaman: k.zaman }).abortSignal(AbortSignal.timeout(10000))),
    // kapi yoksa bütün yorumlar
    yorumlar: kapi => sabirli(s => { let q = sb.from('yorumlar').select('id,kapi_id,metin,kullanici_ad,zaman,kapandi'); if (kapi) q = q.eq('kapi_id', kapi); return al(q.order('zaman', { ascending: false }).limit(kapi ? 30 : 200).abortSignal(s)); }),
    yorumKapat: id => al(sb.rpc('yorum_kapat', { p_id: id }).abortSignal(AbortSignal.timeout(10000))),
    kullanicilar: () => al(sb.from('kullanicilar').select('*').order('kayit_zamani')),
    bekleyen: async () => (await al(sb.from('kullanicilar').select('id').eq('rol', 'bekliyor'))).length,
    rolVer: (id, rol) => al(sb.from('kullanicilar').update({ rol }).eq('id', id)),
  };
}

/* ---- deneme modu: her şey bu tarayıcıda ---- */
function yerelDepo() {
  const oku = async k => (await kvAl('yerel:' + k)) ?? [];
  const yaz = (k, v) => kvYaz('yerel:' + k, v);
  const ben = { id: 'yerel', ad: 'Deneme', rol: 'yonetici' };
  async function kapiEkle(bina, gelen) {
    const kapilar = await oku('kapilar');
    for (const x of [].concat(gelen)) {
      const k = kapilar.find(y => y.bina === bina && y.ad === x.ad);
      const guncellendi = new Date().toISOString();
      if (!k) kapilar.push({ id: crypto.randomUUID(), bina, olcu: '', tedarik: '', durum: 'yok', firma: '', montajci: '', montaj_tarihi: null, notu: '',
        isaretleyen: '', isaret_zamani: null, ...x, guncellendi });
      else Object.assign(k, { tip: x.tip, olcu: x.olcu || k.olcu, tedarik: x.tedarik || k.tedarik,
        yerler: [...k.yerler, ...x.yerler],
        durum: !k.isaret_zamani && x.durum && x.durum !== 'yok' ? x.durum : k.durum, guncellendi });
    }
    await yaz('kapilar', kapilar);
  }
  return {
    ortak: false,
    oturum: async () => ben,
    cek: async () => ({ pdfler: await oku('pdfler'), kapilar: await oku('kapilar') }),
    async isaretGonder(k) {
      const kapilar = await oku('kapilar'), g = await oku('gecmis');
      const kapi = kapilar.find(x => x.id === k.kapi_id);
      if (!kapi || g.some(x => x.id === k.id)) return;
      g.unshift({ ...k, kullanici_ad: ben.ad });
      Object.assign(kapi, { durum: k.durum, firma: k.firma, montajci: k.montajci, montaj_tarihi: k.montaj_tarihi, notu: k.notu, isaretleyen: ben.ad,
        isaret_zamani: k.zaman, guncellendi: new Date().toISOString() });
      await yaz('kapilar', kapilar); await yaz('gecmis', g);
    },
    async yorumGonder(k) {
      const y = await oku('yorumlar'), kapilar = await oku('kapilar'), kapi = kapilar.find(x => x.id === k.kapi_id);
      if (!kapi || y.some(x => x.id === k.id)) return;
      y.unshift({ id: k.id, kapi_id: k.kapi_id, metin: k.metin, kullanici_ad: ben.ad, zaman: k.zaman, kapandi: null }); kapi.yorum = (kapi.yorum ?? 0) + 1;
      await yaz('yorumlar', y); await yaz('kapilar', kapilar);
    },
    yorumlar: async kapi => (await oku('yorumlar')).filter(y => !kapi || y.kapi_id === kapi),
    async yorumKapat(id) {
      const l = await oku('yorumlar'), y = l.find(x => x.id === id), kapilar = await oku('kapilar'), kapi = kapilar.find(x => x.id === y?.kapi_id);
      if (!y || y.kapandi) return;
      y.kapandi = new Date().toISOString(); if (kapi) kapi.yorum = Math.max(0, kapi.yorum - 1);
      await yaz('yorumlar', l); await yaz('kapilar', kapilar);
    },
    async pdfYukle(pdf, dosya, liste) {
      await kvYaz('pdf:' + pdf.id, dosya);
      await yaz('pdfler', [...await oku('pdfler'), { ...pdf, yol: pdf.id + '.pdf', yukleme_zamani: new Date().toISOString() }]);
      await kapiEkle(pdf.bina, liste);
    },
    pdfIndir: () => { throw new Error('PDF bu tarayıcıda bulunamadı'); },
    async pdfSil(pdf) {
      await yaz('pdfler', (await oku('pdfler')).filter(p => p.id !== pdf.id));
      const kapilar = await oku('kapilar');
      for (const k of kapilar) k.yerler = k.yerler.filter(y => y.pdf !== pdf.id);
      await yaz('kapilar', kapilar.filter(k => k.bina !== pdf.bina || k.yerler.length || k.isaret_zamani));
      await kvSil('pdf:' + pdf.id);
    },
    kapiEkle,
    kapiSil: async id => yaz('kapilar', (await oku('kapilar')).filter(k => k.id !== id)),
    gecmis: async id => (await oku('gecmis')).filter(k => k.kapi_id === id).slice(0, 20),
  };
}

export const depo = SUPABASE_URL ? supabaseDepo() : yerelDepo();
