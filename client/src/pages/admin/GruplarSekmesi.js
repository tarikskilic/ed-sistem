import { useState, useEffect, useCallback } from 'react';
import { Check, X, Trash2, Edit2, Plus, Users } from 'lucide-react';
import api from '../../api/client';
import toast from 'react-hot-toast';

const GRUP_ROLLERI = [
  { value: 'lider', label: 'Lider' },
  { value: 'mentor', label: 'Mentor' },
  { value: 'uye', label: 'Üye' },
];

export default function GruplarSekmesi() {
  const [gruplar, setGruplar] = useState([]);
  const [seciliGrupId, setSeciliGrupId] = useState(null);
  const [uyeler, setUyeler] = useState([]);
  const [grupUyeleri, setGrupUyeleri] = useState([]);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [uyelerYukleniyor, setUyelerYukleniyor] = useState(false);

  const [yeniGrup, setYeniGrup] = useState({ isim: '', aciklama: '', renk: '#185FA5' });
  const [duzenleForm, setDuzenleForm] = useState(null);
  const [duzenleModu, setDuzenleModu] = useState(false);

  const [yeniUye, setYeniUye] = useState({ kullanici_id: '', grup_rolu: 'uye', birincil: false });
  const [uyeEkleniyor, setUyeEkleniyor] = useState(false);

  const seciliGrup = gruplar.find((g) => g.id === seciliGrupId) || null;
  const genelEkip = seciliGrup?.isim === 'Genel Ekip';

  const gruplariYukle = useCallback(async () => {
    try {
      const res = await api.get('/gruplar');
      setGruplar(res.data);
      return res.data;
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Ekipler yüklenemedi');
      return [];
    }
  }, []);

  const grupUyeleriniYukle = useCallback(async (grupId) => {
    if (!grupId) {
      setGrupUyeleri([]);
      return;
    }
    setUyelerYukleniyor(true);
    try {
      const res = await api.get(`/gruplar/${grupId}/uyeler`);
      setGrupUyeleri(res.data);
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Üyeler yüklenemedi');
      setGrupUyeleri([]);
    } finally {
      setUyelerYukleniyor(false);
    }
  }, []);

  useEffect(() => {
    Promise.all([gruplariYukle(), api.get('/uyeler')])
      .then(([liste, uyeRes]) => {
        setUyeler(uyeRes.data.filter((u) => u.aktif));
        if (liste.length > 0) setSeciliGrupId(liste[0].id);
      })
      .catch((err) => toast.error(err.response?.data?.hata || 'Yüklenemedi'))
      .finally(() => setYukleniyor(false));
  }, [gruplariYukle]);

  useEffect(() => {
    if (seciliGrupId) {
      grupUyeleriniYukle(seciliGrupId);
      setDuzenleModu(false);
      setDuzenleForm(null);
    }
  }, [seciliGrupId, grupUyeleriniYukle]);

  function grupSec(grup) {
    setSeciliGrupId(grup.id);
    setYeniUye({ kullanici_id: '', grup_rolu: 'uye', birincil: false });
  }

  async function grupEkle() {
    if (!yeniGrup.isim.trim()) return toast.error('Ekip ismi gerekli');
    try {
      const res = await api.post('/gruplar', {
        isim: yeniGrup.isim.trim(),
        aciklama: yeniGrup.aciklama.trim(),
        renk: yeniGrup.renk,
      });
      setGruplar((prev) => [...prev, res.data].sort((a, b) => a.isim.localeCompare(b.isim, 'tr')));
      setYeniGrup({ isim: '', aciklama: '', renk: '#185FA5' });
      setSeciliGrupId(res.data.id);
      toast.success('Ekip oluşturuldu');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Ekip oluşturulamadı');
    }
  }

  function duzenlemeyeBasla() {
    if (!seciliGrup) return;
    setDuzenleForm({
      isim: seciliGrup.isim,
      aciklama: seciliGrup.aciklama || '',
      renk: seciliGrup.renk || '#185FA5',
    });
    setDuzenleModu(true);
  }

  async function grupKaydet() {
    if (!seciliGrup || !duzenleForm?.isim.trim()) return toast.error('Ekip ismi gerekli');
    try {
      const res = await api.put(`/gruplar/${seciliGrup.id}`, {
        isim: duzenleForm.isim.trim(),
        aciklama: duzenleForm.aciklama.trim(),
        renk: duzenleForm.renk,
      });
      setGruplar((prev) =>
        prev.map((g) => (g.id === seciliGrup.id ? res.data : g)).sort((a, b) => a.isim.localeCompare(b.isim, 'tr'))
      );
      setDuzenleModu(false);
      setDuzenleForm(null);
      toast.success('Ekip güncellendi');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Ekip güncellenemedi');
    }
  }

  async function grupSil() {
    if (!seciliGrup || genelEkip) return;
    if (!window.confirm(`"${seciliGrup.isim}" ekibini silmek istediğine emin misin?`)) return;
    try {
      await api.delete(`/gruplar/${seciliGrup.id}`);
      const kalan = gruplar.filter((g) => g.id !== seciliGrup.id);
      setGruplar(kalan);
      setSeciliGrupId(kalan[0]?.id || null);
      toast.success('Ekip silindi');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Ekip silinemedi');
    }
  }

  async function uyeEkle() {
    if (!seciliGrupId || !yeniUye.kullanici_id) return toast.error('Üye seçimi gerekli');
    setUyeEkleniyor(true);
    try {
      await api.post(`/gruplar/${seciliGrupId}/uyeler`, {
        kullanici_id: Number(yeniUye.kullanici_id),
        grup_rolu: yeniUye.grup_rolu,
        birincil: yeniUye.birincil,
      });
      await Promise.all([gruplariYukle(), grupUyeleriniYukle(seciliGrupId)]);
      setYeniUye({ kullanici_id: '', grup_rolu: 'uye', birincil: false });
      toast.success('Üye gruba eklendi');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Üye eklenemedi');
    } finally {
      setUyeEkleniyor(false);
    }
  }

  async function uyeGuncelle(kullaniciId, alanlar) {
    try {
      await api.put(`/gruplar/${seciliGrupId}/uyeler/${kullaniciId}`, alanlar);
      setGrupUyeleri((prev) =>
        prev.map((u) => {
          if (u.id !== kullaniciId) {
            if (alanlar.birincil) return { ...u, birincil: 0 };
            return u;
          }
          return {
            ...u,
            grup_rolu: alanlar.grup_rolu ?? u.grup_rolu,
            birincil: alanlar.birincil !== undefined ? (alanlar.birincil ? 1 : 0) : u.birincil,
          };
        })
      );
      toast.success('Üyelik güncellendi');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Üyelik güncellenemedi');
    }
  }

  async function uyeCikar(kullaniciId, isim) {
    if (!window.confirm(`${isim} adlı üyeyi ekipten çıkarmak istediğine emin misin?`)) return;
    try {
      await api.delete(`/gruplar/${seciliGrupId}/uyeler/${kullaniciId}`);
      setGrupUyeleri((prev) => prev.filter((u) => u.id !== kullaniciId));
      const liste = await gruplariYukle();
      const guncel = liste.find((g) => g.id === seciliGrupId);
      if (guncel) {
        setGruplar((prev) => prev.map((g) => (g.id === seciliGrupId ? guncel : g)));
      }
      toast.success('Üye ekipten çıkarıldı');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Üye çıkarılamadı');
    }
  }

  const eklenebilirUyeler = uyeler.filter(
    (u) => !grupUyeleri.some((gu) => gu.id === u.id)
  );

  if (yukleniyor) return <div className="py-8 text-center text-gray-400">Yükleniyor...</div>;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* Sol: Ekip listesi */}
      <div className="space-y-4">
        <div className="card overflow-x-auto">
          <div className="px-4 py-3 border-b border-gray-100 font-medium text-gray-800 flex items-center gap-2">
            <Users size={16} />
            Ekipler
          </div>
          {gruplar.length === 0 ? (
            <div className="py-8 text-center text-gray-400 text-sm">Henüz ekip yok</div>
          ) : (
            <div className="divide-y divide-gray-50">
              {gruplar.map((grup) => (
                <button
                  key={grup.id}
                  type="button"
                  onClick={() => grupSec(grup)}
                  className={`w-full text-left px-4 py-3 flex items-center gap-3 transition hover:bg-gray-50 ${
                    seciliGrupId === grup.id ? 'bg-blue-50/60' : ''
                  }`}
                >
                  <div
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: grup.renk || '#185FA5' }}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-gray-800 truncate">{grup.isim}</div>
                    <div className="text-xs text-gray-400">{grup.uye_sayisi ?? 0} üye</div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="card p-4">
          <h3 className="font-medium text-gray-800 mb-3 flex items-center gap-2">
            <Plus size={16} />
            Yeni Ekip Oluştur
          </h3>
          <div className="space-y-3">
            <div>
              <label className="form-label">Ekip İsmi</label>
              <input
                className="form-input"
                value={yeniGrup.isim}
                onChange={(e) => setYeniGrup({ ...yeniGrup, isim: e.target.value })}
                placeholder="Örn: Saha Ekibi"
              />
            </div>
            <div>
              <label className="form-label">Açıklama</label>
              <input
                className="form-input"
                value={yeniGrup.aciklama}
                onChange={(e) => setYeniGrup({ ...yeniGrup, aciklama: e.target.value })}
                placeholder="Opsiyonel açıklama"
              />
            </div>
            <div>
              <label className="form-label">Renk</label>
              <input
                type="color"
                value={yeniGrup.renk}
                onChange={(e) => setYeniGrup({ ...yeniGrup, renk: e.target.value })}
                className="w-10 h-9 rounded cursor-pointer border border-gray-300"
              />
            </div>
            <button onClick={grupEkle} className="btn-primary w-full justify-center">
              <Plus size={14} />
              Ekip Oluştur
            </button>
          </div>
        </div>
      </div>

      {/* Sağ: Seçili ekip detayı */}
      <div className="lg:col-span-2 space-y-4">
        {!seciliGrup ? (
          <div className="card p-8 text-center text-gray-400">Detay görmek için bir ekip seç</div>
        ) : (
          <>
            <div className="card p-4">
              <div className="flex items-start justify-between gap-4 mb-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-8 h-8 rounded-full shrink-0"
                    style={{ backgroundColor: seciliGrup.renk || '#185FA5' }}
                  />
                  <div className="min-w-0">
                    <h3 className="font-semibold text-gray-900 truncate">
                      {duzenleModu ? 'Ekip Düzenle' : seciliGrup.isim}
                    </h3>
                    {!duzenleModu && seciliGrup.aciklama && (
                      <p className="text-sm text-gray-500 mt-0.5">{seciliGrup.aciklama}</p>
                    )}
                    <p className="text-xs text-gray-400 mt-1">{seciliGrup.uye_sayisi ?? 0} üye</p>
                  </div>
                </div>
                <div className="flex gap-1 shrink-0">
                  {duzenleModu ? (
                    <>
                      <button onClick={grupKaydet} className="btn-success text-xs">
                        <Check size={14} />
                        Kaydet
                      </button>
                      <button
                        onClick={() => { setDuzenleModu(false); setDuzenleForm(null); }}
                        className="btn-ghost text-xs"
                      >
                        <X size={14} />
                        İptal
                      </button>
                    </>
                  ) : (
                    <>
                      <button onClick={duzenlemeyeBasla} className="btn-ghost text-xs p-1.5">
                        <Edit2 size={14} />
                      </button>
                      {!genelEkip && (
                        <button onClick={grupSil} className="btn-ghost text-xs p-1.5 hover:text-red-500">
                          <Trash2 size={14} />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              {duzenleModu && duzenleForm && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-4 border-t border-gray-100">
                  <div>
                    <label className="form-label">Ekip İsmi</label>
                    <input
                      className="form-input"
                      value={duzenleForm.isim}
                      onChange={(e) => setDuzenleForm({ ...duzenleForm, isim: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label">Açıklama</label>
                    <input
                      className="form-input"
                      value={duzenleForm.aciklama}
                      onChange={(e) => setDuzenleForm({ ...duzenleForm, aciklama: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label">Renk</label>
                    <input
                      type="color"
                      value={duzenleForm.renk}
                      onChange={(e) => setDuzenleForm({ ...duzenleForm, renk: e.target.value })}
                      className="w-10 h-9 rounded cursor-pointer border border-gray-300"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="card p-4">
              <h4 className="font-medium text-gray-800 mb-3">Üye Ekle</h4>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div className="md:col-span-2">
                  <label className="form-label">Üye</label>
                  <select
                    className="form-input"
                    value={yeniUye.kullanici_id}
                    onChange={(e) => setYeniUye({ ...yeniUye, kullanici_id: e.target.value })}
                  >
                    <option value="">Üye seç...</option>
                    {eklenebilirUyeler.map((u) => (
                      <option key={u.id} value={u.id}>{u.isim}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="form-label">Ekip rolü</label>
                  <select
                    className="form-input"
                    value={yeniUye.grup_rolu}
                    onChange={(e) => setYeniUye({ ...yeniUye, grup_rolu: e.target.value })}
                  >
                    {GRUP_ROLLERI.map((r) => (
                      <option key={r.value} value={r.value}>{r.label}</option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col justify-end gap-2">
                  <label className="flex items-center gap-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={yeniUye.birincil}
                      onChange={(e) => setYeniUye({ ...yeniUye, birincil: e.target.checked })}
                      className="h-4 w-4 rounded border-gray-300 text-[#185FA5] focus:ring-[#185FA5]"
                    />
                    Birincil ekip
                  </label>
                  <button
                    onClick={uyeEkle}
                    disabled={uyeEkleniyor || eklenebilirUyeler.length === 0}
                    className="btn-primary justify-center"
                  >
                    {uyeEkleniyor ? (
                      <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <Plus size={14} />
                    )}
                    Ekle
                  </button>
                </div>
              </div>
            </div>

            <div className="card overflow-x-auto">
              <div className="px-4 py-3 border-b border-gray-100 font-medium text-gray-800">
                Ekip Üyeleri
              </div>
              {uyelerYukleniyor ? (
                <div className="py-8 text-center text-gray-400 text-sm">Yükleniyor...</div>
              ) : grupUyeleri.length === 0 ? (
                <div className="py-8 text-center text-gray-400 text-sm">Bu ekipte henüz üye yok</div>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-100 bg-gray-50">
                      <th className="px-4 py-3 text-left font-medium text-gray-500">İsim</th>
                      <th className="px-4 py-3 text-left font-medium text-gray-500">Eğitim rolü</th>
                      <th className="px-4 py-3 text-left font-medium text-gray-500">Ekip rolü</th>
                      <th className="px-4 py-3 text-left font-medium text-gray-500">Birincil</th>
                      <th className="px-4 py-3 text-left font-medium text-gray-500">İşlemler</th>
                    </tr>
                  </thead>
                  <tbody>
                    {grupUyeleri.map((uye) => (
                      <tr key={uye.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50">
                        <td className="px-4 py-3">
                          <div className="font-medium text-gray-800">{uye.isim}</div>
                          <div className="text-xs text-gray-400">{uye.kullanici_adi}</div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className="text-xs px-2 py-1 rounded-lg border"
                            style={{
                              borderColor: uye.egitim_rol_renk ? `${uye.egitim_rol_renk}40` : undefined,
                              backgroundColor: uye.egitim_rol_renk ? `${uye.egitim_rol_renk}15` : undefined,
                              color: uye.egitim_rol_renk || undefined,
                            }}
                          >
                            {uye.egitim_rolu || '—'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={uye.grup_rolu || 'uye'}
                            onChange={(e) => uyeGuncelle(uye.id, { grup_rolu: e.target.value })}
                            className="text-xs border border-gray-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-[#185FA5]"
                          >
                            {GRUP_ROLLERI.map((r) => (
                              <option key={r.value} value={r.value}>{r.label}</option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={!!uye.birincil}
                            onChange={(e) => uyeGuncelle(uye.id, { birincil: e.target.checked })}
                            className="h-4 w-4 rounded border-gray-300 text-[#185FA5] focus:ring-[#185FA5]"
                            title="Birincil ekip"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <button
                            onClick={() => uyeCikar(uye.id, uye.isim)}
                            className="btn-ghost text-xs p-1.5 hover:text-red-500"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
