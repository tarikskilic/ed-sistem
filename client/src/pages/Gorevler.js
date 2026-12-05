import { useState, useEffect, useMemo } from 'react';
import { Calendar, ClipboardList, User, Trash2, X } from 'lucide-react';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import toast from 'react-hot-toast';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import YorumBolumu from '../components/YorumBolumu';

const KOLONLAR = [
  { id: 'bekliyor', label: 'Yapılacak', badge: 'badge-gray' },
  { id: 'devam', label: 'Devam ediyor', badge: 'badge-blue' },
  { id: 'test', label: 'Test edilecek', badge: 'badge-purple' },
  { id: 'tamamlandi', label: 'Tamamlandı', badge: 'badge-green' },
];

function kalanSureMetni(sonTarih) {
  if (!sonTarih) return null;
  const bugun = new Date();
  const bitis = new Date(sonTarih);
  bugun.setHours(0, 0, 0, 0);
  bitis.setHours(0, 0, 0, 0);
  const gun = Math.ceil((bitis.getTime() - bugun.getTime()) / (1000 * 60 * 60 * 24));
  if (gun < 0) return 'Süresi geçti';
  if (gun === 0) return 'Bugün bitiyor';
  return `Kalan: ${gun} gün`;
}

function GorevKarti({ gorev, kullanici, durumGuncelle, gorevSil }) {
  const [detayAcik, setDetayAcik] = useState(false);
  const gecmis = gorev.son_tarih && gorev.durum !== 'tamamlandi'
    && new Date(gorev.son_tarih) < new Date();
  const durumEtiketi = KOLONLAR.find((kolon) => kolon.id === gorev.durum)?.label || gorev.durum;
  const banaAtanmis = Number(gorev.atanan_id) === Number(kullanici?.id);
  const kalanSure = banaAtanmis ? kalanSureMetni(gorev.son_tarih) : null;

  return (
    <>
      <article
        draggable
        onDragStart={(e) => e.dataTransfer.setData('text/plain', String(gorev.id))}
        className="rounded-lg border border-white/10 bg-white/[0.045] p-4 hover:border-white/20 transition-colors"
      >
        <button
          type="button"
          onClick={() => setDetayAcik(true)}
          className="block w-full text-left font-semibold text-gray-100 leading-snug hover:text-[#8EF0C7] transition-colors"
          title="Görev detayını aç"
        >
          <span className="line-clamp-5 break-words">{gorev.baslik}</span>
        </button>
        {kalanSure && (
          <div className={`mt-1 text-xs font-medium ${gecmis ? 'text-red-300' : 'text-emerald-300'}`}>
            {kalanSure}
          </div>
        )}

        <div className="mt-2 flex items-center gap-2">
          <select
            value={gorev.durum}
            onChange={(e) => durumGuncelle(gorev.id, e.target.value)}
            className="flex-1 min-w-0 text-[11px] bg-white/[0.05] border border-white/10 rounded-md px-2 py-1 text-gray-300 focus:outline-none focus:border-[#185FA5]/50"
          >
            {KOLONLAR.map((kolon) => (
              <option key={kolon.id} value={kolon.id}>{kolon.label}</option>
            ))}
          </select>
          {kullanici?.admin && (
            <button
              type="button"
              onClick={() => gorevSil(gorev)}
              className="shrink-0 rounded-md p-1.5 text-gray-500 hover:bg-red-500/10 hover:text-red-300 transition-colors"
              title="Görevi sil"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>

        {gorev.aciklama && (
          <button
            type="button"
            onClick={() => setDetayAcik(true)}
            className="mt-2 block w-full text-left text-sm text-gray-400 hover:text-gray-200"
            title="Açıklamanın tamamını oku"
          >
            <span className="line-clamp-3 break-words">{gorev.aciklama}</span>
          </button>
        )}

        <div className="mt-3 space-y-1.5 text-xs text-gray-500">
          {gorev.son_tarih && (
            <span className={`inline-flex items-center gap-1 ${gecmis ? 'text-red-400' : ''}`}>
              <Calendar size={12} />
              {format(new Date(gorev.son_tarih), 'd MMM yyyy', { locale: tr })}
            </span>
          )}
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            {gorev.atanan_isim && (
              <span className="inline-flex items-center gap-1">
                <User size={12} />
                <span className="text-gray-400">Atanan:</span>
                <span className="text-gray-300">{gorev.atanan_isim}</span>
              </span>
            )}
            {gorev.atayan_isim && (
              <span className="inline-flex items-center gap-1">
                <User size={12} />
                <span className="text-gray-400">Atayan:</span>
                <span className="text-gray-300">{gorev.atayan_isim}</span>
              </span>
            )}
          </div>
        </div>

        <YorumBolumu apiYol={`/gorevler/${gorev.id}/yorumlar`} />
      </article>

      {detayAcik && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 py-6"
          role="dialog"
          aria-modal="true"
          onMouseDown={() => setDetayAcik(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[88vh] overflow-hidden rounded-2xl border border-white/10 bg-[#11151B] shadow-2xl"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-white/10 p-5">
              <div className="min-w-0">
                <span className="inline-flex rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-gray-300">
                  {durumEtiketi}
                </span>
                <h2 className="mt-3 whitespace-pre-wrap break-words text-xl font-bold leading-snug text-gray-100">
                  {gorev.baslik}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDetayAcik(false)}
                className="shrink-0 rounded-lg p-2 text-gray-400 hover:bg-white/10 hover:text-gray-100"
                aria-label="Detayı kapat"
              >
                <X size={18} />
              </button>
            </div>

            <div className="max-h-[calc(88vh-118px)] overflow-y-auto p-5">
              <div className="grid grid-cols-1 gap-3 text-sm text-gray-400 sm:grid-cols-3">
                {gorev.son_tarih && (
                  <div className="rounded-xl border border-white/10 bg-white/[0.035] p-3">
                    <div className="text-xs uppercase tracking-wide text-gray-500">Son tarih</div>
                    <div className={gecmis ? 'mt-1 text-red-300' : 'mt-1 text-gray-200'}>
                      {format(new Date(gorev.son_tarih), 'd MMM yyyy', { locale: tr })}
                    </div>
                  </div>
                )}
                <div className="rounded-xl border border-white/10 bg-white/[0.035] p-3">
                  <div className="text-xs uppercase tracking-wide text-gray-500">Atanan</div>
                  <div className="mt-1 text-gray-200">{gorev.atanan_isim || '-'}</div>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.035] p-3">
                  <div className="text-xs uppercase tracking-wide text-gray-500">Atayan</div>
                  <div className="mt-1 text-gray-200">{gorev.atayan_isim || '-'}</div>
                </div>
              </div>

              <div className="mt-5">
                <h3 className="text-sm font-semibold text-gray-200">Açıklama</h3>
                <div className="mt-2 rounded-xl border border-white/10 bg-black/20 p-4 text-sm leading-6 text-gray-300">
                  {gorev.aciklama ? (
                    <p className="whitespace-pre-wrap break-words">{gorev.aciklama}</p>
                  ) : (
                    <p className="text-gray-500">Açıklama yok.</p>
                  )}
                </div>
              </div>

              <div className="mt-5">
                <YorumBolumu apiYol={`/gorevler/${gorev.id}/yorumlar`} />
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function Gorevler() {
  const { kullanici } = useAuth();
  const [gorevler, setGorevler] = useState([]);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [suruklenenKolon, setSuruklenenKolon] = useState('');

  useEffect(() => {
    api.get('/gorevler')
      .then((res) => setGorevler(res.data))
      .finally(() => setYukleniyor(false));
  }, []);

  const kolonlaraGore = useMemo(() => {
    const gruplar = Object.fromEntries(KOLONLAR.map((kolon) => [kolon.id, []]));
    gorevler.forEach((gorev) => {
      const durum = gruplar[gorev.durum] ? gorev.durum : 'bekliyor';
      gruplar[durum].push(gorev);
    });
    return gruplar;
  }, [gorevler]);

  async function durumGuncelle(id, durum) {
    const onceki = gorevler;
    setGorevler((prev) => prev.map((g) => g.id === id ? { ...g, durum } : g));
    try {
      await api.put(`/gorevler/${id}/durum`, { durum });
      toast.success('Durum güncellendi');
    } catch {
      setGorevler(onceki);
      toast.error('Güncelleme başarısız');
    }
  }

  async function gorevSil(gorev) {
    if (!window.confirm(`"${gorev.baslik}" görevini silmek istediğine emin misin?`)) return;
    try {
      await api.delete(`/gorevler/${gorev.id}`);
      setGorevler((prev) => prev.filter((g) => g.id !== gorev.id));
      toast.success('Görev silindi');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Görev silinemedi');
    }
  }

  function dropEt(e, durum) {
    e.preventDefault();
    setSuruklenenKolon('');
    const id = Number(e.dataTransfer.getData('text/plain'));
    const gorev = gorevler.find((g) => g.id === id);
    if (!gorev || gorev.durum === durum) return;
    durumGuncelle(id, durum);
  }

  if (yukleniyor) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="w-8 h-8 border-4 border-[#185FA5] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 max-w-[1600px] mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-100">Görevler</h1>
        <p className="text-gray-400 text-sm mt-1">
          {kullanici?.admin ? 'Tüm görevlerin Kanban görünümü' : 'Size atanan görevlerin Kanban görünümü'}
        </p>
      </div>

      {gorevler.length === 0 ? (
        <div className="card p-12 text-center">
          <ClipboardList size={34} className="mx-auto text-[#185FA5] mb-3 opacity-50" />
          <p className="font-medium text-gray-400">Görev yok</p>
          <p className="text-sm text-gray-500 mt-1">
            {kullanici?.admin
              ? 'Admin panelinden görev oluşturabilirsin.'
              : 'Henüz size atanmış görev yok.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 items-start">
          {KOLONLAR.map((kolon) => (
            <section
              key={kolon.id}
              onDragOver={(e) => {
                e.preventDefault();
                setSuruklenenKolon(kolon.id);
              }}
              onDragLeave={() => setSuruklenenKolon('')}
              onDrop={(e) => dropEt(e, kolon.id)}
              className={`card p-3 min-h-[420px] transition-colors ${
                suruklenenKolon === kolon.id ? 'border-[#10B981]/50 bg-[#10B981]/5' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className={kolon.badge}>{kolon.label}</span>
                <span className="text-xs rounded-full bg-white/10 text-gray-400 px-2 py-0.5">
                  {kolonlaraGore[kolon.id].length}
                </span>
              </div>

              <div className="space-y-3">
                {kolonlaraGore[kolon.id].map((gorev) => (
                  <GorevKarti
                    key={gorev.id}
                    gorev={gorev}
                    kullanici={kullanici}
                    durumGuncelle={durumGuncelle}
                    gorevSil={gorevSil}
                  />
                ))}
                {kolonlaraGore[kolon.id].length === 0 && (
                  <div className="rounded-lg border border-dashed border-white/10 p-6 text-center text-sm text-gray-600">
                    Bu kolonda görev yok
                  </div>
                )}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
