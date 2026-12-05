import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle, ArrowLeft, BookOpen, ChevronRight, Copy, ExternalLink, Link2,
  Loader2, MessageSquareText, Search, X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/client';
import ForumMarkdown from '../components/ForumMarkdown';
import {
  ForumBenzerSkeleton, ForumDetaySkeleton, ForumKonuListeSkeleton,
} from '../components/ForumSkeleton';
import { goreceliZaman } from '../utils/tarih';

const GRUP_URL = 'https://groups.google.com/g/2026-elektronk-harp-yarimasi';
const TEKNOFEST_URL = 'https://www.teknofest.org/tr/yarismalar/elektronik-harp-yarismasi/';
const ONERILEN_ARAMALAR = ['SDR', 'KTR', 'GNSS', 'frekans', 'TYF', 'takım', 'açık alan'];

const DURUM_FILTRE = [
  { id: '', label: 'Tümü' },
  { id: 'cevapli', label: 'Cevaplı' },
  { id: 'acik', label: 'Açık' },
  { id: 'kismi', label: 'Kısmi' },
];

const DURUM_ROZET = {
  cevapli: { label: 'Cevaplı', cls: 'badge-green' },
  acik: { label: 'Açık', cls: 'badge-amber' },
  kismi: { label: 'Kısmi', cls: 'badge-blue' },
};

const KATEGORI_ETIKET = {
  teknik: 'Teknik',
  ktr: 'KTR / Rapor',
  tyf: 'TYF',
  saha: 'Saha',
  surec: 'Süreç',
};

const KATEGORI_SIRA = ['teknik', 'ktr', 'tyf', 'saha', 'surec'];

function forumTarih(ms) {
  if (!ms) return '—';
  return goreceliZaman(new Date(ms));
}

function parcaParcala(parca = '') {
  const parcalar = String(parca).split(/\[([^\]]*)\]/g);
  return parcalar.map((p, i) =>
    i % 2 === 1 ? (
      <mark key={i} className="rounded bg-[#10B981]/25 px-0.5 text-[#8EF0C7] not-italic">
        {p}
      </mark>
    ) : (
      <span key={i}>{p}</span>
    ),
  );
}

function sonuclariGrupla(sonuclar) {
  const map = new Map();
  for (const s of sonuclar) {
    const mevcut = map.get(s.konu_id);
    if (!mevcut) {
      map.set(s.konu_id, { ...s, parcalar: [s.parca], skor: s.skor });
    } else {
      mevcut.parcalar.push(s.parca);
      if (typeof s.skor === 'number' && s.skor < mevcut.skor) mevcut.skor = s.skor;
    }
  }
  return [...map.values()].sort((a, b) => (a.skor ?? 0) - (b.skor ?? 0));
}

function konulariGrupla(konular) {
  const gruplar = new Map();
  for (const k of konular) {
    const anahtar = k.kategori || 'diger';
    if (!gruplar.has(anahtar)) gruplar.set(anahtar, []);
    gruplar.get(anahtar).push(k);
  }
  const sirali = [...gruplar.entries()].sort((a, b) => {
    const ia = KATEGORI_SIRA.indexOf(a[0]);
    const ib = KATEGORI_SIRA.indexOf(b[0]);
    if (ia === -1 && ib === -1) return a[0].localeCompare(b[0], 'tr');
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  });
  return sirali;
}

function SssModal({ acik, icerik, yukleniyor, onKapat }) {
  useEffect(() => {
    if (!acik) return undefined;
    function esc(e) {
      if (e.key === 'Escape') onKapat();
    }
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [acik, onKapat]);

  if (!acik) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="forum-sss-baslik"
      onClick={onKapat}
    >
      <div
        className="card flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <BookOpen size={18} className="text-[#8EF0C7]" />
            <h2 id="forum-sss-baslik" className="font-semibold text-gray-100">Yarışma SSS özeti</h2>
          </div>
          <button type="button" onClick={onKapat} className="btn-ghost p-2" aria-label="Kapat">
            <X size={18} />
          </button>
        </div>
        <div className="overflow-y-auto px-4 py-4">
          {yukleniyor ? (
            <div className="flex justify-center py-12">
              <Loader2 size={28} className="animate-spin text-[#10B981]" />
            </div>
          ) : (
            <ForumMarkdown source={icerik} />
          )}
        </div>
        <div className="border-t border-white/10 px-4 py-3 text-xs text-gray-500">
          Resmi kaynak:{' '}
          <a href={TEKNOFEST_URL} target="_blank" rel="noreferrer" className="text-[#8EF0C7] hover:underline">
            teknofest.org
          </a>
          {' · '}
          <a href={GRUP_URL} target="_blank" rel="noreferrer" className="text-[#8EF0C7] hover:underline">
            Google Group
          </a>
        </div>
      </div>
    </div>
  );
}

function KonuDurumRozet({ durum }) {
  const d = DURUM_ROZET[durum] || DURUM_ROZET.acik;
  return <span className={`${d.cls} shrink-0`}>{d.label}</span>;
}

function KonuKarti({ konu, secili, onClick, vurgu }) {
  const durum = konu.durum_goster || konu.durum || 'acik';
  return (
    <button
      type="button"
      onClick={onClick}
      className={`card w-full px-4 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]/50 ${
        secili ? 'border-[#10B981]/50 ring-1 ring-[#10B981]/30' : 'hover:border-[#10B981]/35'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-gray-100 line-clamp-2">{konu.baslik}</span>
            <KonuDurumRozet durum={durum} />
          </div>
          <p className="mt-1 text-xs text-gray-500">
            {konu.mesaj_sayisi} mesaj · {forumTarih(konu.son_mesaj_tarihi)}
            {konu.kategori && (
              <> · {KATEGORI_ETIKET[konu.kategori] || konu.kategori}</>
            )}
          </p>
        </div>
        <ChevronRight size={16} className="mt-1 shrink-0 text-gray-500" />
      </div>
      {vurgu?.length > 0 && (
        <div className="mt-2 space-y-1 text-sm text-gray-400">
          {vurgu.slice(0, 2).map((parca, i) => (
            <p key={i} className="line-clamp-2">{parcaParcala(parca)}</p>
          ))}
        </div>
      )}
    </button>
  );
}

function KonuDetay({ konuId, onKapat }) {
  const [yukleniyor, setYukleniyor] = useState(true);
  const [konu, setKonu] = useState(null);
  const [mesajlar, setMesajlar] = useState([]);

  useEffect(() => {
    let aktif = true;
    setYukleniyor(true);
    api.get(`/forum/konular/${konuId}`)
      .then((res) => {
        if (!aktif) return;
        setKonu(res.data.konu);
        setMesajlar(res.data.mesajlar || []);
      })
      .catch(() => {
        if (aktif) toast.error('Konu yüklenemedi');
      })
      .finally(() => {
        if (aktif) setYukleniyor(false);
      });
    return () => { aktif = false; };
  }, [konuId]);

  if (yukleniyor) return <ForumDetaySkeleton />;

  if (!konu) return null;

  const durum = konu.durum || (mesajlar.some((m) => m.in_reply_to) ? 'cevapli' : 'acik');

  return (
    <div className="card p-4 lg:sticky lg:top-6">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-gray-100">{konu.baslik}</h3>
            <KonuDurumRozet durum={durum} />
          </div>
          <p className="mt-1 text-xs text-gray-500">
            {konu.mesaj_sayisi} mesaj · {forumTarih(konu.son_mesaj_tarihi)}
          </p>
        </div>
        <button type="button" onClick={onKapat} className="btn-outline shrink-0 text-xs py-1.5 lg:hidden">
          <ArrowLeft size={14} />
          Geri
        </button>
      </div>
      <div className="space-y-3 max-h-[min(70vh,640px)] overflow-y-auto pr-1">
        {mesajlar.map((m) => (
          <div
            key={m.id}
            className={`rounded-lg border px-3 py-3 text-sm ${
              m.in_reply_to
                ? 'ml-4 border-white/8 bg-white/[0.02]'
                : 'border-[#10B981]/20 bg-[#10B981]/[0.06]'
            }`}
          >
            <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-gray-500">
              <span className="font-medium text-gray-300">{m.gonderen || 'Anonim'}</span>
              {m.in_reply_to && <span className="badge-green">Yanıt</span>}
              <span>·</span>
              <span>{forumTarih(m.tarih)}</span>
            </div>
            <p className="whitespace-pre-wrap text-gray-200 leading-relaxed">{m.govde}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Forum() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlHydrate = useRef(false);

  const [konular, setKonular] = useState([]);
  const [kategoriOzet, setKategoriOzet] = useState([]);
  const [konularYukleniyor, setKonularYukleniyor] = useState(true);
  const [arama, setArama] = useState('');
  const [aramaSonuclari, setAramaSonuclari] = useState([]);
  const [aramaYukleniyor, setAramaYukleniyor] = useState(false);
  const [aramaYapildi, setAramaYapildi] = useState(false);
  const [seciliKonuId, setSeciliKonuId] = useState(null);
  const [seciliBaslik, setSeciliBaslik] = useState('');
  const [durumFiltre, setDurumFiltre] = useState('');
  const [kategoriFiltre, setKategoriFiltre] = useState('');
  const [sssAcik, setSssAcik] = useState(false);
  const [sssIcerik, setSssIcerik] = useState('');
  const [sssYukleniyor, setSssYukleniyor] = useState(false);
  const aramaZamanlayici = useRef(null);

  const gruplanmisSonuclar = useMemo(
    () => sonuclariGrupla(aramaSonuclari),
    [aramaSonuclari],
  );

  const konuGruplari = useMemo(() => konulariGrupla(konular), [konular]);

  const urlParams = useMemo(() => {
    const p = new URLSearchParams();
    const q = arama.trim();
    if (q.length >= 2) p.set('q', q);
    if (seciliKonuId) p.set('konu', String(seciliKonuId));
    if (durumFiltre) p.set('durum', durumFiltre);
    if (kategoriFiltre) p.set('kategori', kategoriFiltre);
    return p;
  }, [arama, seciliKonuId, durumFiltre, kategoriFiltre]);

  useEffect(() => {
    if (urlHydrate.current) return;
    setArama(searchParams.get('q') || '');
    const konu = searchParams.get('konu');
    if (konu && Number.isFinite(Number(konu))) setSeciliKonuId(Number(konu));
    setDurumFiltre(searchParams.get('durum') || '');
    setKategoriFiltre(searchParams.get('kategori') || '');
    urlHydrate.current = true;
  }, [searchParams]);

  useEffect(() => {
    if (!urlHydrate.current) return;
    setSearchParams(urlParams, { replace: true });
  }, [urlParams, setSearchParams]);

  const konulariYukle = useCallback(() => {
    setKonularYukleniyor(true);
    const params = { limit: 80 };
    if (durumFiltre) params.durum = durumFiltre;
    if (kategoriFiltre) params.kategori = kategoriFiltre;
    api.get('/forum/konular', { params })
      .then((res) => setKonular(res.data.konular || []))
      .catch(() => {
        toast.error('Forum konuları yüklenemedi');
        setKonular([]);
      })
      .finally(() => setKonularYukleniyor(false));
  }, [durumFiltre, kategoriFiltre]);

  useEffect(() => {
    konulariYukle();
  }, [konulariYukle]);

  useEffect(() => {
    api.get('/forum/kategoriler')
      .then((res) => setKategoriOzet(res.data.kategoriler || []))
      .catch(() => setKategoriOzet([]));
  }, []);

  useEffect(() => {
    const q = arama.trim();
    if (aramaZamanlayici.current) clearTimeout(aramaZamanlayici.current);

    if (q.length < 2) {
      setAramaSonuclari([]);
      setAramaYapildi(false);
      setAramaYukleniyor(false);
      return;
    }

    setAramaYukleniyor(true);
    aramaZamanlayici.current = setTimeout(() => {
      api.get('/forum/ara', { params: { q, limit: 40 } })
        .then((res) => {
          setAramaSonuclari(res.data.sonuclar || []);
          setAramaYapildi(true);
        })
        .catch((err) => {
          const mesaj = err.response?.status === 400
            ? 'En az 2 karakter gir'
            : 'Arama yapılamadı';
          toast.error(mesaj);
          setAramaSonuclari([]);
        })
        .finally(() => setAramaYukleniyor(false));
    }, 320);

    return () => {
      if (aramaZamanlayici.current) clearTimeout(aramaZamanlayici.current);
    };
  }, [arama]);

  useEffect(() => {
    if (!seciliKonuId || seciliBaslik) return;
    const k = konular.find((x) => x.id === seciliKonuId);
    if (k) setSeciliBaslik(k.baslik);
  }, [seciliKonuId, seciliBaslik, konular]);

  async function sssAc() {
    setSssAcik(true);
    if (sssIcerik) return;
    setSssYukleniyor(true);
    try {
      const res = await api.get('/forum/sss');
      setSssIcerik(res.data.icerik || '');
    } catch {
      toast.error('SSS yüklenemedi');
      setSssAcik(false);
    } finally {
      setSssYukleniyor(false);
    }
  }

  function urlGuncelle(patch) {
    if (patch.q !== undefined) setArama(patch.q);
    if (patch.konu !== undefined) {
      setSeciliKonuId(patch.konu);
      if (!patch.konu) setSeciliBaslik('');
    }
    if (patch.durum !== undefined) {
      setDurumFiltre(patch.durum);
      setSeciliKonuId(null);
      setSeciliBaslik('');
    }
    if (patch.kategori !== undefined) {
      setKategoriFiltre(patch.kategori);
      setSeciliKonuId(null);
      setSeciliBaslik('');
    }
  }

  function konuAc(id, baslik = '') {
    setSeciliKonuId(id);
    setSeciliBaslik(baslik);
  }

  function geriDon() {
    setSeciliKonuId(null);
    setSeciliBaslik('');
  }

  async function linkKopyala() {
    const url = `${window.location.origin}/forum?${urlParams.toString()}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Bağlantı kopyalandı');
    } catch {
      toast.error('Bağlantı kopyalanamadı');
    }
  }

  const aramaMetni = arama.trim();
  const aramaAktif = aramaMetni.length >= 2;
  const aramaKisa = aramaMetni.length > 0 && aramaMetni.length < 2;

  const solKolonGizleMobil = seciliKonuId ? 'hidden lg:block' : '';

  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-6">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-100">
            <MessageSquareText size={26} className="text-[#10B981]" />
            Forum arşivi
          </h1>
          <p className="mt-1 text-sm text-gray-400">
            Google Group konuşmalarında ara — resmi cevaplar için gruba ve teknofest.org&apos;a bakın.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <button type="button" onClick={linkKopyala} className="btn-outline" title="Sayfayı paylaş">
            <Link2 size={16} />
            Paylaş
          </button>
          <button type="button" onClick={sssAc} className="btn-outline">
            <BookOpen size={16} />
            SSS
          </button>
          <a href={TEKNOFEST_URL} target="_blank" rel="noreferrer" className="btn-outline">
            <ExternalLink size={16} />
            Teknofest
          </a>
        </div>
      </div>

      <div
        className="mb-6 flex gap-3 rounded-xl border border-amber-400/20 bg-amber-400/10 px-4 py-3 text-sm text-amber-100/90"
        role="note"
      >
        <AlertCircle size={18} className="shrink-0 text-amber-300 mt-0.5" />
        <p>
          Bu sayfa <strong className="font-medium">ekip içi arşiv özeti</strong>dir; resmi yarışma cevabı değildir.
        </p>
      </div>

      <div className="lg:grid lg:grid-cols-5 lg:gap-6 lg:items-start">
        <div className={`lg:col-span-2 space-y-6 ${solKolonGizleMobil}`}>
          <div className="card p-4">
            <label htmlFor="forum-ara" className="form-label text-gray-300">
              Sorunu yaz — benzer forum cevapları
            </label>
            <div className="relative">
              <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                id="forum-ara"
                type="search"
                value={arama}
                onChange={(e) => urlGuncelle({ q: e.target.value, konu: null })}
                placeholder="Örn. SDR, KTR tarihi…"
                className="form-input pl-10"
                autoComplete="off"
              />
              {arama && !aramaYukleniyor && (
                <button
                  type="button"
                  onClick={() => urlGuncelle({ q: '', konu: null })}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-gray-500 hover:bg-white/10"
                  aria-label="Aramayı temizle"
                >
                  <X size={16} />
                </button>
              )}
              {aramaYukleniyor && (
                <Loader2 size={18} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-[#10B981]" />
              )}
            </div>
            {aramaKisa && (
              <p className="mt-2 text-xs text-gray-500">Aramak için en az 2 karakter yaz.</p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {ONERILEN_ARAMALAR.map((o) => (
                <button
                  key={o}
                  type="button"
                  onClick={() => urlGuncelle({ q: o, konu: null })}
                  className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-gray-400 transition hover:border-[#10B981]/30 hover:text-[#8EF0C7]"
                >
                  {o}
                </button>
              ))}
            </div>
          </div>

          <div className="card p-3 space-y-3">
            <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Filtreler</p>
            <div className="flex flex-wrap gap-2">
              {DURUM_FILTRE.map((d) => (
                <button
                  key={d.id || 'tumu'}
                  type="button"
                  onClick={() => urlGuncelle({ durum: d.id, konu: null })}
                  className={`rounded-full px-3 py-1 text-xs transition ${
                    durumFiltre === d.id
                      ? 'bg-[#10B981]/20 text-[#8EF0C7] border border-[#10B981]/40'
                      : 'border border-white/10 text-gray-400 hover:text-gray-200'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
            {kategoriOzet.length > 0 && (
              <div className="flex flex-wrap gap-2 border-t border-white/10 pt-3">
                <button
                  type="button"
                  onClick={() => urlGuncelle({ kategori: '', konu: null })}
                  className={`rounded-full px-3 py-1 text-xs ${
                    !kategoriFiltre ? 'bg-white/10 text-gray-200' : 'text-gray-500 hover:text-gray-300'
                  }`}
                >
                  Tüm kategoriler
                </button>
                {kategoriOzet.map((k) => (
                  <button
                    key={k.kategori}
                    type="button"
                    onClick={() => urlGuncelle({ kategori: k.kategori, konu: null })}
                    className={`rounded-full px-3 py-1 text-xs ${
                      kategoriFiltre === k.kategori
                        ? 'bg-[#10B981]/20 text-[#8EF0C7]'
                        : 'border border-white/10 text-gray-400'
                    }`}
                  >
                    {KATEGORI_ETIKET[k.kategori] || k.kategori} ({k.adet})
                  </button>
                ))}
              </div>
            )}
          </div>

          {aramaAktif && (
            <section>
              <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-gray-100">
                Benzer sorular
                {!aramaYukleniyor && aramaYapildi && (
                  <span className="badge-green text-xs font-normal">{gruplanmisSonuclar.length}</span>
                )}
              </h2>
              {aramaYukleniyor && <ForumBenzerSkeleton />}
              {!aramaYukleniyor && aramaYapildi && gruplanmisSonuclar.length === 0 && (
                <p className="text-sm text-gray-500">Eşleşme yok.</p>
              )}
              {!aramaYukleniyor && gruplanmisSonuclar.length > 0 && (
                <ul className="space-y-2">
                  {gruplanmisSonuclar.map((s) => (
                    <li key={s.konu_id}>
                      <KonuKarti
                        konu={{ id: s.konu_id, baslik: s.baslik, mesaj_sayisi: 0, son_mesaj_tarihi: null }}
                        secili={seciliKonuId === s.konu_id}
                        onClick={() => konuAc(s.konu_id, s.baslik)}
                        vurgu={s.parcalar}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <section>
            <h2 className="mb-3 text-base font-semibold text-gray-100">Konular</h2>
            {konularYukleniyor ? (
              <ForumKonuListeSkeleton />
            ) : konular.length === 0 ? (
              <div className="card p-8 text-center text-sm text-gray-400">
                Filtreye uygun konu yok.
              </div>
            ) : (
              <div className="space-y-5">
                {konuGruplari.map(([kat, liste]) => (
                  <div key={kat}>
                    {!kategoriFiltre && (
                      <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">
                        {KATEGORI_ETIKET[kat] || kat}
                      </h3>
                    )}
                    <ul className="space-y-2">
                      {liste.map((k) => (
                        <li key={k.id}>
                          <KonuKarti
                            konu={k}
                            secili={seciliKonuId === k.id}
                            onClick={() => konuAc(k.id, k.baslik)}
                          />
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="mt-6 lg:col-span-3 lg:mt-0">
          {seciliKonuId && (
            <nav className="mb-3 flex flex-wrap items-center gap-2 text-xs text-gray-500">
              <button type="button" onClick={geriDon} className="text-[#8EF0C7] hover:underline">
                Forum
              </button>
              {aramaAktif && (
                <>
                  <span>/</span>
                  <span>&quot;{aramaMetni}&quot;</span>
                </>
              )}
              {seciliBaslik && (
                <>
                  <span>/</span>
                  <span className="line-clamp-1 max-w-[14rem] text-gray-400">{seciliBaslik}</span>
                </>
              )}
              <button
                type="button"
                onClick={linkKopyala}
                className="ml-auto flex items-center gap-1 text-gray-500 hover:text-[#8EF0C7]"
              >
                <Copy size={12} />
                Kopyala
              </button>
            </nav>
          )}

          {seciliKonuId ? (
            <KonuDetay konuId={seciliKonuId} onKapat={geriDon} />
          ) : (
            <div className="card hidden min-h-[280px] flex-col items-center justify-center p-10 text-center lg:flex">
              <MessageSquareText size={40} className="mb-3 text-[#10B981]/40" />
              <p className="font-medium text-gray-300">Bir konu seç</p>
              <p className="mt-1 max-w-xs text-sm text-gray-500">
                Soldan arama yap veya listeden bir başlığa tıkla; mesajlar burada açılır.
              </p>
            </div>
          )}
        </div>
      </div>

      <SssModal
        acik={sssAcik}
        icerik={sssIcerik}
        yukleniyor={sssYukleniyor}
        onKapat={() => setSssAcik(false)}
      />
    </div>
  );
}
