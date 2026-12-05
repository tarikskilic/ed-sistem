import { useEffect, useMemo, useState } from 'react';
import { MessageCircle, Pin, Plus, Search, Send, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { goreceliZaman } from '../utils/tarih';
import StyledName from '../components/StyledName';

const RENKLER = ['#FEF3C7', '#DCFCE7', '#DBEAFE', '#FCE7F3', '#EDE9FE', '#FFEDD5'];
const REAKSIYONLAR = ['👍', '✅', '💡', '🔥'];

export default function Pano() {
  const { kullanici } = useAuth();
  const [notlar, setNotlar] = useState([]);
  const [icerik, setIcerik] = useState('');
  const [renk, setRenk] = useState(RENKLER[0]);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [ekleniyor, setEkleniyor] = useState(false);
  const [arama, setArama] = useState('');
  const [yorumMetinleri, setYorumMetinleri] = useState({});
  const [yorumGonderiliyor, setYorumGonderiliyor] = useState(null);

  useEffect(() => {
    api.get('/pano')
      .then((res) => {
        setNotlar(res.data);
        window.dispatchEvent(new CustomEvent('pano-okundu'));
      })
      .catch((err) => {
        const mesaj = err.response?.status === 404
          ? 'Pano servisi henuz aktif degil. Backend sunucusunu yeniden baslat.'
          : 'Pano yuklenemedi';
        toast.error(mesaj);
      })
      .finally(() => setYukleniyor(false));
  }, []);

  const kalan = useMemo(() => 500 - icerik.length, [icerik]);

  const filtreliNotlar = useMemo(() => {
    if (!arama.trim()) return notlar;
    const q = arama.toLocaleLowerCase('tr-TR');
    return notlar.filter((n) => {
      const notEslesiyor = n.icerik?.toLocaleLowerCase('tr-TR').includes(q);
      const yorumEslesiyor = (n.yorumlar || []).some((yorum) => (
        yorum.icerik?.toLocaleLowerCase('tr-TR').includes(q)
      ));
      return notEslesiyor || yorumEslesiyor;
    });
  }, [notlar, arama]);

  async function notEkle(e) {
    e.preventDefault();
    if (!icerik.trim()) return toast.error('Not bos olamaz');

    setEkleniyor(true);
    try {
      const res = await api.post('/pano', { icerik, renk });
      setNotlar((prev) => [res.data, ...prev]);
      setIcerik('');
      toast.success('Not panoya eklendi');
    } catch (err) {
      const mesaj = err.response?.status === 404
        ? 'Pano servisi henuz aktif degil. Backend sunucusunu yeniden baslat.'
        : err.response?.data?.hata || 'Not eklenemedi';
      toast.error(mesaj);
    } finally {
      setEkleniyor(false);
    }
  }

  async function notSil(not) {
    if (!window.confirm('Bu notu silmek istedigine emin misin?')) return;
    try {
      await api.delete(`/pano/${not.id}`);
      setNotlar((prev) => prev.filter((n) => n.id !== not.id));
      toast.success('Not silindi');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Not silinemedi');
    }
  }

  async function sabitToggle(not) {
    const yeniSabit = !not.sabit;
    try {
      await api.put(`/pano/${not.id}/sabit`, { sabit: yeniSabit });
      setNotlar((prev) => {
        const guncel = prev.map((n) => (
          n.id === not.id ? { ...n, sabit: yeniSabit ? 1 : 0 } : n
        ));
        return guncel.sort((a, b) => {
          if (b.sabit !== a.sabit) return (b.sabit || 0) - (a.sabit || 0);
          return new Date(b.olusturma_tarihi) - new Date(a.olusturma_tarihi);
        });
      });
      toast.success(yeniSabit ? 'Not sabitlendi' : 'Sabitleme kaldirildi');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Sabitleme guncellenemedi');
    }
  }

  async function reaksiyonDegistir(not, reaksiyon) {
    try {
      const res = await api.post(`/pano/${not.id}/reaksiyon`, { reaksiyon });
      setNotlar((prev) => prev.map((n) => (
        n.id === not.id ? { ...n, reaksiyonlar: res.data.reaksiyonlar } : n
      )));
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Reaksiyon eklenemedi');
    }
  }

  async function yorumEkle(e, not) {
    e.preventDefault();
    const metin = String(yorumMetinleri[not.id] || '').trim();
    if (!metin) return toast.error('Yorum bos olamaz');

    setYorumGonderiliyor(not.id);
    try {
      const res = await api.post(`/pano/${not.id}/yorumlar`, { icerik: metin });
      setNotlar((prev) => prev.map((n) => (
        n.id === not.id ? { ...n, yorumlar: [...(n.yorumlar || []), res.data] } : n
      )));
      setYorumMetinleri((prev) => ({ ...prev, [not.id]: '' }));
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Yorum eklenemedi');
    } finally {
      setYorumGonderiliyor(null);
    }
  }

  async function yorumSil(not, yorum) {
    try {
      await api.delete(`/pano/${not.id}/yorumlar/${yorum.id}`);
      setNotlar((prev) => prev.map((n) => (
        n.id === not.id
          ? { ...n, yorumlar: (n.yorumlar || []).filter((y) => y.id !== yorum.id) }
          : n
      )));
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Yorum silinemedi');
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
    <div className="p-4 sm:p-6 max-w-6xl mx-auto">
      <div className="mb-6 flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-gray-100">Pano</h1>
          <p className="text-gray-400 text-sm mt-1">Ekip notlari, kucuk duyurular ve hizli fikirler</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
            <input
              value={arama}
              onChange={(e) => setArama(e.target.value)}
              placeholder="Not veya yorum ara..."
              className="pl-8 pr-4 py-2 text-sm bg-white/[0.05] border border-white/10 rounded-xl text-gray-200 placeholder-gray-600 focus:outline-none focus:border-[#185FA5]/50 w-52"
            />
          </div>
          <div className="hidden sm:flex items-center gap-2 text-xs text-gray-500 bg-white/[0.04] border border-white/10 rounded-full px-3 py-1.5">
            <Pin size={14} className="text-[#185FA5]" />
            {notlar.length} not
          </div>
        </div>
      </div>

      <form onSubmit={notEkle} className="card p-4 mb-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold text-gray-900">Panoya Not Birak</h2>
          <span className={`text-xs ${kalan < 30 ? 'text-amber-600' : 'text-gray-400'}`}>{kalan}</span>
        </div>
        <textarea
          className="form-input resize-none min-h-[96px]"
          value={icerik}
          maxLength={500}
          onChange={(e) => setIcerik(e.target.value)}
          placeholder="Bugunku not, fikir, hatirlatma..."
        />
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            {RENKLER.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRenk(r)}
                className={`w-7 h-7 rounded-full border transition ${renk === r ? 'ring-2 ring-[#185FA5] ring-offset-2' : 'border-gray-200'}`}
                style={{ backgroundColor: r }}
                aria-label={`Not rengi ${r}`}
              />
            ))}
          </div>
          <button type="submit" disabled={ekleniyor} className="btn-primary justify-center">
            {ekleniyor ? (
              <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <Plus size={14} />
            )}
            Ekle
          </button>
        </div>
      </form>

      {filtreliNotlar.length === 0 && arama ? (
        <div className="card p-12 text-center text-gray-500">"{arama}" icin sonuc bulunamadi</div>
      ) : notlar.length === 0 ? (
        <div className="card p-12 text-center">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-[#185FA5]/10 text-[#185FA5] flex items-center justify-center mb-3">
            <Pin size={22} />
          </div>
          <p className="font-medium text-gray-700">Pano henuz bos</p>
          <p className="text-sm text-gray-400 mt-1">Ilk notu sen birakabilirsin.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtreliNotlar.map((not) => {
            const silebilir = kullanici?.admin || not.kullanici_id === kullanici?.id;
            const sabitleyebilir = silebilir;
            const zaman = goreceliZaman(not.olusturma_tarihi);
            const yazarGizli = not.kullanici_id !== kullanici?.id && !kullanici?.admin;
            const yazarIsim = yazarGizli ? 'Gizli Uye' : (not.yazar_isim || 'Gizli Uye');
            const yazar = {
              isim: yazarIsim,
              isim_renk: yazarGizli ? '#6B7280' : not.yazar_isim_renk,
              isim_efekt: yazarGizli ? 'duz' : not.yazar_isim_efekt,
            };

            return (
              <article
                key={not.id}
                className={`relative rounded-lg border shadow-sm p-4 min-h-[230px] flex flex-col ${
                  not.sabit ? 'border-[#185FA5]/30 ring-1 ring-[#185FA5]/20' : 'border-black/5'
                }`}
                style={{ backgroundColor: not.renk || '#FEF3C7' }}
              >
                <div className="absolute left-1/2 top-2 h-3 w-3 -translate-x-1/2 rounded-full bg-black/20 shadow-inner" />
                {not.sabit ? (
                  <div className="absolute right-3 top-3 text-[#185FA5]" title="Sabitlenmis not">
                    <Pin size={14} fill="currentColor" />
                  </div>
                ) : null}
                <p className="text-sm leading-6 text-gray-800 whitespace-pre-wrap flex-1 pt-3">{not.icerik}</p>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {REAKSIYONLAR.map((reaksiyon) => {
                    const veri = not.reaksiyonlar?.[reaksiyon];
                    return (
                      <button
                        key={reaksiyon}
                        type="button"
                        onClick={() => reaksiyonDegistir(not, reaksiyon)}
                        className={`rounded-full border px-2 py-1 text-xs transition ${
                          veri?.benim ? 'border-black/20 bg-black/10' : 'border-black/10 bg-white/40 hover:bg-white/60'
                        }`}
                      >
                        {reaksiyon} {veri?.sayi || 0}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3 pt-3 border-t border-black/10 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate"><StyledName kullanici={yazar} /></div>
                    <div className="text-xs text-gray-500 truncate">{not.rol_isim || (not.yazar_admin ? 'Admin' : 'Uye')} - {zaman}</div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {sabitleyebilir && (
                      <button
                        type="button"
                        onClick={() => sabitToggle(not)}
                        className={`p-2 rounded-lg transition ${
                          not.sabit
                            ? 'text-[#185FA5] bg-black/5'
                            : 'text-gray-500 hover:bg-black/5 hover:text-[#185FA5]'
                        }`}
                        aria-label={not.sabit ? 'Sabitlemeyi kaldir' : 'Notu sabitle'}
                      >
                        <Pin size={15} fill={not.sabit ? 'currentColor' : 'none'} />
                      </button>
                    )}
                    {silebilir && (
                      <button
                        type="button"
                        onClick={() => notSil(not)}
                        className="p-2 rounded-lg text-gray-500 hover:bg-black/5 hover:text-red-600 transition"
                        aria-label="Notu sil"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-black/10">
                  <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-gray-600">
                    <MessageCircle size={14} />
                    {(not.yorumlar || []).length} yorum
                  </div>

                  {(not.yorumlar || []).length > 0 && (
                    <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                      {not.yorumlar.map((yorum) => {
                        const yorumSilebilir = kullanici?.admin || yorum.kullanici_id === kullanici?.id;
                        const yorumYazar = {
                          isim: yorum.isim || 'Gizli Uye',
                          isim_renk: yorum.isim_renk || '#6B7280',
                          isim_efekt: yorum.isim_efekt || 'duz',
                        };

                        return (
                          <div key={yorum.id} className="rounded-lg bg-white/45 border border-black/10 px-3 py-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-xs font-semibold truncate"><StyledName kullanici={yorumYazar} /></div>
                                <p className="text-sm text-gray-800 leading-5 whitespace-pre-wrap break-words">{yorum.icerik}</p>
                                <div className="text-[11px] text-gray-500 mt-1">{goreceliZaman(yorum.olusturma_tarihi)}</div>
                              </div>
                              {yorumSilebilir && (
                                <button
                                  type="button"
                                  onClick={() => yorumSil(not, yorum)}
                                  className="shrink-0 p-1.5 rounded-md text-gray-500 hover:bg-black/5 hover:text-red-600 transition"
                                  aria-label="Yorumu sil"
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <form onSubmit={(e) => yorumEkle(e, not)} className="mt-2 flex items-center gap-2">
                    <input
                      value={yorumMetinleri[not.id] || ''}
                      maxLength={500}
                      onChange={(e) => setYorumMetinleri((prev) => ({ ...prev, [not.id]: e.target.value }))}
                      placeholder="Yorum yaz..."
                      className="min-w-0 flex-1 rounded-lg border border-black/10 bg-white/55 px-3 py-2 text-sm text-gray-800 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-black/10"
                    />
                    <button
                      type="submit"
                      disabled={yorumGonderiliyor === not.id}
                      className="h-9 w-9 shrink-0 rounded-lg bg-black/10 text-gray-700 flex items-center justify-center hover:bg-black/15 disabled:opacity-60 transition"
                      aria-label="Yorumu gonder"
                    >
                      {yorumGonderiliyor === not.id ? (
                        <span className="w-4 h-4 border-2 border-gray-700 border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <Send size={15} />
                      )}
                    </button>
                  </form>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
