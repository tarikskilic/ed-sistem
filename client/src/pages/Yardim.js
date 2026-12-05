import { useEffect, useState } from 'react';
import { CheckCircle, Handshake, LifeBuoy, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { goreceliZaman } from '../utils/tarih';
import YorumBolumu from '../components/YorumBolumu';

const DURUM = {
  acik:            { label: 'Yardım bekliyor', cls: 'badge-amber' },
  yardim_ediliyor: { label: 'Yardım ediliyor', cls: 'badge-blue'  },
  kapandi:         { label: 'Çözüldü',         cls: 'badge-green' },
};

export default function Yardim() {
  const { kullanici } = useAuth();
  const [talepler, setTalepler] = useState([]);
  const [yukleniyor, setYukleniyor] = useState(true);

  function yukle() {
    api.get('/yardim')
      .then((res) => setTalepler(res.data))
      .catch((err) => {
        const mesaj = err.response?.status === 404
          ? 'Yardım servisi henüz aktif değil. Backend sunucusunu yeniden başlat.'
          : 'Yardım talepleri yüklenemedi';
        toast.error(mesaj);
        setTalepler([]);
      })
      .finally(() => setYukleniyor(false));
  }

  useEffect(() => { yukle(); }, []);

  async function ustlen(talep) {
    try {
      await api.put(`/yardim/${talep.id}/ustlen`);
      toast.success('Yardım talebi üstlenildi');
      yukle();
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Talep üstlenilemedi');
    }
  }

  async function kapat(talep) {
    try {
      await api.put(`/yardim/${talep.id}/kapat`);
      toast.success('Talep kapatıldı');
      yukle();
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Talep kapatılamadı');
    }
  }

  async function sil(talep) {
    if (!window.confirm('Bu yardım talebini silmek istediğine emin misin?')) return;
    try {
      await api.delete(`/yardim/${talep.id}`);
      setTalepler((prev) => prev.filter((item) => item.id !== talep.id));
      toast.success('Yardım talebi silindi');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Yardım talebi silinemedi');
    }
  }

  if (yukleniyor) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="w-8 h-8 border-4 border-[#185FA5] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-100">Yardım</h1>
        <p className="text-gray-400 text-sm mt-1">Takılan konular ve ekip içi destek talepleri</p>
      </div>

      {talepler.length === 0 ? (
        <div className="card p-12 text-center">
          <LifeBuoy size={34} className="mx-auto text-[#185FA5] mb-3 opacity-50" />
          <p className="font-medium text-gray-300">Açık yardım talebi yok</p>
          <p className="text-sm text-gray-500 mt-1">Bir konuda takılırsan haritadan "Takıldım" diyebilirsin.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {talepler.map((talep) => {
            const durum = DURUM[talep.durum] || DURUM.acik;
            const zaman = goreceliZaman(talep.olusturma_tarihi);
            const benimTalebim = talep.isteyen_id === kullanici?.id;
            const yardimciBenim = talep.yardimci_id === kullanici?.id;
            const silebilir = benimTalebim || kullanici?.admin;
            return (
              <div key={talep.id} className="card p-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className={durum.cls}>{durum.label}</span>
                      <span className="text-xs text-gray-500">{zaman}</span>
                    </div>
                    <h2 className="font-semibold text-gray-100">{talep.konu_baslik}</h2>
                    {talep.faz_baslik && (
                      <p className="text-sm text-gray-400 mt-0.5">{talep.faz_baslik}</p>
                    )}
                    {talep.aciklama && (
                      <p className="text-sm text-gray-300 mt-3 bg-white/[0.04] rounded-lg p-3 border border-white/[0.06]">
                        {talep.aciklama}
                      </p>
                    )}
                    <div className="text-xs text-gray-500 mt-3">
                      İsteyen: <span className="font-medium text-gray-400">{talep.isteyen_isim || 'Gizli Üye'}</span>
                      {talep.yardimci_id && (
                        <> · Yardım eden: <span className="font-medium text-gray-400">{talep.yardimci_isim || 'Gizli Üye'}</span></>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    {talep.durum === 'acik' && !benimTalebim && (
                      <button onClick={() => ustlen(talep)} className="btn-success text-xs">
                        <Handshake size={14} /> Yardım Et
                      </button>
                    )}
                    {talep.durum !== 'kapandi' && (benimTalebim || yardimciBenim || kullanici?.admin) && (
                      <button onClick={() => kapat(talep)} className="btn-outline text-xs">
                        <CheckCircle size={14} /> Çözüldü
                      </button>
                    )}
                    {silebilir && (
                      <button
                        onClick={() => sil(talep)}
                        className="btn-outline text-xs text-red-300 border-red-500/30 hover:bg-red-500/10 hover:text-red-200"
                        title="Yardım talebini sil"
                      >
                        <Trash2 size={14} /> Sil
                      </button>
                    )}
                  </div>
                </div>
                <YorumBolumu apiYol={`/yardim/${talep.id}/yorumlar`} />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

