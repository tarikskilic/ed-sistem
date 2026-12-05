import { useState, useEffect, useRef } from 'react';
import { ChevronDown, ChevronUp, CheckCircle, Loader, BookOpen, Wrench, Trophy, Send, X } from 'lucide-react';
import api from '../api/client';
import toast from 'react-hot-toast';

function durumRenk(durum) {
  if (durum === 'tamamlandi') return { bg: 'bg-green-50 border-green-200', dot: 'bg-[#0F6E56]', text: 'text-[#0F6E56]' };
  if (durum === 'devam') return { bg: 'bg-blue-50 border-blue-200', dot: 'bg-[#185FA5]', text: 'text-[#185FA5]' };
  return { bg: 'bg-gray-50 border-gray-200', dot: 'bg-gray-300', text: 'text-gray-500' };
}

function MetinParagraflari({ metin, className = '' }) {
  if (!metin) return null;
  return (
    <div className={`space-y-2 ${className}`}>
      {String(metin).split(/\n{2,}/).map((paragraf, i) => (
        <p key={i} className="whitespace-pre-wrap leading-6">{paragraf}</p>
      ))}
    </div>
  );
}

const KOD_TOKEN_REGEX = /(\/\/.*|\/\*.*?\*\/|#(?!include\b).*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#include\b|\b(?:def|return|for|in|if|else|elif|while|switch|case|break|default|typedef|struct|enum|const|static|void|int|float|char|uint8_t|uint16_t|uint32_t|int16_t|include|import|from|as)\b|\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?[fFuUlL]*\b|\b[A-Za-z_]\w*(?=\s*\())/g;

function kodTokenClass(token) {
  if (token.startsWith('//') || token.startsWith('/*') || (token.startsWith('#') && token !== '#include')) {
    return 'text-slate-500';
  }
  if (token.startsWith('"') || token.startsWith("'")) return 'text-emerald-300';
  if (token === '#include') return 'text-fuchsia-300';
  if (/^\d/.test(token)) return 'text-amber-300';
  if (/^(def|return|for|in|if|else|elif|while|switch|case|break|default|typedef|struct|enum|const|static|void|int|float|char|uint8_t|uint16_t|uint32_t|int16_t|include|import|from|as)$/.test(token)) {
    return 'text-sky-300';
  }
  return 'text-violet-300';
}

function KodRenklendir({ kod }) {
  if (!kod) return null;
  const satirlar = String(kod).split('\n');

  return satirlar.map((satir, satirIndex) => {
    const parcalar = [];
    let son = 0;
    let eslesme;
    KOD_TOKEN_REGEX.lastIndex = 0;

    while ((eslesme = KOD_TOKEN_REGEX.exec(satir)) !== null) {
      if (eslesme.index > son) parcalar.push(satir.slice(son, eslesme.index));
      const token = eslesme[0];
      parcalar.push(
        <span key={`${satirIndex}-${eslesme.index}`} className={kodTokenClass(token)}>
          {token}
        </span>
      );
      son = eslesme.index + token.length;
    }

    if (son < satir.length) parcalar.push(satir.slice(son));

    return (
      <span key={satirIndex}>
        {parcalar}
        {satirIndex < satirlar.length - 1 ? '\n' : ''}
      </span>
    );
  });
}

function KodBlok({ kod }) {
  if (!kod) return null;
  return (
    <pre className="overflow-x-auto rounded-lg border border-white/10 bg-[#070B12] p-4 text-[12px] leading-6 text-cyan-50 shadow-inner md:text-[13px]">
      <code><KodRenklendir kod={kod} /></code>
    </pre>
  );
}

function CiktiBlok({ cikti }) {
  if (!cikti) return null;
  return (
    <pre className="overflow-x-auto rounded-lg border border-emerald-400/20 bg-emerald-500/10 p-3 text-[12px] leading-5 text-emerald-100">
      <code>{cikti}</code>
    </pre>
  );
}

function EgzersizKart({ egzersiz, index }) {
  if (typeof egzersiz === 'string') {
    return (
      <div className="flex gap-2 rounded-lg border border-amber-300/15 bg-black/20 p-3 text-sm leading-6 text-amber-100/90">
        <span className="text-amber-300">{index + 1}.</span>
        <span>{egzersiz}</span>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-lg border border-white/10 bg-black/20 p-3">
      {egzersiz.soru && (
        <div className="text-sm font-semibold leading-6 text-amber-100">{egzersiz.soru}</div>
      )}
      <KodBlok kod={egzersiz.kod} />
      <CiktiBlok cikti={egzersiz.cikti} />
    </div>
  );
}

function KonuKart({ konu, varsayilanAcik = false }) {
  const [acik, setAcik] = useState(varsayilanAcik);
  const renk = durumRenk(konu.durum);
  const durumSinifi = konu.durum === 'tamamlandi'
    ? 'border-emerald-400/30 bg-emerald-500/10'
    : konu.durum === 'devam'
      ? 'border-blue-400/30 bg-blue-500/10'
      : 'border-white/10 bg-white/[0.035]';

  return (
    <div className={`overflow-hidden rounded-xl border ${durumSinifi}`}>
      {/* Başlık satırı */}
      <button
        className="w-full flex items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.04]"
        onClick={() => setAcik(!acik)}
      >
        <div className={`w-2.5 h-2.5 rounded-full shrink-0 ${renk.dot}`} />
        <div className="flex-1 min-w-0">
          <span className="text-sm font-semibold text-gray-100">{konu.numara} {konu.baslik}</span>
          {konu.sure && <span className="ml-2 text-xs text-gray-400">· {konu.sure}</span>}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {konu.durum === 'tamamlandi' && <CheckCircle size={16} className="text-[#0F6E56]" />}
          {konu.durum === 'devam' && <Loader size={16} className="text-[#185FA5] animate-spin" />}
          {acik ? <ChevronUp size={16} className="text-gray-400" /> : <ChevronDown size={16} className="text-gray-400" />}
        </div>
      </button>

      {/* İçerik */}
      {acik && (
        <div className="space-y-4 border-t border-white/10 px-4 pb-4 pt-4">
          {konu.kavram && (
            <div className="rounded-lg border border-cyan-300/15 bg-cyan-500/10 p-3 text-sm text-cyan-50/90">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-cyan-200">Kavram</div>
              <MetinParagraflari metin={konu.kavram} />
            </div>
          )}

          {/* Ön bilgi */}
          {konu.on_bilgi && (
            <div className="rounded-lg border border-amber-300/25 bg-amber-400/10 p-3">
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-amber-200">
                <BookOpen size={14} />
                {konu.on_bilgi.baslik}
              </div>
              <div className="space-y-3">
                {konu.on_bilgi.egzersizler?.map((e, i) => <EgzersizKart key={i} egzersiz={e} index={i} />)}
              </div>
            </div>
          )}

          {/* Kavramlar */}
          {konu.kavramlar?.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">Kavramlar</h4>
              <div className="flex flex-wrap gap-1.5">
                {konu.kavramlar.map((k, i) => (
                  <span key={i} className="badge-blue text-xs">{k}</span>
                ))}
              </div>
            </div>
          )}

          {/* Pratikler */}
          {konu.pratikler?.length > 0 && (
            <div>
              <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
                <Wrench size={12} /> Pratikler
              </div>
              <ul className="divide-y divide-white/10 rounded-lg border border-white/10 bg-black/10">
                {konu.pratikler.map((p, i) => (
                  <li key={i} className="flex gap-2 px-3 py-2 text-sm leading-6 text-gray-200">
                    <span className="shrink-0 text-emerald-300">›</span>{p}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {konu.videolar?.length > 0 && (
            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">Kaynak / Video</div>
              <ul className="space-y-1">
                {konu.videolar.map((v, i) => (
                  <li key={i} className="flex gap-2 text-sm leading-6 text-gray-300">
                    <span className="shrink-0 text-cyan-300">·</span>{v}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Milestone */}
          {konu.milestone && (
            <div className="rounded-lg border border-emerald-400/20 bg-emerald-500/10 p-3">
              <p className="flex items-start gap-2 text-sm font-medium leading-6 text-emerald-100">
                <Trophy size={14} className="mt-1 shrink-0" />
                {konu.milestone}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function FazIframe({ src }) {
  const ifrRef = useRef(null);
  const [h, setH] = useState(500);
  const [yuklenemedi, setYuklenemedi] = useState(false);
  const [kontrolEdiliyor, setKontrolEdiliyor] = useState(true);

  useEffect(() => {
    setYuklenemedi(false);
    setKontrolEdiliyor(true);
    fetch(src, { method: 'HEAD' })
      .then((res) => setYuklenemedi(!res.ok))
      .catch(() => setYuklenemedi(true))
      .finally(() => setKontrolEdiliyor(false));
  }, [src]);

  useEffect(() => {
    function onMsg(e) {
      if (e.source === ifrRef.current?.contentWindow && e.data?.type === 'h') {
        setH(e.data.v + 16);
      }
    }
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  if (kontrolEdiliyor) {
    return (
      <div className="flex items-center justify-center py-10 bg-gray-50 border-b border-gray-100">
        <div className="w-6 h-6 border-2 border-[#185FA5] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (yuklenemedi) {
    return (
      <div className="px-6 py-8 text-center bg-amber-50 border-b border-amber-100">
        <p className="font-medium text-amber-900">Öğrenme içeriği yüklenemedi</p>
        <p className="text-sm text-amber-700 mt-1">Bu fazın HTML materyali henüz hazırlanmamış veya taşınmış olabilir.</p>
      </div>
    );
  }

  return (
    <iframe
      ref={ifrRef}
      src={src}
      style={{ width: '100%', height: h, border: 'none', display: 'block' }}
      title="Öğrenme içeriği"
    />
  );
}

function KonuIlerlemeSatiri({ konu, faz, onGuncelle }) {
  const [yukleniyor, setYukleniyor] = useState(false);
  const [yardimYukleniyor, setYardimYukleniyor] = useState(false);
  const [yardimFormuAcik, setYardimFormuAcik] = useState(false);
  const [yardimAciklama, setYardimAciklama] = useState('');
  const [talepGonderildi, setTalepGonderildi] = useState(false);
  const renk = durumRenk(konu.durum);

  async function durumDegistir(yeniDurum) {
    setYukleniyor(true);
    try {
      await api.post(`/harita/konu/${konu.id}/tamamla`, { durum: yeniDurum, harita_dosya: konu.harita_dosya });
      onGuncelle(konu.id, yeniDurum, konu.harita_dosya);
      if (yeniDurum === 'tamamlandi') toast.success(`"${konu.baslik}" tamamlandı!`);
    } catch {
      toast.error('Güncelleme başarısız');
    } finally {
      setYukleniyor(false);
    }
  }

  async function yardimIste(e) {
    e.preventDefault();
    if (!yardimAciklama.trim()) {
      toast.error('Nerede takıldığını kısaca yaz');
      return;
    }
    setYardimYukleniyor(true);
    try {
      await api.post('/yardim', {
        konu_id: konu.id,
        konu_baslik: `${konu.numara} ${konu.baslik}`,
        faz_baslik: `${faz.numara}. Faz: ${faz.baslik}`,
        aciklama: yardimAciklama,
      });
      toast.success('Yardım talebi gönderildi');
      setYardimAciklama('');
      setYardimFormuAcik(false);
      setTalepGonderildi(true);
    } catch (err) {
      // 409: bu konu için zaten açık talep var — formu kapat, butonu işaretle.
      if (err.response?.status === 409) {
        toast(err.response.data?.hata || 'Bu konu için zaten açık talebin var', { icon: 'ℹ️' });
        setYardimFormuAcik(false);
        setTalepGonderildi(true);
      } else {
        toast.error(err.response?.data?.hata || 'Yardım talebi oluşturulamadı');
      }
    } finally {
      setYardimYukleniyor(false);
    }
  }

  return (
    <div className={`rounded-lg border px-3 py-2 ${renk.bg}`}>
      <div className="flex items-center gap-3">
        <div className={`w-2.5 h-2.5 rounded-full shrink-0 ${renk.dot}`} />
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium text-gray-800 truncate">
            {konu.numara} {konu.baslik}
          </div>
          {konu.sure && <div className="text-xs text-gray-400">{konu.sure}</div>}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {konu.durum !== 'devam' && konu.durum !== 'tamamlandi' && (
            <button
              disabled={yukleniyor}
              onClick={() => durumDegistir('devam')}
              className="btn-outline text-xs px-2 py-1"
            >
              Başladım
            </button>
          )}
          {konu.durum !== 'tamamlandi' && (
            <button
              disabled={yukleniyor}
              onClick={() => durumDegistir('tamamlandi')}
              className="btn-success text-xs px-2 py-1"
            >
              {yukleniyor ? (
                <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <><CheckCircle size={14} /> Tamamladım</>
              )}
            </button>
          )}
          {konu.durum !== 'tamamlandi' && (
            <button
              disabled={yardimYukleniyor || talepGonderildi}
              onClick={() => setYardimFormuAcik((acik) => !acik)}
              className={talepGonderildi ? 'btn-ghost text-xs px-2 py-1 text-amber-300' : 'btn-danger text-xs px-2 py-1'}
            >
              {talepGonderildi ? 'Yardım istendi' : 'Takıldım'}
            </button>
          )}
          {konu.durum === 'tamamlandi' && (
            <>
              <CheckCircle size={17} className="text-[#0F6E56]" />
              <button
                disabled={yukleniyor}
                onClick={() => durumDegistir('bekliyor')}
                className="btn-ghost text-xs px-2 py-1"
              >
                Geri Al
              </button>
            </>
          )}
        </div>
      </div>
      {yardimFormuAcik && konu.durum !== 'tamamlandi' && (
        <form onSubmit={yardimIste} className="mt-3 rounded-lg border border-white/10 bg-white/[0.045] p-3 shadow-sm">
          <div className="mb-2 flex items-start justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-gray-100">Yardım açıklaması</div>
              <p className="text-xs text-gray-400 mt-0.5">Nerede takıldığını kısaca yazarsan ekip daha hızlı yardım eder.</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setYardimFormuAcik(false);
                setYardimAciklama('');
              }}
              className="rounded-lg p-1.5 text-gray-500 hover:bg-white/10 hover:text-gray-200"
              aria-label="Yardım açıklamasını kapat"
            >
              <X size={15} />
            </button>
          </div>
          <textarea
            value={yardimAciklama}
            onChange={(e) => setYardimAciklama(e.target.value)}
            maxLength={500}
            rows={3}
            className="form-input resize-none border-white/10 bg-black/20 text-gray-100 placeholder:text-gray-500 focus:ring-[#10B981]/30 focus:border-[#10B981]/50"
            placeholder="Örnek: Kurulumda hata alıyorum, spektrum okuma kısmında takıldım..."
          />
          <div className="mt-2 flex items-center justify-between gap-3">
            <span className="text-xs text-gray-400">{500 - yardimAciklama.length}</span>
            <button type="submit" disabled={yardimYukleniyor || !yardimAciklama.trim()} className="btn-danger text-xs">
              {yardimYukleniyor ? (
                <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <><Send size={14} /> Yardım talebi gönder</>
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function FazIlerlemePanel({ faz, onKonuGuncelle }) {
  const [topluYukleniyor, setTopluYukleniyor] = useState(false);
  const hepsiTamam = faz.konular.every((k) => k.durum === 'tamamlandi');

  async function fazDurumuDegistir(yeniDurum) {
    setTopluYukleniyor(true);
    try {
      const hedefKonular = yeniDurum === 'tamamlandi'
        ? faz.konular.filter((k) => k.durum !== 'tamamlandi')
        : faz.konular.filter((k) => k.durum === 'tamamlandi');

      await Promise.all(
        hedefKonular.map((konu) =>
          api.post(`/harita/konu/${konu.id}/tamamla`, { durum: yeniDurum, harita_dosya: konu.harita_dosya })
        )
      );

      hedefKonular.forEach((konu) => onKonuGuncelle(konu.id, yeniDurum, konu.harita_dosya));
      toast.success(yeniDurum === 'tamamlandi' ? 'Faz tamamlandı' : 'Faz durumu geri alındı');
    } catch {
      toast.error('Faz güncellenemedi');
    } finally {
      setTopluYukleniyor(false);
    }
  }

  return (
    <div className="harita-progress px-4 pb-4 pt-3 border-t border-gray-100 bg-gray-50/60">
      <div className="flex items-center justify-between gap-3 mb-3">
        <div>
          <div className="text-sm font-semibold text-gray-100">İlerleme</div>
          <div className="text-xs text-gray-400">Alt başlıkları buradan işaretle</div>
        </div>
        <button
          disabled={topluYukleniyor}
          onClick={() => fazDurumuDegistir(hepsiTamam ? 'bekliyor' : 'tamamlandi')}
          className={hepsiTamam ? 'btn-ghost text-xs' : 'btn-success text-xs'}
        >
          {topluYukleniyor ? (
            <span className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin" />
          ) : hepsiTamam ? (
            'Fazı Geri Al'
          ) : (
            <><CheckCircle size={14} /> Fazı Tamamladım</>
          )}
        </button>
      </div>
      <div className="space-y-2">
        {faz.konular.map((konu) => (
          <KonuIlerlemeSatiri
            key={konu.id}
            konu={konu}
            faz={faz}
            onGuncelle={onKonuGuncelle}
          />
        ))}
      </div>
    </div>
  );
}

function FazAccordion({ faz, onKonuGuncelle }) {
  const [acik, setAcik] = useState(faz.numara === 1);
  const tamamlanan = faz.konular.filter((k) => k.durum === 'tamamlandi').length;
  const yuzde = faz.konular.length > 0 ? Math.round((tamamlanan / faz.konular.length) * 100) : 0;

  return (
    <>
    {faz.kaynak_ilk_faz && (
      <div className="mt-7 mb-3 flex items-center gap-3 first:mt-0">
        <div className="h-px flex-1 bg-gradient-to-r from-transparent via-white/15 to-white/5" />
        <div className="rounded-full border border-white/10 bg-white/[0.04] px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-gray-300">
          {faz.kaynak_baslik}
        </div>
        <div className="h-px flex-1 bg-gradient-to-l from-transparent via-white/15 to-white/5" />
      </div>
    )}
    <div className="card overflow-hidden">
      <button
        className="w-full flex items-center gap-5 p-5 text-left hover:bg-gray-50 transition-colors"
        onClick={() => setAcik(!acik)}
      >
        <div
          className="w-12 h-12 rounded-xl flex items-center justify-center text-white text-base font-bold shrink-0"
          style={{ backgroundColor: faz.renk }}
        >
          {faz.numara}
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-semibold text-gray-900 text-base">{faz.baslik}</div>
          {faz.kaynak_baslik && (
            <div className="text-xs text-gray-400 mt-1">{faz.kaynak_baslik}</div>
          )}
          <div className="flex items-center gap-3 mt-2">
            <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${yuzde}%`, backgroundColor: faz.renk }}
              />
            </div>
            <span className="text-xs text-gray-400 shrink-0">{tamamlanan}/{faz.konular.length}</span>
          </div>
        </div>
        <div className="text-sm text-gray-400 shrink-0">{faz.sure}</div>
        {acik ? <ChevronUp size={16} className="text-gray-400 shrink-0" /> : <ChevronDown size={16} className="text-gray-400 shrink-0" />}
      </button>

      {acik && (
        <div className="border-t border-gray-100">
          {faz.html_dosya ? (
            <>
              <FazIframe src={faz.html_dosya} />
              <FazIlerlemePanel faz={faz} onKonuGuncelle={onKonuGuncelle} />
            </>
          ) : (
            <>
              <div className="px-4 pb-4 space-y-2 pt-3">
                {faz.konular.map((konu, index) => (
                  <KonuKart
                    key={konu.id}
                    konu={konu}
                    varsayilanAcik={index === 0}
                  />
                ))}
              </div>
              <FazIlerlemePanel faz={faz} onKonuGuncelle={onKonuGuncelle} />
            </>
          )}
        </div>
      )}
    </div>
    </>
  );
}

export default function Harita() {
  const [harita, setHarita] = useState(null);
  const [yukleniyor, setYukleniyor] = useState(true);

  useEffect(() => {
    api.get('/harita')
      .then((res) => setHarita(res.data))
      .catch((err) => {
        if (err.response?.status !== 404) {
          toast.error('Harita yüklenemedi');
        }
        setHarita(null);
      })
      .finally(() => setYukleniyor(false));
  }, []);

  function konuGuncelle(konuId, yeniDurum, haritaDosya) {
    setHarita((prev) => {
      if (!prev) return prev;
      return {
      ...prev,
      fazlar: prev.fazlar.map((faz) => ({
        ...faz,
        konular: faz.konular.map((k) =>
          k.id === konuId && (!haritaDosya || k.harita_dosya === haritaDosya) ? { ...k, durum: yeniDurum } : k
        ),
      })),
      };
    });
  }

  if (yukleniyor) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="w-8 h-8 border-4 border-[#185FA5] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!harita) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <p className="text-gray-500 mb-2">Harita atanmamış</p>
          <p className="text-sm text-gray-400">Admin size bir rol ve harita atayana kadar burada içerik görünmez.</p>
        </div>
      </div>
    );
  }

  const toplamKonu = harita.fazlar.reduce((acc, f) => acc + f.konular.length, 0);
  const tamamlanan = harita.fazlar.reduce((acc, f) => acc + f.konular.filter((k) => k.durum === 'tamamlandi').length, 0);
  const yuzde = toplamKonu > 0 ? Math.round((tamamlanan / toplamKonu) * 100) : 0;

  return (
    <div className="w-full px-6 py-10 lg:px-10 lg:py-12">
      <div className="mx-auto w-full max-w-5xl">
      {/* Üst başlık */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-1">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Benim Haritam</h1>
            <p className="text-gray-500 text-sm mt-1">{harita.rol} — {harita.toplam_faz} Faz</p>
          </div>
          <div className="text-right">
            <div className="text-4xl font-bold text-[#185FA5]">%{yuzde}</div>
            <div className="text-sm text-gray-400">{tamamlanan}/{toplamKonu} konu</div>
          </div>
        </div>
        <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden mt-4">
          <div
            className="h-full bg-[#185FA5] rounded-full transition-all"
            style={{ width: `${yuzde}%` }}
          />
        </div>
      </div>

      {/* Fazlar */}
      <div className="space-y-4">
        {harita.fazlar.map((faz) => (
          <FazAccordion key={faz.id} faz={faz} onKonuGuncelle={konuGuncelle} />
        ))}
      </div>
      </div>
    </div>
  );
}

