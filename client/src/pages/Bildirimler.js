import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell, CheckCheck, ChevronRight, ClipboardList,
  Inbox, Library, LifeBuoy, Map, Pin, UserCheck,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/client';
import { goreceliZaman } from '../utils/tarih';

/* ── Tür tanımları ──────────────────────────────────────────────────────── */
const TURLER = {
  yardim:  { Icon: LifeBuoy,     renk: '#F59E0B', bg: 'rgba(245,158,11,0.14)',   label: 'Yardım',  hedef: '/yardim'          },
  pano:    { Icon: Pin,          renk: '#10B981', bg: 'rgba(16,185,129,0.14)',   label: 'Pano',    hedef: '/pano'            },
  kaynak:  { Icon: Library,      renk: '#3880FF', bg: 'rgba(56,128,255,0.14)',   label: 'Kaynak',  hedef: '/kaynaklar'       },
  gorev:   { Icon: ClipboardList,renk: '#8B5CF6', bg: 'rgba(139,92,246,0.14)',  label: 'Görev',   hedef: '/gorevler'        },
  harita:  { Icon: Map,          renk: '#06B6D4', bg: 'rgba(6,182,212,0.14)',   label: 'Harita',  hedef: '/ekip-ilerlemesi' },
  admin:   { Icon: UserCheck,    renk: '#EF4444', bg: 'rgba(239,68,68,0.14)',   label: 'Admin',   hedef: '/admin'           },
  sistem:  { Icon: Bell,         renk: '#9CA3AF', bg: 'rgba(156,163,175,0.12)', label: 'Sistem',  hedef: '/panel'           },
};

function turBul(mesaj = '') {
  const m = mesaj.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (m.includes('yardim') || m.includes('talep') || m.includes('takildi')) return 'yardim';
  if (m.includes('kaynak') || m.includes('dokuman') || m.includes('dosya'))  return 'kaynak';
  if (m.includes('pano')   || m.includes('duyuru'))                          return 'pano';
  if (m.includes('gorev'))                                                    return 'gorev';
  if (m.includes('basvuru') || m.includes('uye') || m.includes('hesap'))     return 'admin';
  if (m.includes('konu') || m.includes('faz') || m.includes('harita'))       return 'harita';
  return 'sistem';
}

const FILTRELER = [
  { id: 'tumu',   label: 'Tümü'   },
  { id: 'yeni',   label: 'Yeni'   },
  { id: 'yardim', label: 'Yardım' },
  { id: 'pano',   label: 'Pano'   },
  { id: 'kaynak', label: 'Kaynak' },
  { id: 'gorev',  label: 'Görev'  },
  { id: 'harita', label: 'Harita' },
];

/* ── Bildirim kartı ─────────────────────────────────────────────────────── */
function BildirimKarti({ bildirim, orijinalOkundu, onClick }) {
  const tur = turBul(bildirim.mesaj);
  const { Icon, renk, bg } = TURLER[tur] ?? TURLER.sistem;
  const zaman = goreceliZaman(bildirim.olusturma_tarihi);
  const yeni = !orijinalOkundu;

  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        width: '100%', display: 'flex', alignItems: 'flex-start', gap: 14,
        padding: '14px 16px', textAlign: 'left', border: 'none', cursor: 'pointer',
        transition: 'background .15s',
        background: yeni
          ? 'rgba(16,185,129,0.04)'
          : 'transparent',
        borderBottom: '1px solid rgba(255,255,255,0.06)',
      }}
      onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.04)')}
      onMouseLeave={e => (e.currentTarget.style.background = yeni ? 'rgba(16,185,129,0.04)' : 'transparent')}
    >
      {/* İkon */}
      <div style={{
        position: 'relative', flexShrink: 0,
        width: 40, height: 40, borderRadius: 12,
        background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <Icon size={18} style={{ color: renk }} />
        {yeni && (
          <span style={{
            position: 'absolute', top: -3, right: -3,
            width: 10, height: 10, borderRadius: '50%',
            background: '#10B981',
            border: '2px solid rgba(11,13,18,0.95)',
          }} />
        )}
      </div>

      {/* İçerik */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{
          fontSize: 13.5, lineHeight: 1.5, margin: 0,
          color: yeni ? '#f4f6fb' : 'rgba(244,246,251,0.72)',
          fontWeight: yeni ? 500 : 400,
          wordBreak: 'break-word',
        }}>
          {bildirim.mesaj}
        </p>
        <div style={{ marginTop: 5, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span style={{
            fontSize: 11, fontWeight: 500, padding: '1px 7px', borderRadius: 99,
            background: bg, color: renk,
          }}>
            {TURLER[tur]?.label ?? 'Sistem'}
          </span>
          <span style={{ fontSize: 11, color: 'rgba(244,246,251,0.35)' }}>
            {bildirim.alici_isim || 'Sen'}
            {bildirim.alici_rol ? ` · ${bildirim.alici_rol}` : ''}
          </span>
          <span style={{ fontSize: 11, color: 'rgba(244,246,251,0.28)' }}>· {zaman}</span>
        </div>
      </div>

      {/* Ok */}
      <ChevronRight size={16} style={{ color: 'rgba(244,246,251,0.25)', flexShrink: 0, marginTop: 2 }} />
    </button>
  );
}

/* ── Ana sayfa ──────────────────────────────────────────────────────────── */
export default function Bildirimler() {
  const navigate = useNavigate();
  const [bildirimler, setBildirimler] = useState([]);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [aktifFiltre, setAktifFiltre] = useState('tumu');
  const filterRef = useRef(null);

  // İlk render'da okunmamış durumu sakla, API çağrısıyla sıfırlanmasın
  const orijinalOkunduRef = useRef({});

  useEffect(() => {
    let aktif = true;

    async function yukle() {
      try {
        const res = await api.get('/profil/bildirimler');
        if (!aktif) return;
        const veri = res.data;
        // Orijinal okundu durumunu kaydet
        veri.forEach((b) => { orijinalOkunduRef.current[b.id] = !!b.okundu; });
        setBildirimler(veri);
        // Okundu işareti arka planda
        api.put('/profil/bildirimler/oku').then(() => {
          window.dispatchEvent(new CustomEvent('bildirimler-okundu'));
        });
      } catch (err) {
        toast.error(err.response?.data?.hata || 'Bildirimler yüklenemedi');
      } finally {
        if (aktif) setYukleniyor(false);
      }
    }

    yukle();
    return () => { aktif = false; };
  }, []);

  const okunmamisSayisi = useMemo(
    () => Object.values(orijinalOkunduRef.current).filter((v) => !v).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bildirimler],
  );

  const filtrelenmis = useMemo(() => {
    if (aktifFiltre === 'tumu') return bildirimler;
    if (aktifFiltre === 'yeni') return bildirimler.filter((b) => !orijinalOkunduRef.current[b.id]);
    return bildirimler.filter((b) => turBul(b.mesaj) === aktifFiltre);
  }, [bildirimler, aktifFiltre]);

  if (yukleniyor) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
        <div style={{
          width: 32, height: 32, borderRadius: '50%',
          border: '3px solid rgba(16,185,129,0.25)', borderTopColor: '#10B981',
          animation: 'spin 0.7s linear infinite',
        }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  return (
    <div style={{ padding: '32px clamp(24px, 5vw, 64px)', maxWidth: 1040, margin: '0 auto' }}>

      {/* Başlık */}
      <div style={{ marginBottom: 24, display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, color: '#f4f6fb', margin: 0 }}>Bildirimler</h1>
          <p style={{ fontSize: 13, color: 'rgba(244,246,251,0.5)', marginTop: 4 }}>
            Ekipten gelen son hareketler ve duyurular
          </p>
        </div>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 7,
          borderRadius: 99, border: '1px solid rgba(255,255,255,0.10)',
          background: 'rgba(255,255,255,0.04)', padding: '6px 14px',
          fontSize: 12, color: okunmamisSayisi > 0 ? '#10B981' : 'rgba(244,246,251,0.4)',
          fontWeight: 500,
        }}>
          <CheckCheck size={14} />
          {okunmamisSayisi > 0 ? `${okunmamisSayisi} yeni bildirim` : 'Tümü okundu'}
        </div>
      </div>

      {/* Filtreler */}
      <div
        ref={filterRef}
        style={{
          display: 'flex', gap: 6, marginBottom: 20,
          overflowX: 'auto', paddingBottom: 4,
          scrollbarWidth: 'none', msOverflowStyle: 'none',
        }}
      >
        {FILTRELER.map(({ id, label }) => {
          const aktif = aktifFiltre === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setAktifFiltre(id)}
              style={{
                flexShrink: 0, padding: '6px 14px', borderRadius: 99,
                fontSize: 12, fontWeight: 500, cursor: 'pointer',
                transition: 'all .15s', border: 'none',
                background: aktif ? '#10B981' : 'rgba(255,255,255,0.06)',
                color: aktif ? '#03130d' : 'rgba(244,246,251,0.65)',
                boxShadow: aktif ? '0 4px 14px -4px rgba(16,185,129,0.6)' : 'none',
              }}
            >
              {label}
              {id === 'yeni' && okunmamisSayisi > 0 && (
                <span style={{
                  marginLeft: 6, background: aktif ? 'rgba(0,0,0,0.2)' : '#10B981',
                  color: aktif ? '#03130d' : '#03130d', borderRadius: 99,
                  padding: '0 5px', fontSize: 10, fontWeight: 700,
                }}>
                  {okunmamisSayisi}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Liste */}
      {filtrelenmis.length === 0 ? (
        <div style={{
          borderRadius: 16, border: '1px solid rgba(255,255,255,0.07)',
          background: 'rgba(255,255,255,0.025)',
          padding: '48px 24px', textAlign: 'center',
        }}>
          <div style={{
            margin: '0 auto 12px', width: 48, height: 48, borderRadius: 14,
            background: 'rgba(16,185,129,0.1)', display: 'flex',
            alignItems: 'center', justifyContent: 'center',
          }}>
            <Inbox size={22} style={{ color: '#10B981' }} />
          </div>
          <p style={{ fontSize: 14, fontWeight: 500, color: 'rgba(244,246,251,0.75)', margin: 0 }}>
            {aktifFiltre === 'yeni' ? 'Yeni bildirim yok' : 'Bildirim bulunamadı'}
          </p>
          <p style={{ fontSize: 12, color: 'rgba(244,246,251,0.35)', marginTop: 4 }}>
            {aktifFiltre === 'yeni'
              ? 'Tüm bildirimler okundu.'
              : 'Bu kategoride henüz bildirim yok.'}
          </p>
        </div>
      ) : (
        <div style={{
          borderRadius: 16, border: '1px solid rgba(255,255,255,0.07)',
          background: 'rgba(255,255,255,0.025)', overflow: 'hidden',
        }}>
          {filtrelenmis.map((bildirim, idx) => {
            const tur = turBul(bildirim.mesaj);
            const hedef = TURLER[tur]?.hedef ?? '/panel';
            const sonItem = idx === filtrelenmis.length - 1;
            return (
              <div key={bildirim.id} style={sonItem ? { borderBottom: 'none' } : {}}>
                <BildirimKarti
                  bildirim={bildirim}
                  orijinalOkundu={orijinalOkunduRef.current[bildirim.id]}
                  onClick={() => navigate(hedef)}
                />
              </div>
            );
          })}
        </div>
      )}

      {/* Alt bilgi */}
      {bildirimler.length > 0 && (
        <p style={{ marginTop: 16, textAlign: 'center', fontSize: 11, color: 'rgba(244,246,251,0.25)' }}>
          Son {bildirimler.length} bildirim gösteriliyor
        </p>
      )}
    </div>
  );
}
