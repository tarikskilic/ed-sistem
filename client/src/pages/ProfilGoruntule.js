import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, GitBranch, Link as LinkIcon, Lock } from 'lucide-react';
import api from '../api/client';
import Avatar from '../components/Avatar';
import StyledName from '../components/StyledName';
import { ROZET_IKONLARI, VARSAYILAN_ROZET_IKON } from '../utils/rozetIkonlari';

export default function ProfilGoruntule() {
  const { id } = useParams();
  const [profil, setProfil] = useState(null);
  const [yukleniyor, setYukleniyor] = useState(true);

  useEffect(() => {
    setYukleniyor(true);
    api.get(`/profil/u/${id}`)
      .then((res) => setProfil(res.data))
      .catch(() => setProfil(null))
      .finally(() => setYukleniyor(false));
  }, [id]);

  if (yukleniyor) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="w-8 h-8 border-4 border-[#10B981] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!profil) {
    return (
      <div className="p-4 sm:p-6 max-w-4xl mx-auto">
        <p className="text-gray-400">Profil bulunamadı.</p>
      </div>
    );
  }

  const { kullanici, istatistik = {}, rozetler = [] } = profil;

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto">
      <Link to="/ekip-ilerlemesi" className="inline-flex items-center gap-2 text-sm text-gray-400 hover:text-white mb-6">
        <ArrowLeft size={16} />
        Ekip ilerlemesine dön
      </Link>

      <div className="card p-4 sm:p-6 mb-5">
        <div className="flex flex-col md:flex-row md:items-center gap-5">
          <Avatar kullanici={kullanici} size={88} />
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-3xl font-bold">
                <StyledName kullanici={kullanici} />
              </h1>
              {kullanici.gizli_gorunum && (
                <span className="inline-flex items-center gap-1 rounded-full border border-yellow-500/30 bg-yellow-500/10 px-3 py-1 text-xs font-semibold text-yellow-300">
                  <Lock size={13} />
                  Gizli profil
                </span>
              )}
            </div>
            <p className="text-gray-400 mt-1">{kullanici.rol_isim || 'Rol yok'}</p>
            {kullanici.hakkinda ? (
              <p className="text-gray-300 mt-4 max-w-2xl">{kullanici.hakkinda}</p>
            ) : (
              <p className="text-gray-500 mt-4 max-w-2xl">
                {kullanici.gizli_gorunum ? 'Bu üye gizli profilde görünüyor.' : 'Henüz hakkında bilgisi eklenmemiş.'}
              </p>
            )}
            {(kullanici.github_url || kullanici.linkedin_url) && (
              <div className="flex items-center gap-3 mt-4">
                {kullanici.github_url && (
                  <a href={kullanici.github_url} target="_blank" rel="noreferrer"
                    className="flex items-center gap-1.5 text-sm text-gray-400 hover:text-white transition-colors">
                    <GitBranch size={16} /> GitHub
                  </a>
                )}
                {kullanici.linkedin_url && (
                  <a href={kullanici.linkedin_url} target="_blank" rel="noreferrer"
                    className="flex items-center gap-1.5 text-sm text-blue-400 hover:text-blue-300 transition-colors">
                    <LinkIcon size={16} /> LinkedIn
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-5">
        <div className="card p-5">
          <p className="text-sm text-gray-400">Tamamlanan</p>
          <p className="text-2xl font-bold text-white mt-1">{istatistik.tamamlanan_konu}/{istatistik.toplam_konu}</p>
        </div>
        <div className="card p-5">
          <p className="text-sm text-gray-400">İlerleme</p>
          <p className="text-2xl font-bold text-[#10B981] mt-1">%{istatistik.yuzde}</p>
        </div>
        <div className="card p-5">
          <p className="text-sm text-gray-400">Kaynak katkısı</p>
          <p className="text-2xl font-bold text-white mt-1">{istatistik.kaynak_sayisi}</p>
        </div>
        <div className="card p-5">
          <p className="text-sm text-gray-400">Yardım ettiği</p>
          <p className="text-2xl font-bold text-white mt-1">{istatistik.yardim_sayisi}</p>
        </div>
      </div>

      <div className="card p-5 mb-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold text-white">Genel ilerleme</h2>
          <span className="text-sm text-gray-400">%{istatistik.yuzde}</span>
        </div>
        <div className="h-3 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full transition-all"
            style={{ width: `${istatistik.yuzde}%`, backgroundColor: kullanici.rol_renk || '#10B981' }}
          />
        </div>
      </div>

      <div className="card p-5">
        <h2 className="font-semibold text-white mb-4">Rozetler</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {rozetler.map((rozet) => {
            const Icon = ROZET_IKONLARI[rozet.ikon] || VARSAYILAN_ROZET_IKON;
            return (
              <div
                key={rozet.id}
                className={`relative overflow-hidden rounded-lg border p-4 transition-all ${
                  rozet.kazanildi
                    ? 'border-[#10B981]/45 bg-[#10B981]/10 shadow-[0_0_24px_rgba(16,185,129,0.18)] ring-1 ring-[#10B981]/20'
                    : 'border-white/10 bg-black/20 opacity-45 grayscale'
                }`}
              >
                {rozet.kazanildi && (
                  <span className="absolute right-2 top-2 rounded-full border border-[#10B981]/35 bg-[#10B981]/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#6EE7B7]">
                    Kazanıldı
                  </span>
                )}
                <div
                  className={`w-11 h-11 rounded-full flex items-center justify-center mb-3 ${rozet.kazanildi ? 'shadow-lg' : ''}`}
                  style={{ backgroundColor: rozet.kazanildi ? `${rozet.renk}36` : `${rozet.renk}26`, color: rozet.renk }}
                >
                  <Icon size={20} />
                </div>
                <p className={`font-semibold ${rozet.kazanildi ? 'text-white' : 'text-gray-500'}`}>{rozet.ad}</p>
                <p className={`text-xs mt-1 ${rozet.kazanildi ? 'text-[#A7F3D0]' : 'text-gray-400'}`}>
                  {rozet.kazanildi ? 'Başarı açıldı' : rozet.aciklama}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
