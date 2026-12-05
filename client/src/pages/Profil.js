import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Camera, GitBranch, Link, Save } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import Avatar, { HAZIR_AVATARLAR } from '../components/Avatar';
import StyledName, { ISIM_EFEKTLERI, ISIM_RENKLERI } from '../components/StyledName';
import { ustAdminMi } from '../utils/ustAdmin';
import { ROZET_IKONLARI, VARSAYILAN_ROZET_IKON } from '../utils/rozetIkonlari';

export default function Profil() {
  const { kullanici, kullaniciyiGuncelle } = useAuth();
  const [searchParams] = useSearchParams();
  const ilkGiris = searchParams.get('ilk') === '1';

  const [form, setForm] = useState({ isim: '', hakkinda: '', isim_renk: '#10B981', isim_efekt: 'duz', github_url: '', linkedin_url: '' });
  const [sifreForm, setSifreForm] = useState({ eski_sifre: '', yeni_sifre: '', tekrar: '' });
  const [yukleniyor, setYukleniyor] = useState(false);
  const [fotoYukleniyor, setFotoYukleniyor] = useState(false);
  const [avatarKaydediliyor, setAvatarKaydediliyor] = useState('');
  const [rozetler, setRozetler] = useState([]);
  const fileRef = useRef(null);

  useEffect(() => {
    if (kullanici) {
      setForm({
        isim: kullanici.isim || '',
        hakkinda: kullanici.hakkinda || '',
        isim_renk: kullanici.isim_renk || '#10B981',
        isim_efekt: kullanici.isim_efekt || 'duz',
        github_url: kullanici.github_url || '',
        linkedin_url: kullanici.linkedin_url || '',
      });
    }
  }, [kullanici]);

  useEffect(() => {
    api.get('/profil/rozetler').then((res) => setRozetler(res.data)).catch(() => {});
  }, []);

  async function profilKaydet(e) {
    e.preventDefault();
    setYukleniyor(true);
    try {
      await api.put(`/uyeler/${kullanici.id}`, form);
      kullaniciyiGuncelle(form);
      toast.success('Profil güncellendi');
    } catch {
      toast.error('Güncelleme başarısız');
    } finally {
      setYukleniyor(false);
    }
  }

  async function sifreDegistir(e) {
    e.preventDefault();
    if (sifreForm.yeni_sifre !== sifreForm.tekrar) {
      toast.error('Şifreler eşleşmiyor');
      return;
    }
    setYukleniyor(true);
    try {
      await api.put('/auth/sifre-degistir', {
        eski_sifre: sifreForm.eski_sifre,
        yeni_sifre: sifreForm.yeni_sifre,
      });
      setSifreForm({ eski_sifre: '', yeni_sifre: '', tekrar: '' });
      kullaniciyiGuncelle({ ilk_giris: 0 });
      toast.success('Şifre güncellendi');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Hata');
    } finally {
      setYukleniyor(false);
    }
  }

  async function fotoYukle(e) {
    const dosya = e.target.files?.[0];
    if (!dosya) return;
    const fd = new FormData();
    fd.append('foto', dosya);
    setFotoYukleniyor(true);
    try {
      const res = await api.post('/profil/foto', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      kullaniciyiGuncelle({ profil_foto: res.data.url });
      toast.success('Profil fotoğrafı güncellendi');
    } catch {
      toast.error('Fotoğraf yüklenemedi');
    } finally {
      setFotoYukleniyor(false);
      e.target.value = '';
    }
  }

  async function avatarSec(avatarId) {
    setAvatarKaydediliyor(avatarId);
    try {
      const res = await api.put('/profil/avatar', { avatar: avatarId });
      kullaniciyiGuncelle({ profil_foto: res.data.url });
      toast.success('Avatar seçildi');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Avatar seçilemedi');
    } finally {
      setAvatarKaydediliyor('');
    }
  }

  return (
    <div className="p-4 sm:p-6 max-w-2xl mx-auto">
      {ilkGiris && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-6">
          <p className="text-amber-800 text-sm font-medium">
            İlk girişiniz! Güvenlik için şifrenizi değiştirmeniz gerekiyor.
          </p>
        </div>
      )}

      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Profil</h1>
        <p className="text-gray-500 text-sm mt-1">Hesap bilgilerinizi düzenleyin</p>
      </div>

      <div className="card p-4 sm:p-6 mb-4">
        <h2 className="font-semibold text-gray-800 mb-4">Profil Görseli</h2>
        <div className="flex items-start gap-5">
          <div className="relative shrink-0">
            <Avatar kullanici={kullanici} size={88} className="border-2 border-gray-200" />
            <button
              onClick={() => fileRef.current?.click()}
              disabled={fotoYukleniyor}
              className="absolute bottom-0 right-0 w-8 h-8 bg-white rounded-full border border-gray-200 flex items-center justify-center shadow-sm hover:bg-gray-50 disabled:opacity-60"
              title="Fotoğraf yükle"
            >
              <Camera size={14} className="text-gray-600" />
            </button>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm text-gray-500 mb-3">Fotoğraf yükleyebilir ya da hazır ikonlardan birini seçebilirsin.</p>
            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
              {HAZIR_AVATARLAR.map((avatar) => {
                const Icon = avatar.icon;
                const secili = kullanici?.profil_foto === avatar.id;
                return (
                  <button
                    key={avatar.id}
                    type="button"
                    onClick={() => avatarSec(avatar.id)}
                    disabled={avatarKaydediliyor === avatar.id}
                    className={`h-11 rounded-xl border flex items-center justify-center transition ${
                      secili ? 'border-[#185FA5] ring-2 ring-[#185FA5]/20 bg-blue-50' : 'border-gray-200 bg-white hover:bg-gray-50'
                    }`}
                    title={avatar.label}
                  >
                    {avatarKaydediliyor === avatar.id ? (
                      <span className="w-4 h-4 border-2 border-[#185FA5] border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <Icon size={20} style={{ color: avatar.renk }} />
                    )}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-gray-400 mt-3">Fotoğraf için JPG veya PNG, maksimum 2MB.</p>
          </div>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={fotoYukle} />
        </div>
      </div>

      <form onSubmit={profilKaydet} className="card p-4 sm:p-6 mb-4">
        <h2 className="font-semibold text-gray-800 mb-4">Kişisel Bilgiler</h2>
        <div className="space-y-4">
          <div>
            <label className="form-label">Ad Soyad</label>
            <input
              className="form-input"
              value={form.isim}
              onChange={(e) => setForm({ ...form, isim: e.target.value })}
            />
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.035] p-4">
            <div className="flex items-start justify-between gap-4 mb-3">
              <label className="form-label mb-0">İsim Stili</label>
              <div className="min-w-[210px] rounded-xl border border-white/10 bg-black/20 p-3">
                <div className="flex items-center gap-3">
                  <Avatar kullanici={{ ...kullanici, ...form }} size={34} />
                  <div className="min-w-0">
                    <StyledName kullanici={form} className="block truncate text-base font-semibold">
                      {form.isim || 'Önizleme'}
                    </StyledName>
                    <div className="text-[11px] text-white/42">Son aktivitelerde böyle görünür</div>
                  </div>
                </div>
                <div className="mt-3 rounded-lg border border-white/10 bg-white/[0.035] px-3 py-2 text-sm text-white/62">
                  <StyledName kullanici={form} className="font-semibold">
                    {form.isim || 'Önizleme'}
                  </StyledName>
                  <span> yeni bir konuyu tamamladı</span>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 mb-3">
              {ISIM_RENKLERI.map((renk) => (
                <button
                  key={renk}
                  type="button"
                  onClick={() => setForm({ ...form, isim_renk: renk })}
                  className={`h-8 w-8 rounded-full border transition ${form.isim_renk === renk ? 'ring-2 ring-white/70 ring-offset-2 ring-offset-[#101216]' : 'border-white/20'}`}
                  style={{ backgroundColor: renk }}
                  aria-label={`İsim rengi ${renk}`}
                />
              ))}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {ISIM_EFEKTLERI.map((efekt) => {
                const kilitli = efekt.anaAdmin && !ustAdminMi(kullanici);
                return (
                  <button
                    key={efekt.id}
                    type="button"
                    disabled={kilitli}
                    onClick={() => {
                      if (!kilitli) setForm({ ...form, isim_efekt: efekt.id });
                    }}
                    title={kilitli ? 'Sadece ana admin veya baba admin kullanabilir' : efekt.label}
                    className={`rounded-lg border px-2 py-2 text-xs transition ${
                      form.isim_efekt === efekt.id
                        ? 'border-[#10B981]/60 bg-[#10B981]/15 text-[#8EF0C7]'
                        : kilitli
                          ? 'border-white/10 bg-white/[0.02] text-white/30 cursor-not-allowed'
                          : 'border-white/10 bg-white/[0.035] text-white/65 hover:bg-white/[0.06]'
                    }`}
                  >
                    {efekt.label}
                    {kilitli && <span className="ml-1 text-[10px] text-white/25">kilitli</span>}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <label className="form-label">Hakkında</label>
            <textarea
              className="form-input resize-none"
              rows={3}
              value={form.hakkinda}
              onChange={(e) => setForm({ ...form, hakkinda: e.target.value })}
              placeholder="Kendinizden kısaca bahsedin..."
            />
          </div>
          <div>
            <label className="form-label">Bağlantılar</label>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <GitBranch size={16} className="text-gray-400 shrink-0" />
                <input
                  className="form-input"
                  value={form.github_url}
                  onChange={(e) => setForm({ ...form, github_url: e.target.value })}
                  placeholder="https://github.com/kullaniciadiniz"
                />
              </div>
              <div className="flex items-center gap-2">
                <Link size={16} className="text-blue-400 shrink-0" />
                <input
                  className="form-input"
                  value={form.linkedin_url}
                  onChange={(e) => setForm({ ...form, linkedin_url: e.target.value })}
                  placeholder="https://linkedin.com/in/kullaniciadiniz"
                />
              </div>
            </div>
          </div>
          <div className="pt-1 flex items-center gap-3 bg-gray-50 rounded-lg px-3 py-2">
            <span className="text-sm text-gray-600">Rol:</span>
            <span className="text-sm font-medium text-gray-800">{kullanici?.rol_isim || 'Atanmamış'}</span>
          </div>
        </div>
        <button type="submit" disabled={yukleniyor} className="btn-primary mt-4">
          <Save size={14} /> Kaydet
        </button>
      </form>

      <div className="card p-4 sm:p-6 mb-4">
        <h2 className="font-semibold text-gray-800 mb-4">Rozetler</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {rozetler.map((rozet) => {
            const Icon = ROZET_IKONLARI[rozet.ikon] || VARSAYILAN_ROZET_IKON;
            return (
              <div
                key={rozet.id}
                className={`relative overflow-hidden rounded-xl border p-3 flex items-center gap-3 transition-all ${
                  rozet.kazanildi
                    ? 'border-[#10B981]/45 bg-[#10B981]/10 shadow-[0_0_24px_rgba(16,185,129,0.18)] ring-1 ring-[#10B981]/20'
                    : 'bg-gray-50 border-gray-100 opacity-45 grayscale'
                }`}
              >
                {rozet.kazanildi && (
                  <span className="absolute right-2 top-2 rounded-full border border-[#10B981]/35 bg-[#10B981]/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#6EE7B7]">
                    Kazanıldı
                  </span>
                )}
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${rozet.kazanildi ? 'shadow-lg' : ''}`}
                  style={{ backgroundColor: rozet.kazanildi ? rozet.renk + '30' : rozet.renk + '18', color: rozet.renk }}
                >
                  <Icon size={20} />
                </div>
                <div className="min-w-0 pr-16">
                  <div className={`font-semibold ${rozet.kazanildi ? 'text-gray-100' : 'text-gray-500'}`}>{rozet.ad}</div>
                  <div className={`text-xs ${rozet.kazanildi ? 'text-[#A7F3D0]' : 'text-gray-400'}`}>
                    {rozet.kazanildi ? 'Başarı açıldı' : rozet.aciklama}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <form onSubmit={sifreDegistir} className="card p-4 sm:p-6">
        <h2 className="font-semibold text-gray-800 mb-4">
          Şifre Değiştir
          {ilkGiris && <span className="ml-2 badge-amber text-xs">İlk giriş</span>}
        </h2>
        <div className="space-y-3">
          {!kullanici?.ilk_giris && (
            <div>
              <label className="form-label">Mevcut Şifre</label>
              <input
                className="form-input"
                type="password"
                value={sifreForm.eski_sifre}
                onChange={(e) => setSifreForm({ ...sifreForm, eski_sifre: e.target.value })}
              />
            </div>
          )}
          <div>
            <label className="form-label">Yeni Şifre</label>
            <input
              className="form-input"
              type="password"
              value={sifreForm.yeni_sifre}
              onChange={(e) => setSifreForm({ ...sifreForm, yeni_sifre: e.target.value })}
              placeholder="En az 6 karakter"
            />
          </div>
          <div>
            <label className="form-label">Yeni Şifre (tekrar)</label>
            <input
              className="form-input"
              type="password"
              value={sifreForm.tekrar}
              onChange={(e) => setSifreForm({ ...sifreForm, tekrar: e.target.value })}
            />
          </div>
        </div>
        <button type="submit" disabled={yukleniyor} className="btn-primary mt-4">
          <Save size={14} /> Şifreyi Güncelle
        </button>
      </form>
    </div>
  );
}
