import { useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { goreceliZaman } from '../utils/tarih';
import Avatar from './Avatar';

export default function YorumBolumu({ apiYol }) {
  const { kullanici } = useAuth();
  const [yorumlar, setYorumlar] = useState([]);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [acik, setAcik] = useState(false);
  const [yuklendi, setYuklendi] = useState(false);
  const [yeniYorum, setYeniYorum] = useState('');
  const [gonderiyor, setGonderiyor] = useState(false);
  const altRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!acik || yuklendi) return;
    setYukleniyor(true);
    api.get(apiYol)
      .then((res) => { setYorumlar(res.data); setYuklendi(true); })
      .catch(() => toast.error('Yorumlar yüklenemedi'))
      .finally(() => setYukleniyor(false));
  }, [acik, apiYol, yuklendi]);

  function toggle() {
    setAcik((v) => !v);
    if (!acik) setTimeout(() => inputRef.current?.focus(), 150);
  }

  async function gonder(e) {
    e.preventDefault();
    const icerik = yeniYorum.trim();
    if (!icerik) return;
    setGonderiyor(true);
    try {
      const res = await api.post(apiYol, { icerik });
      setYorumlar((prev) => [...prev, res.data]);
      setYeniYorum('');
      setTimeout(() => altRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 80);
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Yorum gönderilemedi');
    } finally {
      setGonderiyor(false);
    }
  }

  async function sil(yorumId) {
    try {
      await api.delete(`${apiYol}/${yorumId}`);
      setYorumlar((prev) => prev.filter((y) => y.id !== yorumId));
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Yorum silinemedi');
    }
  }

  const sayiLabel = yuklendi && yorumlar.length > 0 ? ` (${yorumlar.length})` : '';

  return (
    <div className="mt-3 border-t border-white/[0.07] pt-3">
      <button
        type="button"
        onClick={toggle}
        className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-300 transition-colors"
      >
        <MessageCircle size={13} />
        {acik ? 'Yorumları gizle' : `Yorumları göster${sayiLabel}`}
      </button>

      {acik && (
        <div className="mt-3 space-y-3">
          {yukleniyor && (
            <p className="text-xs text-gray-500">Yükleniyor...</p>
          )}

          {!yukleniyor && yorumlar.length === 0 && (
            <p className="text-xs text-gray-500">Henüz yorum yok. İlk yorumu sen yaz.</p>
          )}

          {yorumlar.map((yorum) => (
            <div key={yorum.id} className="flex gap-2.5 group">
              <Avatar
                kullanici={{ profil_foto: yorum.profil_foto, isim: yorum.isim || 'Gizli Üye', isim_renk: yorum.isim_renk, isim_efekt: yorum.isim_efekt }}
                size={26}
                className="shrink-0 mt-0.5"
              />
              <div className="flex-1 min-w-0 bg-white/[0.03] rounded-xl px-3 py-2 border border-white/[0.06]">
                <div className="flex items-baseline gap-2">
                  <span className="text-xs font-semibold text-gray-200">{yorum.isim || 'Gizli Üye'}</span>
                  <span className="text-[10px] text-gray-500">{goreceliZaman(yorum.olusturma_tarihi)}</span>
                  {(kullanici?.id === yorum.kullanici_id || kullanici?.admin) && (
                    <button
                      type="button"
                      onClick={() => sil(yorum.id)}
                      className="ml-auto opacity-0 group-hover:opacity-100 text-gray-600 hover:text-red-400 transition-all"
                    >
                      <Trash2 size={11} />
                    </button>
                  )}
                </div>
                <p className="text-xs text-gray-300 mt-1 break-words leading-relaxed">{yorum.icerik}</p>
              </div>
            </div>
          ))}

          <form onSubmit={gonder} className="flex gap-2 mt-1">
            <input
              ref={inputRef}
              value={yeniYorum}
              onChange={(e) => setYeniYorum(e.target.value)}
              placeholder="Şunu denedim, bunu çözdüm..."
              maxLength={500}
              className="flex-1 text-xs bg-white/[0.04] border border-white/[0.08] rounded-xl px-3 py-2 text-gray-200 placeholder-gray-600 focus:outline-none focus:border-[#10B981]/40 transition-colors"
            />
            <button
              type="submit"
              disabled={!yeniYorum.trim() || gonderiyor}
              className="p-2 rounded-xl bg-[#10B981]/15 text-[#10B981] hover:bg-[#10B981]/25 transition-colors disabled:opacity-30"
            >
              <Send size={13} />
            </button>
          </form>
          <div ref={altRef} />
        </div>
      )}
    </div>
  );
}
