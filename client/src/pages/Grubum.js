import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Users, ClipboardList, Megaphone, TrendingUp, Plus, X, CheckCircle2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/client';
import Avatar from '../components/Avatar';
import StyledName from '../components/StyledName';

const DURUM_ETIKET = { bekliyor: 'Bekliyor', devam: 'Devam', tamamlandi: 'Tamamlandı' };
const DURUM_BADGE = { bekliyor: 'badge-gray', devam: 'badge-blue', tamamlandi: 'badge-green' };

function MetrikKart({ icon: Icon, renk, baslik, deger }) {
  return (
    <div className="card p-4 flex items-center gap-3">
      <div
        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
        style={{ backgroundColor: `${renk}18`, color: renk }}
      >
        <Icon size={18} />
      </div>
      <div>
        <div className="text-xl font-bold text-gray-100">{deger}</div>
        <div className="text-xs text-gray-500">{baslik}</div>
      </div>
    </div>
  );
}

export default function Grubum() {
  const [gruplar, setGruplar] = useState([]);
  const [seciliGrupId, setSeciliGrupId] = useState(null);
  const [ekip, setEkip] = useState([]);
  const [grupUyeleri, setGrupUyeleri] = useState([]);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [ekipYukleniyor, setEkipYukleniyor] = useState(false);

  const [duyuruMetin, setDuyuruMetin] = useState('');
  const [duyuruKaydediyor, setDuyuruKaydediyor] = useState(false);

  const [gorevFormAcik, setGorevFormAcik] = useState(false);
  const [gorevForm, setGorevForm] = useState({ baslik: '', aciklama: '', atanan_ids: [], son_tarih: '' });

  const seciliGrup = gruplar.find((g) => g.id === seciliGrupId) || null;

  const dashboardYukle = useCallback(async () => {
    const res = await api.get('/grubum');
    setGruplar(res.data);
    return res.data;
  }, []);

  useEffect(() => {
    dashboardYukle()
      .then((liste) => {
        if (liste.length > 0) setSeciliGrupId(liste[0].id);
      })
      .catch((err) => {
        toast.error(err.response?.data?.hata || 'Dashboard yüklenemedi');
      })
      .finally(() => setYukleniyor(false));
  }, [dashboardYukle]);

  useEffect(() => {
    if (!seciliGrupId) return;
    setEkipYukleniyor(true);
    Promise.all([
      api.get(`/harita/ilerleme/ekip?grup_id=${seciliGrupId}`),
      api.get(`/gruplar/${seciliGrupId}/uyeler`),
    ])
      .then(([ekipRes, uyelerRes]) => {
        setEkip(ekipRes.data);
        setGrupUyeleri(uyelerRes.data.filter((u) => u.aktif !== 0));
      })
      .catch(() => {
        setEkip([]);
        setGrupUyeleri([]);
      })
      .finally(() => setEkipYukleniyor(false));
  }, [seciliGrupId]);

  async function duyuruYayinla() {
    if (!duyuruMetin.trim() || !seciliGrupId) return toast.error('Duyuru metni gerekli');
    setDuyuruKaydediyor(true);
    try {
      await api.post('/duyurular', { icerik: duyuruMetin.trim(), grup_id: seciliGrupId });
      setDuyuruMetin('');
      const liste = await dashboardYukle();
      setSeciliGrupId(seciliGrupId);
      if (liste.length === 0) return;
      toast.success('Ekip duyurusu yayınlandı');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Duyuru yayınlanamadı');
    } finally {
      setDuyuruKaydediyor(false);
    }
  }

  async function duyuruKaldir(duyuruId) {
    try {
      await api.put(`/duyurular/${duyuruId}/kaldir`);
      await dashboardYukle();
      toast.success('Duyuru kaldırıldı');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Duyuru kaldırılamadı');
    }
  }

  function atananToggle(id) {
    setGorevForm((prev) => ({
      ...prev,
      atanan_ids: prev.atanan_ids.includes(id)
        ? prev.atanan_ids.filter((uid) => uid !== id)
        : [...prev.atanan_ids, id],
    }));
  }

  async function gorevOlustur() {
    if (!gorevForm.baslik || gorevForm.atanan_ids.length === 0 || !seciliGrupId) {
      return toast.error('Başlık ve en az bir üye gerekli');
    }
    try {
      await api.post('/gorevler', { ...gorevForm, grup_id: seciliGrupId, atanan_ids: gorevForm.atanan_ids });
      setGorevForm({ baslik: '', aciklama: '', atanan_ids: [], son_tarih: '' });
      setGorevFormAcik(false);
      await dashboardYukle();
      toast.success('Görev oluşturuldu');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Görev oluşturulamadı');
    }
  }

  if (yukleniyor) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="w-8 h-8 border-4 border-[#185FA5] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!seciliGrup) {
    return (
      <div className="p-4 sm:p-6 max-w-4xl mx-auto text-center text-gray-400">
        Lider olduğunuz ekip bulunamadı.
      </div>
    );
  }

  const renk = seciliGrup.renk || '#185FA5';
  const istatistik = seciliGrup.gorev_istatistik || { bekliyor: 0, devam: 0, tamamlandi: 0 };
  const aktifGorev = istatistik.bekliyor + istatistik.devam;
  const ortalamaIlerleme = ekip.length > 0
    ? Math.round(ekip.reduce((t, u) => t + u.yuzde, 0) / ekip.length)
    : 0;

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto">
      <div className="mb-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-wide font-semibold" style={{ color: renk }}>
              Ekip lideri
            </p>
            <h1 className="text-2xl font-bold text-gray-100 mt-1">{seciliGrup.isim}</h1>
            {seciliGrup.aciklama && (
              <p className="text-sm text-gray-500 mt-1">{seciliGrup.aciklama}</p>
            )}
          </div>
          {gruplar.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {gruplar.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSeciliGrupId(g.id)}
                  className={`rounded-xl px-3 py-1.5 text-sm font-medium border transition ${
                    g.id === seciliGrupId
                      ? 'border-transparent text-[#03130d]'
                      : 'border-white/10 text-gray-400 hover:border-white/20'
                  }`}
                  style={g.id === seciliGrupId ? { backgroundColor: g.renk || '#185FA5' } : undefined}
                >
                  {g.isim}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <MetrikKart icon={Users} renk={renk} baslik="Ekip üyesi" deger={seciliGrup.uye_sayisi} />
        <MetrikKart icon={TrendingUp} renk="#0F6E56" baslik="Ort. ilerleme" deger={`%${ortalamaIlerleme}`} />
        <MetrikKart icon={ClipboardList} renk="#854F0B" baslik="Aktif görev" deger={aktifGorev} />
        <MetrikKart icon={CheckCircle2} renk="#10B981" baslik="Tamamlanan görev" deger={istatistik.tamamlandi} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-100 flex items-center gap-2">
              <Megaphone size={17} style={{ color: renk }} />
              Ekip duyurusu
            </h2>
            {seciliGrup.aktif_duyuru && (
              <button
                type="button"
                onClick={() => duyuruKaldir(seciliGrup.aktif_duyuru.id)}
                className="btn-ghost text-xs text-red-400"
              >
                <X size={14} />
                Kaldır
              </button>
            )}
          </div>
          {seciliGrup.aktif_duyuru ? (
            <div
              className="rounded-xl border p-4 mb-4"
              style={{ borderColor: `${renk}35`, backgroundColor: `${renk}10` }}
            >
              <p className="text-gray-100">{seciliGrup.aktif_duyuru.icerik}</p>
              <p className="text-xs text-gray-500 mt-2">
                {seciliGrup.aktif_duyuru.yayinlayan_isim || 'Lider'}
              </p>
            </div>
          ) : (
            <p className="text-sm text-gray-500 mb-4">Aktif ekip duyurusu yok.</p>
          )}
          <textarea
            className="form-input resize-none"
            rows={2}
            maxLength={240}
            placeholder="Ekibe duyuru yaz..."
            value={duyuruMetin}
            onChange={(e) => setDuyuruMetin(e.target.value)}
          />
          <div className="flex items-center justify-between mt-2">
            <span className="text-xs text-gray-500">{duyuruMetin.length}/240</span>
            <button
              type="button"
              onClick={duyuruYayinla}
              disabled={duyuruKaydediyor}
              className="btn-primary text-sm"
            >
              Yayınla
            </button>
          </div>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-100 flex items-center gap-2">
              <ClipboardList size={17} style={{ color: renk }} />
              Son görevler
            </h2>
            <button
              type="button"
              onClick={() => setGorevFormAcik((v) => !v)}
              className="btn-primary text-xs py-1.5"
            >
              <Plus size={13} />
              Yeni görev
            </button>
          </div>

          {gorevFormAcik && (
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 mb-4 space-y-3">
              <input
                className="form-input"
                placeholder="Görev başlığı"
                value={gorevForm.baslik}
                onChange={(e) => setGorevForm({ ...gorevForm, baslik: e.target.value })}
              />
              <div className="grid grid-cols-2 gap-2 max-h-32 overflow-y-auto">
                {grupUyeleri.map((u) => (
                  <label key={u.id} className="flex items-center gap-2 text-sm text-gray-300">
                    <input
                      type="checkbox"
                      checked={gorevForm.atanan_ids.includes(u.id)}
                      onChange={() => atananToggle(u.id)}
                    />
                    <span className="truncate">{u.isim}</span>
                  </label>
                ))}
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={gorevOlustur} className="btn-primary text-sm">Oluştur</button>
                <button type="button" onClick={() => setGorevFormAcik(false)} className="btn-ghost text-sm">İptal</button>
              </div>
            </div>
          )}

          {seciliGrup.son_gorevler?.length === 0 ? (
            <p className="text-sm text-gray-500">Henüz ekip görevi yok.</p>
          ) : (
            <div className="space-y-2">
              {seciliGrup.son_gorevler?.map((g) => (
                <div key={g.id} className="flex items-center justify-between gap-3 py-2 border-b border-white/5 last:border-0">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-200 truncate">{g.baslik}</p>
                    <p className="text-xs text-gray-500">{g.atanan_isim || '—'}</p>
                  </div>
                  <span className={`${DURUM_BADGE[g.durum]} shrink-0 text-xs`}>{DURUM_ETIKET[g.durum]}</span>
                </div>
              ))}
            </div>
          )}
          <Link to="/gorevler" className="inline-block text-xs mt-3" style={{ color: renk }}>
            Tüm görevler →
          </Link>
        </div>
      </div>

      <div className="card p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-gray-100 flex items-center gap-2">
            <Users size={17} style={{ color: renk }} />
            Üye ilerlemesi
          </h2>
          <Link to={`/ekip-ilerlemesi`} className="text-xs" style={{ color: renk }}>
            Detaylı görünüm →
          </Link>
        </div>
        {ekipYukleniyor ? (
          <div className="py-8 flex justify-center">
            <div className="w-6 h-6 border-2 border-[#185FA5] border-t-transparent rounded-full animate-spin" />
          </div>
        ) : ekip.length === 0 ? (
          <p className="text-sm text-gray-500">İlerleme verisi yok.</p>
        ) : (
          <div className="space-y-3">
            {ekip.map((uye) => {
              const isimStili = {
                isim: uye.isim || 'Gizli Üye',
                isim_renk: uye.isim ? uye.isim_renk : '#6B7280',
                isim_efekt: uye.isim ? uye.isim_efekt : 'duz',
              };
              return (
                <Link
                  key={uye.id}
                  to={`/profil/${uye.id}`}
                  className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-white/[0.04] transition"
                >
                  <Avatar kullanici={{ ...uye, ...isimStili }} size={36} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <StyledName kullanici={isimStili} className="text-sm font-medium" />
                      <span className="text-xs font-bold shrink-0" style={{ color: uye.rol_renk || renk }}>
                        %{uye.yuzde}
                      </span>
                    </div>
                    <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${uye.yuzde}%`, backgroundColor: uye.rol_renk || renk }}
                      />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
