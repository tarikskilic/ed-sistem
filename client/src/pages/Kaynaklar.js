import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, ExternalLink, Eye, FileText, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import YorumBolumu from '../components/YorumBolumu';
import { imzaliUrlAl } from '../utils/uploadUrl';
const KATEGORILER = ['Genel', 'SDR/RF', 'Embedded/HW', 'AI/UI/Backend', 'Mekanik', 'Dokümantasyon'];

function dosyaTuru(url = '') {
  const temiz = url.split('?')[0].toLowerCase();
  if (/\.(jpg|jpeg|png|gif|webp)$/.test(temiz)) return 'resim';
  if (temiz.endsWith('.pdf')) return 'pdf';
  if (/\.(txt|csv)$/.test(temiz)) return 'metin';
  if (/\.(doc|docx|xls|xlsx|ppt|pptx)$/.test(temiz)) return 'ofis';
  return 'diger';
}

function OnizlemeModal({ kaynak, href, onKapat }) {
  const tur = dosyaTuru(kaynak?.url);
  if (!kaynak) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm p-4 flex items-center justify-center">
      <div className="w-full max-w-5xl max-h-[92vh] card overflow-hidden flex flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div className="min-w-0">
            <h2 className="font-semibold text-gray-100 truncate">{kaynak.baslik}</h2>
            <p className="text-xs text-gray-500">{kaynak.kategori || 'Genel'}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a href={href} target="_blank" rel="noreferrer" className="btn-secondary py-1.5 px-3">
              <ExternalLink size={14} />
              Aç
            </a>
            <a href={href} download className="btn-secondary py-1.5 px-3">
              <Download size={14} />
              İndir
            </a>
            <button type="button" onClick={onKapat} className="btn-ghost p-2">
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="bg-black/20 min-h-[420px] max-h-[78vh] overflow-auto flex items-center justify-center">
          {tur === 'resim' && (
            <img src={href} alt={kaynak.baslik} className="max-w-full max-h-[76vh] object-contain" />
          )}
          {(tur === 'pdf' || tur === 'metin') && (
            <iframe title={kaynak.baslik} src={href} className="w-full h-[76vh] bg-white" />
          )}
          {(tur === 'ofis' || tur === 'diger') && (
            <div className="text-center p-8">
              <FileText size={42} className="mx-auto text-gray-500 mb-3" />
              <p className="font-medium text-gray-200">Bu dosya türü tarayıcıda önizlenemeyebilir.</p>
              <p className="text-sm text-gray-500 mt-1">Dosyayı açabilir veya indirebilirsin.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Kaynaklar() {
  const { kullanici } = useAuth();
  const [kaynaklar, setKaynaklar] = useState([]);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [ekleniyor, setEkleniyor] = useState(false);

  const [kategori, setKategori] = useState('Genel');
  const [yeniKategori, setYeniKategori] = useState('');
  const [aciklama, setAciklama] = useState('');
  const [linkBaslik, setLinkBaslik] = useState('');
  const [linkUrl, setLinkUrl] = useState('');

  const [dosyaKuyrugu, setDosyaKuyrugu] = useState([]);
  const [surukleniyor, setSurukleniyor] = useState(false);
  const [arama, setArama] = useState('');
  const [yuklemeHatasi, setYuklemeHatasi] = useState('');
  const [onizleme, setOnizleme] = useState(null);
  const dosyaInputRef = useRef(null);

  useEffect(() => {
    api.get('/kaynaklar')
      .then((res) => setKaynaklar(res.data))
      .catch(() => { toast.error('Kaynaklar yüklenemedi'); setKaynaklar([]); })
      .finally(() => setYukleniyor(false));
  }, []);

  const aktifKategori = kategori === '__yeni__' ? yeniKategori.trim() || 'Genel' : kategori;

  const kategoriler = useMemo(() =>
    Array.from(new Set([...KATEGORILER, ...kaynaklar.map((k) => k.kategori).filter(Boolean)])),
    [kaynaklar]
  );

  const gorunumKaynaklar = useMemo(() => {
    const gruplu = new Map();
    const sonuc = [];

    kaynaklar.forEach((kaynak) => {
      const legacyDosya = kaynak.url?.startsWith('/uploads') && (!kaynak.dosyalar || kaynak.dosyalar.length <= 1);
      const grupAnahtari = legacyDosya && kaynak.aciklama
        ? [kaynak.ekleyen_id, kaynak.kategori || 'Genel', kaynak.aciklama].join('::')
        : '';

      if (!grupAnahtari) {
        sonuc.push(kaynak);
        return;
      }

      if (!gruplu.has(grupAnahtari)) {
        const grup = {
          ...kaynak,
          baslik: kaynak.aciklama,
          aciklama: '',
          tekil_kaynak: kaynak,
          kaynak_ids: [kaynak.id],
          dosyalar: [{
            id: `legacy-${kaynak.id}`,
            kaynak_id: kaynak.id,
            dosya_adi: kaynak.baslik,
            url: kaynak.url,
            boyut: 0,
          }],
        };
        gruplu.set(grupAnahtari, grup);
        sonuc.push(grup);
        return;
      }

      const grup = gruplu.get(grupAnahtari);
      grup.kaynak_ids.push(kaynak.id);
      grup.dosyalar.push({
        id: `legacy-${kaynak.id}`,
        kaynak_id: kaynak.id,
        dosya_adi: kaynak.baslik,
        url: kaynak.url,
        boyut: 0,
      });
    });

    return sonuc.map((kaynak) => (
      kaynak.tekil_kaynak && kaynak.dosyalar?.length === 1 ? kaynak.tekil_kaynak : kaynak
    ));
  }, [kaynaklar]);

  const filtreliKaynaklar = useMemo(() => {
    if (!arama.trim()) return gorunumKaynaklar;
    const q = arama.toLocaleLowerCase('tr-TR');
    return gorunumKaynaklar.filter((k) =>
      k.baslik?.toLocaleLowerCase('tr-TR').includes(q) ||
      k.aciklama?.toLocaleLowerCase('tr-TR').includes(q) ||
      k.kategori?.toLocaleLowerCase('tr-TR').includes(q) ||
      k.dosyalar?.some((dosya) => dosya.dosya_adi?.toLocaleLowerCase('tr-TR').includes(q))
    );
  }, [gorunumKaynaklar, arama]);

  const gruplar = useMemo(() =>
    Array.from(new Set(filtreliKaynaklar.map((k) => k.kategori || 'Genel'))).map((kat) => ({
      kategori: kat,
      kaynaklar: filtreliKaynaklar.filter((k) => (k.kategori || 'Genel') === kat),
    })),
    [filtreliKaynaklar]
  );

  const dosyaEkle = useCallback((files) => {
    const yeniler = Array.from(files).map((dosya) => ({
      id: Math.random().toString(36).slice(2),
      dosya,
      baslik: dosya.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '),
    }));
    setDosyaKuyrugu((prev) => [...prev, ...yeniler]);
    setYuklemeHatasi('');
  }, []);

  function handleDrop(e) {
    e.preventDefault();
    setSurukleniyor(false);
    if (e.dataTransfer.files.length) dosyaEkle(e.dataTransfer.files);
  }

  function handleDragOver(e) { e.preventDefault(); setSurukleniyor(true); }
  function handleDragLeave() { setSurukleniyor(false); }

  function dosyaKaldir(id) {
    setDosyaKuyrugu((prev) => prev.filter((d) => d.id !== id));
  }

  async function ekle(e) {
    e.preventDefault();
    setYuklemeHatasi('');

    if (dosyaKuyrugu.length > 0) {
      const ortakBaslik = linkBaslik.trim() || (dosyaKuyrugu.length === 1 ? dosyaKuyrugu[0].baslik : '');
      if (!ortakBaslik) return toast.error('Kaynak başlığı gerekli');

      setEkleniyor(true);
      const fd = new FormData();
      fd.append('baslik', ortakBaslik);
      fd.append('kategori', aktifKategori);
      fd.append('aciklama', aciklama);
      dosyaKuyrugu.forEach((item) => fd.append('dosyalar', item.dosya));

      try {
        const res = await api.post('/kaynaklar/coklu', fd);
        setKaynaklar((prev) => [res.data, ...prev]);
        setDosyaKuyrugu([]);
        setLinkBaslik('');
        setAciklama('');
        toast.success(`${dosyaKuyrugu.length} dosya tek kaynak altında yüklendi`);
      } catch (err) {
        const durum = err.response?.status;
        const mesaj = durum === 413
          ? 'Sunucu dosya boyutu limitine takıldı'
          : err.response?.data?.hata || err.response?.data?.aciklama || err.message || 'Yüklenemedi';
        setYuklemeHatasi(mesaj);
        toast.error('Dosyalar yüklenemedi');
      } finally {
        setEkleniyor(false);
      }
      return;

    }

    if (!linkBaslik.trim() || !linkUrl.trim()) {
      return toast.error('Başlık ve link zorunlu');
    }

    const fd = new FormData();
    fd.append('baslik', linkBaslik.trim());
    fd.append('url', linkUrl.trim());
    fd.append('kategori', aktifKategori);
    fd.append('aciklama', aciklama);

    setEkleniyor(true);
    try {
      const res = await api.post('/kaynaklar', fd);
      setKaynaklar((prev) => [res.data, ...prev]);
      setLinkBaslik(''); setLinkUrl('');
      toast.success('Kaynak eklendi');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Kaynak eklenemedi');
    } finally {
      setEkleniyor(false);
    }
  }

  async function sil(kaynak) {
    if (!window.confirm('Bu kaynağı silmek istediğine emin misin?')) return;
    try {
      const ids = kaynak.kaynak_ids || [kaynak.id];
      await Promise.all(ids.map((id) => api.delete(`/kaynaklar/${id}`)));
      setKaynaklar((prev) => prev.filter((k) => !ids.includes(k.id)));
      toast.success('Kaynak silindi');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Kaynak silinemedi');
    }
  }

  if (yukleniyor) {
    return <div className="flex items-center justify-center min-h-screen"><div className="w-8 h-8 border-4 border-[#185FA5] border-t-transparent rounded-full animate-spin" /></div>;
  }

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto">
      <div className="mb-6 flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-gray-100">Kaynaklar</h1>
          <p className="text-gray-400 text-sm mt-1">Ekipçe paylaşılan linkler, dosyalar ve dokümanlar</p>
        </div>
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input
            value={arama}
            onChange={(e) => setArama(e.target.value)}
            placeholder="Kaynak ara..."
            className="pl-8 pr-4 py-2 text-sm bg-white/[0.05] border border-white/10 rounded-xl text-gray-200 placeholder-gray-600 focus:outline-none focus:border-[#185FA5]/50 w-52"
          />
        </div>
      </div>

      <form onSubmit={ekle} className="card p-5 mb-6 space-y-4">
        <h2 className="font-semibold text-gray-100">Yeni Kaynak Ekle</h2>

        {/* Sürükle bırak alanı */}
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={() => dosyaInputRef.current?.click()}
          className={`rounded-xl border-2 border-dashed transition-all cursor-pointer flex flex-col items-center justify-center gap-2 py-8
            ${surukleniyor
              ? 'border-[#10B981] bg-[#10B981]/10 text-[#10B981]'
              : 'border-white/15 hover:border-white/30 text-gray-500 hover:text-gray-400'}`}
        >
          <Upload size={24} />
          <p className="text-sm font-medium">Dosya sürükle & bırak veya tıkla</p>
          <p className="text-xs opacity-60">PDF, Word, Excel, PowerPoint, resim veya arşiv · max 50MB/dosya</p>
          <input
            ref={dosyaInputRef}
            type="file"
            multiple
            accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.rar,.7z,.jpg,.jpeg,.png,.gif,.webp"
            className="hidden"
            onChange={(e) => { if (e.target.files?.length) dosyaEkle(e.target.files); e.target.value = ''; }}
          />
        </div>

        {/* Seçilen dosyalar */}
        {dosyaKuyrugu.length > 0 && (
          <div className="space-y-2">
            <input
              className="form-input"
              value={linkBaslik}
              onChange={(e) => setLinkBaslik(e.target.value)}
              placeholder="Kaynak başlığı"
            />
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-gray-500 font-medium">{dosyaKuyrugu.length} dosya seçildi</p>
              <button
                type="button"
                onClick={() => {
                  setDosyaKuyrugu([]);
                  setYuklemeHatasi('');
                }}
                className="text-xs text-gray-500 hover:text-red-400 transition-colors"
              >
                Tümünü kaldır
              </button>
            </div>
            {dosyaKuyrugu.map((item) => (
              <div key={item.id} className="flex items-center gap-2 bg-white/[0.04] rounded-lg px-3 py-2 border border-white/[0.08]">
                <FileText size={14} className="text-[#185FA5] shrink-0" />
                <span className="flex-1 text-sm text-gray-200 min-w-0 truncate">
                  {item.dosya.name}
                </span>
                <span className="text-[10px] text-gray-600 shrink-0">
                  {(item.dosya.size / 1024 / 1024).toFixed(1)}MB
                </span>
                <button type="button" onClick={() => dosyaKaldir(item.id)} className="text-gray-600 hover:text-red-400 shrink-0">
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
        )}

        {yuklemeHatasi && (
          <div className="rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-sm text-red-200">
            {yuklemeHatasi}
          </div>
        )}

        {/* Ayırıcı */}
        {dosyaKuyrugu.length === 0 && (
          <>
            <div className="flex items-center gap-3">
              <div className="flex-1 h-px bg-white/10" />
              <span className="text-xs text-gray-600">veya link ekle</span>
              <div className="flex-1 h-px bg-white/10" />
            </div>

            {/* Link formu */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                className="form-input"
                value={linkBaslik}
                onChange={(e) => setLinkBaslik(e.target.value)}
                placeholder="Başlık"
              />
              <input
                className="form-input"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://..."
              />
            </div>
          </>
        )}

        {/* Kategori ve açıklama */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <select className="form-input" value={kategori} onChange={(e) => setKategori(e.target.value)}>
            {kategoriler.map((k) => <option key={k} value={k}>{k}</option>)}
            <option value="__yeni__">+ Yeni kategori ekle</option>
          </select>
          <input className="form-input" value={aciklama} onChange={(e) => setAciklama(e.target.value)} placeholder="Kısa açıklama" />
          {kategori === '__yeni__' && (
            <input className="form-input" value={yeniKategori} onChange={(e) => setYeniKategori(e.target.value)} placeholder="Yeni kategori adı" />
          )}
        </div>

        <button disabled={ekleniyor || (dosyaKuyrugu.length === 0 && !linkUrl.trim())} className="btn-primary">
          {ekleniyor
            ? <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            : <Plus size={14} />}
          {dosyaKuyrugu.length > 1 ? `${dosyaKuyrugu.length} Dosyayı Yükle` : 'Ekle'}
        </button>
      </form>

      {gruplar.length === 0 ? (
        <div className="card p-12 text-center text-gray-500">Henüz kaynak yok</div>
      ) : (
        <div className="space-y-5">
          {gruplar.map((grup) => (
            <section key={grup.kategori}>
              <h2 className="font-semibold text-gray-300 mb-2 text-sm uppercase tracking-wide">{grup.kategori}</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {grup.kaynaklar.map((kaynak) => {
                  const silebilir = kullanici?.admin || kaynak.ekleyen_id === kullanici?.id;
                  const yukluDosya = kaynak.url?.startsWith('/uploads');
                  // Yüklü dosya: imzalı URL'yi tıklamada al (session JWT URL'ye konmaz).
                  const dosyaAc = () => imzaliUrlAl(kaynak.url)
                    .then((u) => window.open(u, '_blank', 'noopener,noreferrer'))
                    .catch(() => toast.error('Dosya açılamadı'));
                  const dosyaOnizle = () => imzaliUrlAl(kaynak.url)
                    .then((u) => setOnizleme({ kaynak, href: u }))
                    .catch(() => toast.error('Önizleme açılamadı'));
                  return (
                    <div key={kaynak.id} className="card p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          {yukluDosya ? (
                            <button type="button" onClick={dosyaAc} className="font-medium text-[#185FA5] hover:underline inline-flex items-center gap-1 break-all text-left">
                              {kaynak.baslik} <ExternalLink size={12} className="shrink-0" />
                            </button>
                          ) : (
                            <a href={kaynak.url} target="_blank" rel="noreferrer" className="font-medium text-[#185FA5] hover:underline inline-flex items-center gap-1 break-all">
                              {kaynak.baslik} <ExternalLink size={12} className="shrink-0" />
                            </a>
                          )}
                          {kaynak.aciklama && <p className="text-sm text-gray-400 mt-1">{kaynak.aciklama}</p>}
                          {kaynak.dosyalar?.length > 0 && (
                            <div className="mt-3 space-y-1.5">
                              {kaynak.dosyalar.map((dosya) => {
                                // İmzalı URL'yi tıklamada al (session JWT URL'ye konmaz).
                                const acDosya = () => imzaliUrlAl(dosya.url)
                                  .then((u) => window.open(u, '_blank', 'noopener,noreferrer'))
                                  .catch(() => toast.error('Dosya açılamadı'));
                                const onizleDosya = () => imzaliUrlAl(dosya.url)
                                  .then((u) => setOnizleme({ kaynak: { ...kaynak, baslik: dosya.dosya_adi, url: dosya.url }, href: u }))
                                  .catch(() => toast.error('Önizleme açılamadı'));
                                return (
                                  <div key={dosya.id} className="flex items-center gap-2 rounded-lg bg-white/[0.035] border border-white/[0.07] px-2.5 py-2">
                                    <FileText size={13} className="text-gray-500 shrink-0" />
                                    <button type="button" onClick={acDosya} className="min-w-0 flex-1 truncate text-left text-xs text-gray-300 hover:text-[#60A5FA]">
                                      {dosya.dosya_adi}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={onizleDosya}
                                      className="text-gray-500 hover:text-gray-200"
                                      title="Önizle"
                                    >
                                      <Eye size={13} />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                          <p className="text-xs text-gray-500 mt-2">{kaynak.ekleyen_isim || 'Gizli Üye'} · {kaynak.rol_isim || 'Üye'}</p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {yukluDosya && (
                            <button
                              type="button"
                              onClick={dosyaOnizle}
                              className="btn-ghost p-1.5"
                              title="Önizle"
                            >
                              <Eye size={14} />
                            </button>
                          )}
                          {silebilir && (
                            <button onClick={() => sil(kaynak)} className="btn-ghost p-1.5 hover:text-red-400">
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                      <YorumBolumu apiYol={`/kaynaklar/${kaynak.id}/yorumlar`} />
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {onizleme && (
        <OnizlemeModal
          kaynak={onizleme.kaynak}
          href={onizleme.href}
          onKapat={() => setOnizleme(null)}
        />
      )}
    </div>
  );
}
