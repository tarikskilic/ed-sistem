import { useState, useEffect } from 'react';
import { CheckCircle, ClipboardList, Users, BookOpen, Megaphone, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import { goreceliZaman } from '../utils/tarih';
import Avatar from '../components/Avatar';
import StyledName from '../components/StyledName';
import { kullaniciRolEtiketi } from '../utils/kullaniciEtiketi';
import { moduGridMi, sistemBilgisi } from '../utils/sistemler';

function MetrikKart({ icon: Icon, renk, baslik, deger, alt }) {
  return (
    <div className="card p-5 flex items-center gap-4">
      <div className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: renk + '15' }}>
        <Icon size={22} style={{ color: renk }} />
      </div>
      <div>
        <div className="text-2xl font-bold text-gray-900">{deger}</div>
        <div className="text-sm text-gray-500">{baslik}</div>
        {alt && <div className="text-xs text-gray-400 mt-0.5">{alt}</div>}
      </div>
    </div>
  );
}

function aktiviteMesajiniTemizle(mesaj = '', kullaniciIsim = '') {
  if (!kullaniciIsim) return mesaj;
  return mesaj.startsWith(`${kullaniciIsim} `)
    ? mesaj.slice(kullaniciIsim.length + 1)
    : mesaj;
}

function AktiviteItem({ aktivite, aktifKullanici, onSil }) {
  const zaman = goreceliZaman(aktivite.olusturma_tarihi);
  const gizli = aktivite.isim_gizli && !aktivite.admin;
  const kendiAktivitem = aktivite.kullanici_id === aktifKullanici?.id;
  const kaynakKullanici = kendiAktivitem
    ? { ...aktivite, ...aktifKullanici, kullanici_isim: aktifKullanici.isim }
    : aktivite;
  const gorunenKullanici = gizli
    ? { isim: 'Gizli Üye', profil_foto: null }
    : {
      isim: kaynakKullanici.kullanici_isim || kaynakKullanici.isim || 'Sistem',
      profil_foto: kaynakKullanici.profil_foto,
      isim_renk: kaynakKullanici.isim_renk,
      isim_efekt: kaynakKullanici.isim_efekt,
      rol_renk: kaynakKullanici.rol_renk,
    };
  const mesaj = aktiviteMesajiniTemizle(aktivite.mesaj, aktivite.kullanici_isim || gorunenKullanici.isim);

  return (
    <div className="flex items-start gap-3 py-3 border-b border-gray-50 last:border-0">
      <Avatar kullanici={gorunenKullanici} size={38} className="shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <StyledName kullanici={gorunenKullanici} className="text-sm font-semibold" />
          {kaynakKullanici.rol_isim && !gizli && (
            <span
              className="rounded-full px-2 py-0.5 text-[11px] font-medium"
              style={{
                backgroundColor: `${kaynakKullanici.rol_renk || '#10B981'}22`,
                color: kaynakKullanici.rol_renk || '#8EF0C7',
              }}
            >
              {kaynakKullanici.rol_isim}
            </span>
          )}
          <span className="text-xs text-gray-400">{zaman}</span>
        </div>
        <p className="text-sm text-gray-700 mt-1">{mesaj}</p>
      </div>
      {aktifKullanici?.admin && (
        <button
          type="button"
          onClick={() => onSil(aktivite)}
          className="shrink-0 rounded-lg p-1.5 text-gray-500 hover:bg-red-500/10 hover:text-red-300 transition-colors"
          title="Aktiviteyi sil"
        >
          <Trash2 size={14} />
        </button>
      )}
    </div>
  );
}

export default function Panel() {
  const { kullanici, aktifSistem } = useAuth();
  const [veri, setVeri] = useState(null);
  const [aktiviteler, setAktiviteler] = useState([]);
  const [ekip, setEkip] = useState([]);
  const [duyurular, setDuyurular] = useState({ global: null, grup: null });
  const [yukleniyor, setYukleniyor] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get('/admin/istatistik').catch(() => ({ data: {} })),
      api.get('/profil/aktiviteler').catch(() => ({ data: [] })),
      moduGridMi(aktifSistem) ? Promise.resolve({ data: [] }) : api.get('/harita/ilerleme/ekip').catch(() => ({ data: [] })),
      api.get('/duyurular/aktif').catch(() => ({ data: { global: null, grup: null } })),
      !moduGridMi(aktifSistem) && kullanici?.rol_id ? api.get('/harita').catch(() => ({ data: null })) : Promise.resolve({ data: null }),
    ]).then(([ist, akt, ekipRes, duyuruRes, harita]) => {
      setVeri({ istatistik: ist.data, harita: harita.data });
      setAktiviteler(akt.data);
      setEkip(ekipRes.data);
      setDuyurular(duyuruRes.data || { global: null, grup: null });
    }).finally(() => setYukleniyor(false));
  }, [kullanici?.id, kullanici?.rol_id, aktifSistem]);

  async function aktiviteSil(aktivite) {
    if (!window.confirm('Bu aktivite kaydini silmek istedigine emin misin?')) return;
    try {
      await api.delete(`/profil/aktiviteler/${aktivite.id}`);
      setAktiviteler((prev) => prev.filter((a) => a.id !== aktivite.id));
    } catch (err) {
      alert(err.response?.data?.hata || 'Aktivite silinemedi');
    }
  }

  if (yukleniyor) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="w-8 h-8 border-4 border-[#185FA5] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const harita = veri?.harita;
  let toplamKonu = 0;
  let tamamlanan = 0;
  let aktifFaz = null;

  if (harita) {
    for (const faz of harita.fazlar) {
      toplamKonu += faz.konular.length;
      tamamlanan += faz.konular.filter((k) => k.durum === 'tamamlandi').length;
    }
    aktifFaz = harita.fazlar.find((f) => f.konular.some((k) => k.durum !== 'tamamlandi'));
  }

  const ilerlemeYuzde = toplamKonu > 0 ? Math.round((tamamlanan / toplamKonu) * 100) : 0;

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto">
      {/* Üst başlık */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">
          Hoş geldin, {kullanici?.isim} 👋
        </h1>
        <p className="text-gray-500 text-sm mt-1">
          {kullaniciRolEtiketi(kullanici)} · {sistemBilgisi(aktifSistem).marka}
        </p>
      </div>

      {(duyurular.global || duyurular.grup) && (
        <div className="mb-6 space-y-3">
          {duyurular.global && (
            <div className="rounded-2xl border border-[#10B981]/25 bg-[#10B981]/10 p-4 shadow-[0_18px_55px_-34px_rgba(16,185,129,0.9)]">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#10B981]/15 text-[#8EF0C7] flex items-center justify-center shrink-0">
                  <Megaphone size={20} />
                </div>
                <div className="min-w-0">
                  <div className="text-xs uppercase tracking-wide text-[#8EF0C7] font-semibold">Genel duyuru</div>
                  <p className="text-gray-100 font-medium mt-1">{duyurular.global.icerik}</p>
                  <p className="text-xs text-gray-500 mt-2">{duyurular.global.admin_isim || 'Admin'} tarafından yayınlandı</p>
                </div>
              </div>
            </div>
          )}
          {duyurular.grup && (
            <div
              className="rounded-2xl border p-4"
              style={{
                borderColor: `${duyurular.grup.grup_renk || '#185FA5'}40`,
                backgroundColor: `${duyurular.grup.grup_renk || '#185FA5'}12`,
              }}
            >
              <div className="flex items-start gap-3">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: `${duyurular.grup.grup_renk || '#185FA5'}20`, color: duyurular.grup.grup_renk || '#185FA5' }}
                >
                  <Megaphone size={20} />
                </div>
                <div className="min-w-0">
                  <div className="text-xs uppercase tracking-wide font-semibold" style={{ color: duyurular.grup.grup_renk || '#185FA5' }}>
                    {duyurular.grup.grup_isim || 'Ekip'} duyurusu
                  </div>
                  <p className="text-gray-100 font-medium mt-1">{duyurular.grup.icerik}</p>
                  <p className="text-xs text-gray-500 mt-2">{duyurular.grup.admin_isim || 'Lider'} tarafından yayınlandı</p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Metrik kartlar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
        {harita && (
          <MetrikKart
            icon={BookOpen}
            renk="#185FA5"
            baslik="Eğitim İlerlemesi"
            deger={`${tamamlanan}/${toplamKonu}`}
            alt={`%${ilerlemeYuzde} tamamlandı`}
          />
        )}
        <MetrikKart
          icon={Users}
          renk="#0F6E56"
          baslik="Ekip Üyeleri"
          deger={ekip.length}
          alt="aktif üye"
        />
        {kullanici?.admin && (
          <MetrikKart
            icon={ClipboardList}
            renk="#854F0B"
            baslik="Aktif Görevler"
            deger={veri?.istatistik?.aktif_gorev ?? '—'}
          />
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Aktif faz konuları */}
        {aktifFaz && (
          <div className="card p-5">
            <h2 className="font-semibold text-gray-900 mb-1">Aktif Faz</h2>
            <p className="text-xs text-gray-500 mb-4">
              Faz {aktifFaz.numara}: {aktifFaz.baslik}
            </p>
            <div className="space-y-2">
              {aktifFaz.konular.slice(0, 5).map((konu) => (
                <div key={konu.id} className="flex items-center gap-3">
                  <CheckCircle
                    size={16}
                    className={konu.durum === 'tamamlandi' ? 'text-[#0F6E56]' : 'text-gray-200'}
                  />
                  <span className={`text-sm ${konu.durum === 'tamamlandi' ? 'line-through text-gray-400' : 'text-gray-700'}`}>
                    {konu.numara} {konu.baslik}
                  </span>
                  {konu.durum === 'devam' && (
                    <span className="badge-blue text-xs ml-auto">devam</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Ekip durumu */}
        <div className="card p-5">
          <h2 className="font-semibold text-gray-900 mb-4">Ekip Durumu</h2>
          <div className="space-y-3">
            {ekip.slice(0, 6).map((uye) => (
              <div key={uye.id} className="flex items-center gap-3">
                <Avatar kullanici={uye} size={32} className="shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-medium text-gray-700 truncate">
                      {uye.isim || `${uye.rol_isim} Üyesi`}
                    </span>
                    <span className="text-xs text-gray-400 ml-2 shrink-0">%{uye.yuzde}</span>
                  </div>
                  <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${uye.yuzde}%`, backgroundColor: uye.rol_renk || '#185FA5' }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Son aktiviteler */}
        {!kullanici?.misafir && (
        <div className="card p-5 lg:col-span-2">
          <h2 className="font-semibold text-gray-900 mb-2">Son Aktiviteler</h2>
          {aktiviteler.length === 0 ? (
            <p className="text-sm text-gray-400 py-4 text-center">Henüz aktivite yok</p>
          ) : (
            <div>
              {aktiviteler.map((a) => (
                <AktiviteItem key={a.id} aktivite={a} aktifKullanici={kullanici} onSil={aktiviteSil} />
              ))}
            </div>
          )}
        </div>
        )}
      </div>
    </div>
  );
}
