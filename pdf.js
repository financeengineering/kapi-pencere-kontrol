// PDF açma, sayfa çizme ve kontrol PDF'lerindeki kapı etiketlerini okuma.
import * as pdfjs from './vendor/pdfjs/pdf.min.mjs';
const kok = new URL('./vendor/pdfjs/', import.meta.url).href;
pdfjs.GlobalWorkerOptions.workerSrc = kok + 'pdf.worker.min.mjs';

export const pdfAc = async blob => pdfjs.getDocument({
  data: await blob.arrayBuffer(), wasmUrl: kok + 'wasm/', cMapUrl: kok + 'cmaps/', cMapPacked: true,
  standardFontDataUrl: kok + 'standard_fonts/', iccUrl: kok + 'iccs/',
}).promise;

// Sayfayı en çok `enCok` piksele sığacak biçimde çizer (telefonlarda canvas sınırı var).
export async function sayfaCiz(sayfa, tuval, enCok = 9e6) {
  const v = sayfa.getViewport({ scale: 1 });
  const olcek = Math.min(4, Math.sqrt(enCok / (v.width * v.height)));
  const vp = sayfa.getViewport({ scale: olcek });
  tuval.width = Math.floor(vp.width); tuval.height = Math.floor(vp.height);
  await sayfa.render({ canvas: tuval, viewport: vp }).promise;
  return olcek;
}

const OLCU = /^\d{3,4}×\d{3,4}$/, AD = /^(?=.*\d)[0-9A-Za-zА-Яа-яЁё][0-9A-Za-zА-Яа-яЁё.\-]{0,14}$/;

// Kontrol PDF'inde bir kapı şöyle durur: numara, altında ölçü, (varsa) işaret kutusu ve S/E harfi.
// Harf genelde sağdadır, yer darsa solda veya üstte. Cephelerin bir kısmında işaret kutusu yoktur.
export function etiketleriBul(ogeler) {
  // Bitişik iki harf tek parça ("S S") gelebilir; ayır.
  ogeler = ogeler.flatMap(i => /^[SE] [SE]$/.test(i.s) ? [{ ...i, s: i.s[0], w: 6.5 }, { ...i, s: i.s[2], x: i.x + i.w - 6.5, w: 6.5 }] : [i]);
  const adaylar = [];
  for (const o of ogeler) {
    if (!OLCU.test(o.s)) continue;
    const ad = ogeler.filter(a => a !== o && Math.abs(a.x - o.x) < 1.5 && o.y - a.y > 6 && o.y - a.y < 14 && AD.test(a.s) && !OLCU.test(a.s))
      .sort((a, b) => Math.abs(a.x - o.x) - Math.abs(b.x - o.x))[0];
    if (!ad) continue;
    const son = Math.max(ad.x + ad.w, o.x + o.w);       // yazının sağ ucu
    let harfler = ogeler.filter(h => /^[SE]$/.test(h.s) && h.y > ad.y - 3 && h.y < o.y + 3)
      .map(h => ({ h, solda: h.x < o.x })).filter(({ h, solda }) => solda ? o.x - h.x < 16 : h.x > son && h.x - son < 30);
    if (!harfler.length) harfler = ogeler.filter(h => /^[SE]$/.test(h.s) && h.x > o.x && h.x < son + 18 && ad.y - h.y > 8 && ad.y - h.y < 22).map(h => ({ h, ustte: true }));
    if (harfler.length) adaylar.push({ o, ad, son, harfler });
  }
  // Yan yana etiketlerde bir harf iki etikete de yakın düşer. Tek adayı olan harfini alır, kalanlar buna göre çözülür.
  const alinan = new Map(); let degisti = true;
  while (degisti) {
    degisti = false;
    for (const e of adaylar) {
      if (e.secim) continue;
      const bos = e.harfler.filter(x => !alinan.has(x.h));
      if (bos.length === 1) { e.secim = bos[0]; alinan.set(bos[0].h, e); degisti = true; }
    }
    if (!degisti) {
      const e = adaylar.find(x => !x.secim && x.harfler.some(y => !alinan.has(y.h)));
      if (e) { e.secim = e.harfler.filter(x => !alinan.has(x.h)).sort((a, b) => a.solda - b.solda)[0]; alinan.set(e.secim.h, e); degisti = true; }
    }
  }
  return adaylar.filter(e => e.secim).map(({ o, ad, son, secim: { h: harf, solda: sol, ustte } }) => {
    const solda = sol || ustte;                         // kutu yazının hemen sağında
    const kutuX = solda ? son + 3 : harf.x - 17, kutuVar = solda ? null : harf.x - son > 14;
    const soru = ogeler.some(q => q.s === '?' && q.x > kutuX - 1 && q.x < kutuX + 14 && q.y > ad.y - 3 && q.y < o.y + 3);
    return { ad: ad.s, olcu: o.s, tedarik: harf.s, soru, kutuX, kutuVar, solda, son, dolguX: ad.x - 2.5,
      x: sol ? harf.x - 3 : ad.x - 4, y: ad.y - 9.8, h: 22.6, sagUc: harf.x + (harf.s === 'S' ? 9 : 8.5) };
  });
}

function renkSay(ctx, olcek, x, y, w, h, kosul) {
  const d = ctx.getImageData(Math.round(x * olcek), Math.round(y * olcek), Math.max(1, Math.round(w * olcek)), Math.max(1, Math.round(h * olcek))).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (kosul(d[i], d[i + 1], d[i + 2])) n++;
  return n / (d.length / 4);
}

// Bütün sayfaları okur. Dönen: { sayfalar:[{no,baslik,w,h}], kapilar:[{ad,tip,olcu,tedarik,durum,yerler}] }
export async function pdfOku(blob, pdfId, ilerleme = () => {}) {
  const belge = await pdfAc(blob), sayfalar = [], kapilar = new Map();
  const tuval = document.createElement('canvas');
  for (let no = 1; no <= belge.numPages; no++) {
    ilerleme(no, belge.numPages);
    const sayfa = await belge.getPage(no), vp = sayfa.getViewport({ scale: 1 });
    const metin = (await sayfa.getTextContent()).items.filter(i => i.str?.trim()).map(i => {
      const [x, y] = vp.convertToViewportPoint(i.transform[4], i.transform[5]);
      return { s: i.str.trim(), x, y, w: i.width, boy: Math.hypot(i.transform[2], i.transform[3]) };
    });
    const etiketler = etiketleriBul(metin);
    const basliklar = metin.filter(m => m.y < 45 && m.boy > 14).sort((a, b) => a.x - b.x).map(m => m.s).join(' ');
    const baslik = basliklar.split('·').slice(1).join('·').trim();
    sayfalar.push({ no, baslik: baslik || `Sayfa ${no}`, w: vp.width, h: vp.height });
    if (etiketler.length) {
      const olcek = await sayfaCiz(sayfa, tuval, 4e6), ctx = tuval.getContext('2d', { willReadFrequently: true });
      for (const e of etiketler) {
        const say = (x, w, k) => renkSay(ctx, olcek, x, e.y + 5, w, 13, k);
        const gen = e.solda ? 10 : 13;                      // solda ise etiketin yeşil çerçevesine taşma
        const yesil = say(e.kutuX, gen, (r, g, b) => g > 100 && r < 90 && b < 80);
        const kirmizi = say(e.kutuX, gen, (r, g, b) => r > 170 && g < 90 && b < 90);
        const kutu = e.soru || (e.kutuVar ?? say(e.kutuX, gen, (r, g, b) => r < 100 && g < 100 && b < 100) > .08);
        const durum = !kutu ? '' : e.soru ? 'yok' : yesil > .04 && yesil > kirmizi ? 'takili' : kirmizi > .04 ? 'degil' : 'yok';
        const krem = say(e.dolguX, 2, (r, g, b) => r > 235 && g > b + 8 && r > g);
        const nane = say(e.dolguX, 2, (r, g, b) => g > r + 5 && g > 200);
        const tip = /^[OО][KК]/i.test(e.ad) || nane > .4 ? 'pencere' : krem > .4 ? 'buyuk' : 'kapi';
        const sag = e.solda ? e.son + (kutu ? 18 : 4) : e.sagUc;
        const yer = { pdf: pdfId, sayfa: no, x: +e.x.toFixed(1), y: +e.y.toFixed(1), w: +(sag - e.x).toFixed(1), h: e.h };
        const k = kapilar.get(e.ad);
        if (!k) kapilar.set(e.ad, { ad: e.ad, tip, olcu: e.olcu, tedarik: e.tedarik, durum, yerler: [yer] });
        else { k.yerler.push(yer); k.durum ||= durum; }     // kat planındaki kutu esas, cephe yalnızca boşsa
      }
    }
    sayfa.cleanup();
  }
  await belge.loadingTask.destroy();
  return { sayfalar, kapilar: [...kapilar.values()].map(k => ({ ...k, durum: k.durum || 'yok' })) };
}
