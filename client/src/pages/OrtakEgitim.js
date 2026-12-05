import { useState, useEffect, useCallback } from 'react';
import { ChevronDown, ChevronUp, CheckCircle, BookOpen, FileText, Globe, Scale, Video, ExternalLink } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/client';

const KAYNAK_TUR = {
  kitap: { Icon: BookOpen, etiket: 'Kitap' },
  resmi: { Icon: Globe, etiket: 'Resmî' },
  makale: { Icon: FileText, etiket: 'Makale' },
  standart: { Icon: Scale, etiket: 'Standart' },
  dokuman: { Icon: FileText, etiket: 'Doküman' },
  video: { Icon: Video, etiket: 'Video' },
};

// Sıra önemli: başlangıçtan ileriye doğru render edilir.
const SEVIYELER = [
  { id: 'baslangic', etiket: 'Başlangıç', rozet: 'bg-green-50 text-green-700 border-green-200' },
  { id: 'orta', etiket: 'Orta', rozet: 'bg-amber-50 text-amber-700 border-amber-200' },
  { id: 'ileri', etiket: 'İleri', rozet: 'bg-rose-50 text-rose-700 border-rose-200' },
];

// Kaynak bazında "incelendi" durumu yalnızca tarayıcıda tutulur (kişisel).
const OKUNAN_KEY = 'ortak_kaynak_okundu';

function okunanlariYukle() {
  try {
    return JSON.parse(localStorage.getItem(OKUNAN_KEY) || '{}');
  } catch {
    return {};
  }
}

function kaynakAnahtari(konuId, kaynak) {
  return `${konuId}::${kaynak.url || kaynak.baslik}`;
}

function KaynakSatir({ kaynak, okundu, onToggleOkundu }) {
  const { Icon, etiket } = KAYNAK_TUR[kaynak.tur] || KAYNAK_TUR.dokuman;
  const harici = Boolean(kaynak.url);
  const Icerik = harici ? 'a' : 'div';
  const icerikProps = harici
    ? { href: kaynak.url, target: '_blank', rel: 'noopener noreferrer' }
    : {};

  return (
    <div className={`flex gap-2 p-2.5 rounded-lg border transition-colors ${okundu ? 'border-green-200 bg-green-50/40' : 'border-gray-100'}`}>
      <button
        type="button"
        onClick={onToggleOkundu}
        title={okundu ? 'İncelendi — işareti kaldır' : 'İncelendi olarak işaretle'}
        className="shrink-0 mt-0.5"
      >
        <CheckCircle size={16} className={okundu ? 'text-[#0F6E56]' : 'text-gray-200 hover:text-gray-300'} />
      </button>
      <Icerik
        {...icerikProps}
        className={`flex gap-2.5 flex-1 min-w-0 ${harici ? 'group' : ''}`}
      >
        <Icon size={16} className="text-[#185FA5] shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className={`text-sm font-medium break-words ${okundu ? 'text-gray-500' : 'text-gray-800'} ${harici ? 'group-hover:text-[#185FA5]' : ''}`}>
              {kaynak.baslik}
            </span>
            {harici && <ExternalLink size={12} className="text-gray-300 shrink-0" />}
          </div>
          {kaynak.not && <p className="text-xs text-gray-500 mt-0.5">{kaynak.not}</p>}
          <span className="inline-block mt-1 text-[10px] uppercase tracking-wide text-gray-400">{etiket}</span>
        </div>
      </Icerik>
    </div>
  );
}

function Kaynaklar({ konuId, kaynaklar, tamamlandi, onTamamla }) {
  const [filtre, setFiltre] = useState('tumu');
  const [okunan, setOkunan] = useState(okunanlariYukle);

  const okunduMu = (kaynak) => Boolean(okunan[kaynakAnahtari(konuId, kaynak)]);

  const toggleOkundu = (kaynak) => {
    const guncel = okunanlariYukle(); // başka konuların değişikliklerini ezmemek için taze oku
    const anahtar = kaynakAnahtari(konuId, kaynak);
    if (guncel[anahtar]) delete guncel[anahtar];
    else guncel[anahtar] = true;
    localStorage.setItem(OKUNAN_KEY, JSON.stringify(guncel));
    setOkunan(guncel);
  };

  // Seviyeye göre grupla; tanımsız seviye 'baslangic' kabul edilir.
  const gruplar = SEVIYELER
    .map((seviye) => ({
      seviye,
      liste: kaynaklar.filter((k) => (k.seviye || 'baslangic') === seviye.id),
    }))
    .filter((g) => g.liste.length > 0);

  const gosterilen = filtre === 'tumu' ? gruplar : gruplar.filter((g) => g.seviye.id === filtre);
  const okunanSayisi = kaynaklar.filter(okunduMu).length;
  const tumuIncelendi = okunanSayisi === kaynaklar.length;

  return (
    <div className="mb-4">
      <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
        <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
          Kaynaklar
          <span className="ml-2 normal-case font-normal text-gray-400">{okunanSayisi}/{kaynaklar.length} incelendi</span>
        </h4>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setFiltre('tumu')}
            className={`px-2 py-0.5 rounded-full border text-[11px] font-medium transition-colors ${filtre === 'tumu' ? 'bg-[#185FA5] text-white border-[#185FA5]' : 'bg-white text-gray-500 border-gray-200 hover:border-gray-300'}`}
          >
            Tümü
          </button>
          {gruplar.map(({ seviye, liste }) => (
            <button
              key={seviye.id}
              type="button"
              onClick={() => setFiltre(seviye.id)}
              className={`px-2 py-0.5 rounded-full border text-[11px] font-medium transition-colors ${filtre === seviye.id ? seviye.rozet : 'bg-white text-gray-500 border-gray-200 hover:border-gray-300'}`}
            >
              {seviye.etiket} ({liste.length})
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-3">
        {gosterilen.map(({ seviye, liste }) => (
          <div key={seviye.id}>
            <span className={`inline-block mb-1.5 px-2 py-0.5 rounded-full border text-[11px] font-medium ${seviye.rozet}`}>
              {seviye.etiket}
            </span>
            <div className="space-y-1.5">
              {liste.map((kaynak) => {
                const anahtar = kaynakAnahtari(konuId, kaynak);
                return (
                  <KaynakSatir
                    key={anahtar}
                    kaynak={kaynak}
                    okundu={Boolean(okunan[anahtar])}
                    onToggleOkundu={() => toggleOkundu(kaynak)}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {tumuIncelendi && !tamamlandi && onTamamla && (
        <div className="mt-3 flex items-center justify-between gap-2 p-2.5 rounded-lg bg-green-50 border border-green-200">
          <span className="text-xs text-green-800">Tüm kaynakları incelediniz. Bu konuyu tamamlandı olarak işaretleyelim mi?</span>
          <button type="button" onClick={onTamamla} className="btn-success text-xs shrink-0">
            <CheckCircle size={14} /> Tamamla
          </button>
        </div>
      )}
    </div>
  );
}

function KonuSatir({ konu, tamamlandi, onToggle, yukleniyor }) {
  const [acik, setAcik] = useState(false);

  return (
    <div className={`card overflow-hidden ${tamamlandi ? 'opacity-75' : ''}`}>
      <button
        className="w-full flex items-center gap-3 p-4 text-left hover:bg-gray-50 transition-colors"
        onClick={() => setAcik(!acik)}
      >
        <CheckCircle
          size={18}
          className={tamamlandi ? 'text-[#0F6E56] shrink-0' : 'text-gray-200 shrink-0'}
        />
        <div className="flex-1 min-w-0">
          <span className={`font-medium text-sm ${tamamlandi ? 'line-through text-gray-400' : 'text-gray-800'}`}>
            {konu.baslik}
          </span>
          <span className="text-xs text-gray-400 ml-2">· {konu.sure}</span>
          {Array.isArray(konu.kaynaklar) && konu.kaynaklar.length > 0 && (
            <span className="text-[11px] text-[#185FA5] bg-blue-50 rounded-full px-1.5 py-0.5 ml-2 whitespace-nowrap">
              {konu.kaynaklar.length} kaynak
            </span>
          )}
        </div>
        {acik ? <ChevronUp size={16} className="text-gray-400 shrink-0" /> : <ChevronDown size={16} className="text-gray-400 shrink-0" />}
      </button>
      {acik && (
        <div className="px-4 pb-4 pt-1 border-t border-gray-100">
          <p className="text-sm text-gray-600 mb-3">{konu.aciklama}</p>
          {Array.isArray(konu.kaynaklar) && konu.kaynaklar.length > 0 && (
            <Kaynaklar
              konuId={konu.id}
              kaynaklar={konu.kaynaklar}
              tamamlandi={tamamlandi}
              onTamamla={() => onToggle(konu.id, true)}
            />
          )}
          <button
            onClick={() => onToggle(konu.id, !tamamlandi)}
            disabled={yukleniyor}
            className={tamamlandi ? 'btn-ghost text-xs' : 'btn-success text-xs'}
          >
            {tamamlandi ? 'Tamamlandı işaretini kaldır' : <><CheckCircle size={14} /> Tamamlandı</>}
          </button>
        </div>
      )}
    </div>
  );
}

async function localStorageMigrasyonu(konular) {
  const guncellenecek = konular.filter(
    (k) => localStorage.getItem(`ortak_${k.id}`) === '1' && k.durum !== 'tamamlandi'
  );
  if (!guncellenecek.length) return false;

  await Promise.all(
    guncellenecek.map((k) => api.post(`/ortak-egitim/konu/${k.id}/tamamla`, { tamamlandi: true }))
  );
  for (const k of guncellenecek) localStorage.removeItem(`ortak_${k.id}`);
  return true;
}

export default function OrtakEgitim() {
  const [veri, setVeri] = useState(null);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [islemId, setIslemId] = useState(null);

  const yukle = useCallback(async () => {
    const res = await api.get('/ortak-egitim');
    return res.data;
  }, []);

  useEffect(() => {
    let iptal = false;
    (async () => {
      try {
        let data = await yukle();
        const migrated = await localStorageMigrasyonu(data.konular || []);
        if (migrated) data = await yukle();
        if (!iptal) setVeri(data);
      } catch (err) {
        if (!iptal) toast.error(err.response?.data?.hata || 'Ortak eğitim yüklenemedi');
      } finally {
        if (!iptal) setYukleniyor(false);
      }
    })();
    return () => { iptal = true; };
  }, [yukle]);

  const toggle = useCallback(async (id, tamamlandi) => {
    setIslemId(id);
    try {
      await api.post(`/ortak-egitim/konu/${id}/tamamla`, { tamamlandi });
      setVeri((prev) => {
        if (!prev) return prev;
        const konular = prev.konular.map((k) => (
          k.id === id
            ? { ...k, durum: tamamlandi ? 'tamamlandi' : 'bekliyor' }
            : k
        ));
        const tamamlanan = konular.filter((k) => k.durum === 'tamamlandi').length;
        return {
          ...prev,
          konular,
          tamamlanan,
          yuzde: prev.toplam > 0 ? Math.round((tamamlanan / prev.toplam) * 100) : 0,
        };
      });
      localStorage.removeItem(`ortak_${id}`);
    } catch (err) {
      toast.error(err.response?.data?.hata || 'İlerleme güncellenemedi');
    } finally {
      setIslemId(null);
    }
  }, []);

  if (yukleniyor) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="w-8 h-8 border-4 border-[#185FA5] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!veri) {
    return <div className="p-4 sm:p-6 text-center text-gray-500">Ortak eğitim içeriği yüklenemedi</div>;
  }

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto">
      <div className="mb-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{veri.baslik || 'Ortak Eğitim'}</h1>
            <p className="text-gray-500 text-sm mt-1">{veri.aciklama || 'Tüm ekip üyeleri için ortak konular'}</p>
          </div>
          <div className="text-right">
            <div className="text-2xl font-bold text-[#185FA5]">{veri.tamamlanan}/{veri.toplam}</div>
            <div className="text-xs text-gray-400">tamamlandı</div>
          </div>
        </div>
        <div className="h-2 bg-gray-100 rounded-full overflow-hidden mt-3">
          <div
            className="h-full bg-[#185FA5] rounded-full transition-all"
            style={{ width: `${veri.yuzde}%` }}
          />
        </div>
      </div>

      <div className="space-y-2">
        {(veri.konular || []).map((konu) => (
          <KonuSatir
            key={konu.id}
            konu={konu}
            tamamlandi={konu.durum === 'tamamlandi'}
            onToggle={toggle}
            yukleniyor={islemId === konu.id}
          />
        ))}
      </div>
    </div>
  );
}
