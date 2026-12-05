import { useState, useEffect } from 'react';
import {
  Check, X, Trash2, Edit2, Plus, UserCheck, Users, UsersRound, ClipboardList, Tag, Megaphone,
  Server, HardDrive, Activity, GitBranch, Cpu, RefreshCw, Archive, Download, Cloud,
  GitCommit, ExternalLink, AlertCircle,
} from 'lucide-react';
import api from '../api/client';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import GruplarSekmesi from './admin/GruplarSekmesi';
import { ustAdminMi, anaAdminMi, anaAdminDevredilebilirMi } from '../utils/ustAdmin';
import { MISAFIR_SAYFALARI } from '../utils/misafirYetkileri';
import { SISTEMLER, SISTEM_LISTESI } from '../utils/sistemler';
import { goreceliZaman, cevrimiciMi, sqliteTarihiOku } from '../utils/tarih';

const SMU_HARITA_DOSYA = 'smu_harita.json';

function SonGirisGosterge({ sonGiris }) {
  if (!sonGiris) {
    return <div className="text-[11px] text-gray-400 mt-0.5">Henüz giriş yok</div>;
  }
  const cevrimici = cevrimiciMi(sonGiris);
  const tarih = sqliteTarihiOku(sonGiris);
  const saat = tarih.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  const gun = tarih.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit' });
  return (
    <div className={`flex items-center gap-1 text-[11px] mt-0.5 ${cevrimici ? 'text-emerald-600' : 'text-gray-400'}`}>
      <span className={`inline-block w-1.5 h-1.5 rounded-full shrink-0 ${cevrimici ? 'bg-emerald-500' : 'bg-gray-300'}`} />
      <span>
        {cevrimici ? 'Çevrimiçi' : goreceliZaman(sonGiris)}
        {' '}
        <span className="text-gray-400">({saat} {gun})</span>
      </span>
    </div>
  );
}

// --- Başvurular sekmesi ---
function BasvurularSekmesi() {
  const { aktifSistem } = useAuth();
  const [basvurular, setBasvurular] = useState([]);
  const [roller, setRoller] = useState([]);
  const [secili, setSecili] = useState(null);
  const [form, setForm] = useState({ kullanici_adi: '', sifre: '', rol_id: '' });
  const [yukleniyor, setYukleniyor] = useState(true);

  useEffect(() => {
    Promise.all([api.get('/admin/basvurular'), api.get('/roller')]).then(([b, r]) => {
      setBasvurular(b.data);
      setRoller(r.data);
      if (r.data.length > 0) setForm((f) => ({ ...f, rol_id: r.data[0].id }));
    }).catch(() => {
      setBasvurular([]);
      setRoller([]);
    }).finally(() => setYukleniyor(false));
  }, []);

  async function onayla(b) {
    if (!form.kullanici_adi || !form.sifre) {
      toast.error('Kullanıcı adı ve şifre gerekli');
      return;
    }
    try {
      await api.post('/uyeler', {
        isim: b.isim,
        kullanici_adi: form.kullanici_adi,
        sifre: form.sifre,
        rol_id: Number(form.rol_id),
        basvuru_id: b.id,
        sistem_yetkileri: [aktifSistem || SISTEMLER.TEKNOFEST],
      });
      setBasvurular((prev) => prev.filter((x) => x.id !== b.id));
      setSecili(null);
      setForm({ kullanici_adi: '', sifre: '', rol_id: roller[0]?.id || '' });
      toast.success('Üye oluşturuldu');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Hata');
    }
  }

  async function reddet(id) {
    try {
      await api.put(`/admin/basvurular/${id}/reddet`);
      setBasvurular((prev) => prev.filter((x) => x.id !== id));
      toast.success('Başvuru reddedildi');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Başvuru reddedilemedi');
    }
  }

  if (yukleniyor) return <div className="py-8 text-center text-gray-400">Yükleniyor...</div>;

  return (
    <div className="space-y-3">
      {basvurular.length === 0 && (
        <div className="text-center py-12 text-gray-400">Bekleyen başvuru yok</div>
      )}
      {basvurular.map((b) => (
        <div key={b.id} className="card p-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1">
              <div className="font-medium text-gray-900">{b.isim}</div>
              <div className="text-sm text-gray-500">{b.eposta}</div>
              {b.neden && <p className="text-sm text-gray-600 mt-2 bg-gray-50 rounded-lg p-3">{b.neden}</p>}
            </div>
            <div className="flex gap-2 shrink-0">
              <button onClick={() => setSecili(secili?.id === b.id ? null : b)} className="btn-success text-xs">
                <UserCheck size={14} /> Onayla
              </button>
              <button onClick={() => reddet(b.id)} className="btn-danger text-xs">
                <X size={14} /> Reddet
              </button>
            </div>
          </div>

          {secili?.id === b.id && (
            <div className="mt-4 pt-4 border-t border-gray-100 grid grid-cols-3 gap-3">
              <div>
                <label className="form-label">Kullanıcı Adı</label>
                <input
                  className="form-input"
                  value={form.kullanici_adi}
                  onChange={(e) => setForm({ ...form, kullanici_adi: e.target.value })}
                  placeholder="kadi"
                />
              </div>
              <div>
                <label className="form-label">Şifre</label>
                <input
                  className="form-input"
                  type="text"
                  value={form.sifre}
                  onChange={(e) => setForm({ ...form, sifre: e.target.value })}
                  placeholder="Geçici şifre"
                />
              </div>
              <div>
                <label className="form-label">Rol</label>
                <select
                  className="form-input"
                  value={form.rol_id}
                  onChange={(e) => setForm({ ...form, rol_id: e.target.value })}
                >
                  {roller.map((r) => <option key={r.id} value={r.id}>{r.isim}</option>)}
                </select>
              </div>
              <div className="col-span-3">
                <button onClick={() => onayla(b)} className="btn-success text-sm">
                  <Check size={14} /> Hesabı Oluştur
                </button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

// --- Üyeler sekmesi ---
function UyelerSekmesi() {
  const { kullanici, kullaniciyiGuncelle, aktifSistem } = useAuth();
  const [uyeler, setUyeler] = useState([]);
  const [roller, setRoller] = useState([]);
  const [epostaDuzenleId, setEpostaDuzenleId] = useState(null);
  const [epostaDuzenleForm, setEpostaDuzenleForm] = useState('');
  const [ekleAcik, setEkleAcik] = useState(false);
  const [ekleniyor, setEkleniyor] = useState(false);
  const [yeniUye, setYeniUye] = useState({
    isim: '',
    kullanici_adi: '',
    sifre: '',
    rol_id: '',
    admin: false,
    misafir: false,
    misafir_yetkiler: [],
    sistem_yetkileri: [aktifSistem || SISTEMLER.TEKNOFEST],
    haritalar: [],
  });

  const haritaSecenekleri = roller
    .filter((rol) => rol.harita_dosya)
    .map((rol) => ({ dosya: rol.harita_dosya, baslik: rol.isim }));

  function smuSifresiGerekirseIste(haritalar, mevcutHaritalar = []) {
    const smuYeniEkleniyor = (haritalar || []).includes(SMU_HARITA_DOSYA)
      && !(mevcutHaritalar || []).includes(SMU_HARITA_DOSYA);
    if (!smuYeniEkleniyor || ustAdminMi(kullanici)) return undefined;
    const sifre = window.prompt('SMU haritasını atamak için şifre girin');
    if (!sifre) return null;
    return sifre;
  }

  useEffect(() => {
    api.get('/uyeler')
      .then((res) => setUyeler(res.data))
      .catch((err) => {
        setUyeler([]);
        toast.error(err.response?.data?.hata || 'Üyeler yüklenemedi');
      });

    api.get('/roller')
      .then((res) => {
        setRoller(res.data);
        if (res.data.length > 0) setYeniUye((prev) => ({ ...prev, rol_id: prev.rol_id || '' }));
      })
      .catch((err) => {
        setRoller([]);
        toast.error(err.response?.data?.hata || 'Roller yüklenemedi');
      });
  }, [aktifSistem]);

  function formuSifirla() {
    setYeniUye({
      isim: '',
      kullanici_adi: '',
      sifre: '',
      rol_id: roller[0]?.id || '',
      admin: false,
      misafir: false,
      misafir_yetkiler: [],
      sistem_yetkileri: [aktifSistem || SISTEMLER.TEKNOFEST],
      haritalar: [],
    });
  }

  async function uyeEkle() {
    const rolGerekli = aktifSistem === SISTEMLER.TEKNOFEST && !yeniUye.misafir;
    if (!yeniUye.isim.trim() || !yeniUye.kullanici_adi.trim() || !yeniUye.sifre || (rolGerekli && !yeniUye.rol_id)) {
      toast.error('Isim, kullanici adi, sifre ve Teknofest normal uyeleri icin rol gerekli');
      return;
    }
    if (!yeniUye.admin && (!yeniUye.sistem_yetkileri || yeniUye.sistem_yetkileri.length === 0)) {
      toast.error('En az bir sistem secilmeli');
      return;
    }

    setEkleniyor(true);
    try {
      const smuSifre = smuSifresiGerekirseIste(yeniUye.haritalar);
      if (smuSifre === null) return;
      const res = await api.post('/uyeler', {
        isim: yeniUye.isim.trim(),
        kullanici_adi: yeniUye.kullanici_adi.trim(),
        sifre: yeniUye.sifre,
        rol_id: yeniUye.rol_id ? Number(yeniUye.rol_id) : null,
        admin: yeniUye.admin,
        misafir: yeniUye.misafir,
        misafir_yetkiler: yeniUye.misafir_yetkiler,
        sistem_yetkileri: yeniUye.sistem_yetkileri,
        haritalar: yeniUye.haritalar,
        smu_harita_sifre: smuSifre,
      });
      const rol = yeniUye.rol_id ? roller.find((r) => r.id === Number(yeniUye.rol_id)) : null;
      setUyeler((prev) => [
        {
          id: res.data.id,
          isim: yeniUye.isim.trim(),
          kullanici_adi: yeniUye.kullanici_adi.trim(),
          rol_id: yeniUye.rol_id ? Number(yeniUye.rol_id) : null,
          rol_isim: rol?.isim,
          rol_renk: rol?.renk,
          admin: yeniUye.admin ? 1 : 0,
          ana_admin: 0,
          misafir: yeniUye.misafir ? 1 : 0,
          misafir_yetkiler: yeniUye.misafir ? yeniUye.misafir_yetkiler : [],
          sistem_yetkileri: yeniUye.sistem_yetkileri,
          haritalar: haritaSecenekleri
            .filter((h) => yeniUye.haritalar.includes(h.dosya) || h.dosya === rol?.harita_dosya)
            .map((h) => ({ harita_dosya: h.dosya, baslik: h.baslik })),
          aktif: 1,
          isim_gizli: 0,
        },
        ...prev,
      ]);
      formuSifirla();
      setEkleAcik(false);
      toast.success('Üye eklendi');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Üye eklenemedi');
    } finally {
      setEkleniyor(false);
    }
  }

  async function rolDegistir(id, rol_id) {
    const yeniRolId = rol_id ? Number(rol_id) : null;
    const rol = roller.find((r) => r.id === yeniRolId);
    const uye = uyeler.find((u) => u.id === id);
    const mevcutHaritalar = (uye?.haritalar || []).map((h) => h.harita_dosya);
    const haritalar = rol?.harita_dosya && !mevcutHaritalar.includes(rol.harita_dosya)
      ? [rol.harita_dosya, ...mevcutHaritalar]
      : mevcutHaritalar;
    const smuSifre = smuSifresiGerekirseIste(haritalar, mevcutHaritalar);
    if (smuSifre === null) return;
    await api.put(`/uyeler/${id}`, { rol_id: yeniRolId, haritalar, smu_harita_sifre: smuSifre });
    setUyeler((prev) => prev.map((u) => u.id === id ? {
      ...u,
      rol_id: yeniRolId,
      rol_isim: rol?.isim,
      rol_renk: rol?.renk,
      haritalar: haritaSecenekleri
        .filter((h) => haritalar.includes(h.dosya))
        .map((h) => ({ harita_dosya: h.dosya, baslik: h.baslik })),
    } : u));
    toast.success('Rol güncellendi');
  }

  async function aktifToggle(uye) {
    try {
      await api.put(`/uyeler/${uye.id}`, { aktif: !uye.aktif });
      setUyeler((prev) => prev.map((u) => u.id === uye.id ? { ...u, aktif: !u.aktif } : u));
      toast.success(uye.aktif ? 'Üye pasif yapıldı' : 'Üye aktif edildi');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Durum güncellenemedi');
    }
  }

  async function sil(id) {
    if (!window.confirm('Bu üyeyi silmek istediğine emin misin?')) return;
    try {
      await api.delete(`/uyeler/${id}`);
      setUyeler((prev) => prev.filter((u) => u.id !== id));
      toast.success('Üye silindi');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Üye silinemedi');
    }
  }

  async function isimGizliToggle(uye) {
    try {
      await api.put(`/uyeler/${uye.id}`, { isim_gizli: !uye.isim_gizli });
      setUyeler((prev) => prev.map((u) => u.id === uye.id ? { ...u, isim_gizli: !u.isim_gizli } : u));
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Gizlilik güncellenemedi');
    }
  }

  function epostaDuzenleBaslat(uye) {
    setEpostaDuzenleId(uye.id);
    setEpostaDuzenleForm(uye.eposta || '');
  }

  function epostaDuzenleIptal() {
    setEpostaDuzenleId(null);
    setEpostaDuzenleForm('');
  }

  async function epostaKaydet(uye) {
    const yeni = epostaDuzenleForm.trim();
    if ((uye.eposta || '') === yeni) {
      epostaDuzenleIptal();
      return;
    }
    try {
      await api.put(`/uyeler/${uye.id}`, { eposta: yeni });
      setUyeler((prev) => prev.map((u) => u.id === uye.id ? { ...u, eposta: yeni } : u));
      epostaDuzenleIptal();
      toast.success('E-posta güncellendi');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'E-posta güncellenemedi');
    }
  }

  async function adminToggle(uye) {
    if (!ustAdminMi(kullanici)) return toast.error('Admin yetkisini sadece ana admin değiştirebilir');
    if (uye.ana_admin) return toast.error('Ana adminin admin yetkisi kaldırılamaz');
    if (uye.baba_admin) return toast.error('Baba adminin admin yetkisi kaldırılamaz');
    try {
      await api.put(`/uyeler/${uye.id}`, { admin: !uye.admin });
      setUyeler((prev) => prev.map((u) => u.id === uye.id ? {
        ...u,
        admin: !u.admin,
        misafir: !u.admin ? 0 : u.misafir,
        misafir_yetkiler: !u.admin ? [] : u.misafir_yetkiler,
      } : u));
      toast.success(uye.admin ? 'Admin yetkisi kaldırıldı' : 'Admin yetkisi verildi');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Yetki güncellenemedi');
    }
  }

  function yeniUyeMisafirYetkiToggle(key) {
    setYeniUye((prev) => {
      const mevcut = prev.misafir_yetkiler || [];
      const sonraki = mevcut.includes(key)
        ? mevcut.filter((yetki) => yetki !== key)
        : [...mevcut, key];
      return { ...prev, misafir_yetkiler: sonraki };
    });
  }

  function yeniUyeSistemToggle(id) {
    setYeniUye((prev) => {
      const mevcut = prev.sistem_yetkileri || [];
      const sonraki = mevcut.includes(id)
        ? mevcut.filter((sistem) => sistem !== id)
        : [...mevcut, id];
      return { ...prev, sistem_yetkileri: sonraki };
    });
  }

  function yeniUyeHaritaToggle(dosya) {
    setYeniUye((prev) => {
      const mevcut = prev.haritalar || [];
      const sonraki = mevcut.includes(dosya)
        ? mevcut.filter((harita) => harita !== dosya)
        : [...mevcut, dosya];
      return { ...prev, haritalar: sonraki };
    });
  }

  async function misafirToggle(uye) {
    if (uye.ana_admin) return toast.error('Ana admin misafir yapılamaz');
    try {
      const yeniMisafir = !uye.misafir;
      const yetkiler = yeniMisafir ? (uye.misafir_yetkiler || []) : [];
      await api.put(`/uyeler/${uye.id}`, { misafir: yeniMisafir, misafir_yetkiler: yetkiler });
      setUyeler((prev) => prev.map((u) => u.id === uye.id ? {
        ...u,
        misafir: yeniMisafir ? 1 : 0,
        misafir_yetkiler: yetkiler,
        admin: yeniMisafir ? 0 : u.admin,
        ana_admin: yeniMisafir ? 0 : u.ana_admin,
      } : u));
      toast.success(yeniMisafir ? 'Misafir yetkisi verildi' : 'Misafir yetkisi kaldırıldı');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Misafir yetkisi güncellenemedi');
    }
  }

  async function misafirSayfaToggle(uye, key) {
    const mevcut = Array.isArray(uye.misafir_yetkiler) ? uye.misafir_yetkiler : [];
    const sonraki = mevcut.includes(key)
      ? mevcut.filter((yetki) => yetki !== key)
      : [...mevcut, key];
    const yetkiler = sonraki;
    try {
      await api.put(`/uyeler/${uye.id}`, { misafir: true, misafir_yetkiler: yetkiler });
      setUyeler((prev) => prev.map((u) => u.id === uye.id ? { ...u, misafir: 1, misafir_yetkiler: yetkiler } : u));
      toast.success('Misafir sayfa yetkileri güncellendi');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Misafir yetkileri güncellenemedi');
    }
  }

  async function sistemYetkiToggle(uye, sistemId) {
    if (uye.admin) return toast.error('Adminler tum sistemlere erisir');
    const mevcut = Array.isArray(uye.sistem_yetkileri) ? uye.sistem_yetkileri : [];
    const yetkiler = mevcut.includes(sistemId)
      ? mevcut.filter((id) => id !== sistemId)
      : [...mevcut, sistemId];
    if (yetkiler.length === 0) return toast.error('En az bir sistem secilmeli');

    try {
      await api.put(`/uyeler/${uye.id}`, { sistem_yetkileri: yetkiler });
      setUyeler((prev) => prev.map((u) => u.id === uye.id ? { ...u, sistem_yetkileri: yetkiler } : u));
      toast.success('Sistem yetkileri guncellendi');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Sistem yetkileri guncellenemedi');
    }
  }

  async function haritaYetkiToggle(uye, dosya) {
    const mevcut = (uye.haritalar || []).map((h) => h.harita_dosya);
    const haritalar = mevcut.includes(dosya)
      ? mevcut.filter((harita) => harita !== dosya)
      : [...mevcut, dosya];
    const smuSifre = smuSifresiGerekirseIste(haritalar, mevcut);
    if (smuSifre === null) return;

    try {
      await api.put(`/uyeler/${uye.id}`, { haritalar, smu_harita_sifre: smuSifre });
      setUyeler((prev) => prev.map((u) => u.id === uye.id ? {
        ...u,
        haritalar: haritaSecenekleri
          .filter((h) => haritalar.includes(h.dosya))
          .map((h) => ({ harita_dosya: h.dosya, baslik: h.baslik })),
      } : u));
      toast.success('Harita yetkileri guncellendi');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Harita yetkileri guncellenemedi');
    }
  }

  async function anaAdminDevret(uye) {
    if (!ustAdminMi(kullanici)) return toast.error('Ana adminliği sadece mevcut ana admin devredebilir');
    if (uye.ana_admin) return;
    if (!anaAdminDevredilebilirMi(uye)) {
      return toast.error('Ana adminlik baba admin hesabına devredilemez');
    }
    if (!window.confirm(`Ana adminliği ${uye.isim} adlı üyeye devretmek istediğine emin misin?`)) return;
    try {
      await api.put(`/uyeler/${uye.id}`, { ana_admin: true });
      setUyeler((prev) => prev.map((u) => ({
        ...u,
        ana_admin: u.id === uye.id ? 1 : 0,
        admin: u.id === uye.id ? 1 : u.admin,
        misafir: u.id === uye.id ? 0 : u.misafir,
        misafir_yetkiler: u.id === uye.id ? [] : u.misafir_yetkiler,
      })));
      if (uye.id !== kullanici?.id && kullanici?.ana_admin) {
        kullaniciyiGuncelle({ ana_admin: 0 });
      }
      toast.success('Ana adminlik devredildi');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Ana adminlik devredilemedi');
    }
  }

  return (
    <div className="space-y-4">
      <div className="card p-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="font-medium text-gray-800">Üye Yönetimi</h3>
            <p className="text-sm text-gray-500 mt-1">Başvuru beklemeden doğrudan hesap oluşturabilirsin.</p>
          </div>
          <button
            onClick={() => setEkleAcik((v) => !v)}
            className="btn-primary shrink-0"
          >
            {ekleAcik ? <X size={14} /> : <Plus size={14} />}
            {ekleAcik ? 'Kapat' : 'Üye Ekle'}
          </button>
        </div>

        {ekleAcik && (
          <div className="mt-4 pt-4 border-t border-gray-100 grid grid-cols-1 md:grid-cols-5 gap-3">
            <div className="md:col-span-2">
              <label className="form-label">Ad Soyad</label>
              <input
                className="form-input"
                value={yeniUye.isim}
                onChange={(e) => setYeniUye({ ...yeniUye, isim: e.target.value })}
                placeholder="Tarık Kılıç"
              />
            </div>
            <div>
              <label className="form-label">Kullanıcı Adı</label>
              <input
                className="form-input"
                value={yeniUye.kullanici_adi}
                onChange={(e) => setYeniUye({ ...yeniUye, kullanici_adi: e.target.value })}
                placeholder="tarik"
              />
            </div>
            <div>
              <label className="form-label">Geçici Şifre</label>
              <input
                className="form-input"
                type="text"
                value={yeniUye.sifre}
                onChange={(e) => setYeniUye({ ...yeniUye, sifre: e.target.value })}
                placeholder="123456"
              />
            </div>
            <div>
              <label className="form-label">Rol</label>
              <select
                className="form-input"
                value={yeniUye.rol_id}
                onChange={(e) => setYeniUye({ ...yeniUye, rol_id: e.target.value })}
              >
                <option value="">Rol seç...</option>
                {roller.map((r) => <option key={r.id} value={r.id}>{r.isim}</option>)}
              </select>
            </div>
            <label className="md:col-span-2 flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={yeniUye.admin}
                disabled={!ustAdminMi(kullanici)}
                onChange={(e) => setYeniUye({ ...yeniUye, admin: e.target.checked, misafir: e.target.checked ? false : yeniUye.misafir })}
                className="h-4 w-4 rounded border-gray-300 text-[#185FA5] focus:ring-[#185FA5]"
              />
              Admin paneli yetkisi ver
            </label>
            {haritaSecenekleri.length > 0 && (
              <div className="md:col-span-5 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Atanacak haritalar</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {haritaSecenekleri.map((harita) => (
                    <label key={harita.dosya} className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-gray-700">
                      <input
                        type="checkbox"
                        checked={(yeniUye.haritalar || []).includes(harita.dosya)}
                        onChange={() => yeniUyeHaritaToggle(harita.dosya)}
                        className="h-3.5 w-3.5 rounded border-gray-300 text-[#10B981] focus:ring-[#10B981]"
                      />
                      <span>
                        <span className="block font-medium">{harita.baslik}</span>
                        <span className="block text-[11px] text-gray-400">{harita.dosya}</span>
                      </span>
                    </label>
                  ))}
                </div>
                <p className="mt-2 text-[11px] text-gray-400">Rolun kendi haritasi otomatik eklenir; buradan ekstra haritalar secilebilir.</p>
              </div>
            )}
            <label className="md:col-span-3 flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={yeniUye.misafir}
                onChange={(e) => setYeniUye({ ...yeniUye, misafir: e.target.checked, admin: e.target.checked ? false : yeniUye.admin })}
                className="h-4 w-4 rounded border-gray-300 text-[#10B981] focus:ring-[#10B981]"
              />
              Misafir kullanıcı yap
            </label>
            <div className="md:col-span-5 rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Girebilecegi sistemler</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {SISTEM_LISTESI.map((sistem) => (
                  <label key={sistem.id} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${yeniUye.admin ? 'border-gray-200 bg-gray-50 text-gray-400' : 'border-white/10 bg-white/[0.03] text-gray-700'}`}>
                    <input
                      type="checkbox"
                      disabled={yeniUye.admin}
                      checked={yeniUye.admin || (yeniUye.sistem_yetkileri || []).includes(sistem.id)}
                      onChange={() => yeniUyeSistemToggle(sistem.id)}
                      className="h-3.5 w-3.5 rounded border-gray-300 text-[#10B981] focus:ring-[#10B981] disabled:opacity-50"
                    />
                    <span>
                      <span className="block font-medium">{sistem.marka}</span>
                      <span className="block text-[11px] text-gray-400">{sistem.alt}</span>
                    </span>
                  </label>
                ))}
              </div>
              {yeniUye.admin && <p className="mt-2 text-[11px] text-gray-400">Admin hesaplar iki sistemi de yonetebilir.</p>}
            </div>
            {yeniUye.misafir && (
              <div className="md:col-span-5 rounded-xl border border-[#10B981]/20 bg-[#10B981]/5 p-3">
                <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Misafirin girebileceği sayfalar</div>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                  {MISAFIR_SAYFALARI.map((sayfa) => (
                    <label key={sayfa.key} className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-gray-700">
                      <input
                        type="checkbox"
                        checked={yeniUye.misafir_yetkiler.includes(sayfa.key)}
                        onChange={() => yeniUyeMisafirYetkiToggle(sayfa.key)}
                        className="h-3.5 w-3.5 rounded border-gray-300 text-[#10B981] focus:ring-[#10B981]"
                      />
                      {sayfa.label}
                    </label>
                  ))}
                </div>
              </div>
            )}
            <div className="md:col-span-5 flex justify-end gap-2">
              <button
                onClick={() => {
                  formuSifirla();
                  setEkleAcik(false);
                }}
                className="btn-ghost"
              >
                İptal
              </button>
              <button
                onClick={uyeEkle}
                disabled={ekleniyor}
                className="btn-success"
              >
                {ekleniyor ? (
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Plus size={14} />
                )}
                Üyeyi Oluştur
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-100 bg-gray-50">
            <th className="px-4 py-3 text-left font-medium text-gray-500">Üye</th>
            <th className="px-4 py-3 text-left font-medium text-gray-500">E-posta</th>
            <th className="px-4 py-3 text-left font-medium text-gray-500">Rol</th>
            <th className="px-4 py-3 text-left font-medium text-gray-500">Haritalar</th>
            <th className="px-4 py-3 text-left font-medium text-gray-500">Durum</th>
            <th className="px-4 py-3 text-left font-medium text-gray-500">Yetki</th>
            <th className="px-4 py-3 text-left font-medium text-gray-500">Ana Admin</th>
            <th className="px-4 py-3 text-left font-medium text-gray-500">Misafir</th>
            <th className="px-4 py-3 text-left font-medium text-gray-500">Sistem</th>
            <th className="px-4 py-3 text-left font-medium text-gray-500">Baba Admin</th>
            <th className="px-4 py-3 text-left font-medium text-gray-500">Gizlilik</th>
            <th className="px-4 py-3 text-left font-medium text-gray-500">İşlemler</th>
          </tr>
        </thead>
        <tbody>
          {uyeler.map((uye) => (
            <tr key={uye.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50">
              <td className="px-4 py-3">
                <div className="font-medium text-gray-800">{uye.isim}</div>
                <div className="text-xs text-gray-400">{uye.kullanici_adi}</div>
                {anaAdminMi(kullanici) && <SonGirisGosterge sonGiris={uye.son_giris} />}
              </td>
              <td className="px-4 py-3">
                {epostaDuzenleId === uye.id ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="email"
                      className="form-input py-1 text-xs"
                      placeholder="ornek@eposta.com"
                      value={epostaDuzenleForm}
                      onChange={(e) => setEpostaDuzenleForm(e.target.value)}
                      autoFocus
                    />
                    <button onClick={() => epostaKaydet(uye)} className="btn-ghost text-xs p-1.5 hover:text-emerald-600" title="Kaydet">
                      <Check size={14} />
                    </button>
                    <button onClick={epostaDuzenleIptal} className="btn-ghost text-xs p-1.5" title="İptal">
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => epostaDuzenleBaslat(uye)}
                    className="text-xs text-gray-600 hover:text-[#185FA5] flex items-center gap-1"
                    title="E-postayı düzenle"
                  >
                    {uye.eposta || <span className="text-gray-400">— E-posta ekle —</span>}
                    <Edit2 size={12} className="text-gray-400" />
                  </button>
                )}
              </td>
              <td className="px-4 py-3">
                <select
                  value={uye.rol_id || ''}
                  onChange={(e) => rolDegistir(uye.id, e.target.value)}
                  className="text-xs border border-gray-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-[#185FA5]"
                >
                  <option value="">— Rol Yok —</option>
                  {roller.map((r) => <option key={r.id} value={r.id}>{r.isim}</option>)}
                </select>
              </td>
              <td className="px-4 py-3 min-w-[220px]">
                {haritaSecenekleri.length === 0 ? (
                  <span className="text-xs text-gray-400">Harita yok</span>
                ) : (
                  <div className="grid grid-cols-1 gap-1">
                    {haritaSecenekleri.map((harita) => {
                      const secili = (uye.haritalar || []).some((h) => h.harita_dosya === harita.dosya);
                      return (
                        <label key={harita.dosya} className="flex items-center gap-1.5 text-[11px] text-gray-500">
                          <input
                            type="checkbox"
                            checked={secili}
                            onChange={() => haritaYetkiToggle(uye, harita.dosya)}
                            className="h-3 w-3 rounded border-gray-300 text-[#10B981] focus:ring-[#10B981]"
                          />
                          <span className="truncate">{harita.baslik}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </td>
              <td className="px-4 py-3">
                <span className={uye.aktif ? 'badge-green' : 'badge-gray'}>
                  {uye.aktif ? 'Aktif' : 'Pasif'}
                </span>
              </td>
              <td className="px-4 py-3">
                <button
                  onClick={() => adminToggle(uye)}
                  disabled={uye.id === kullanici?.id || !ustAdminMi(kullanici) || uye.ana_admin || uye.baba_admin}
                  className={`text-xs px-2 py-1 rounded-lg border disabled:opacity-50 disabled:cursor-not-allowed ${uye.admin ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-gray-50 border-gray-200 text-gray-600'}`}
                  title={uye.id === kullanici?.id ? 'Kendi admin yetkini buradan değiştiremezsin' : ''}
                >
                  {uye.admin ? 'Admin' : 'Üye'}
                </button>
              </td>
              <td className="px-4 py-3">
                {uye.ana_admin ? (
                  <span className="badge-green">Ana Admin</span>
                ) : (
                  <button
                    onClick={() => anaAdminDevret(uye)}
                    disabled={!ustAdminMi(kullanici) || !uye.admin || !anaAdminDevredilebilirMi(uye)}
                    className="text-xs px-2 py-1 rounded-lg border bg-gray-50 border-gray-200 text-gray-600 disabled:opacity-50 disabled:cursor-not-allowed"
                    title={
                      !uye.admin
                        ? 'Ana admin yapmadan önce admin yetkisi gerekir'
                        : !anaAdminDevredilebilirMi(uye)
                          ? 'Baba admin farklı bir hesaptır'
                          : ''
                    }
                  >
                    Devret
                  </button>
                )}
              </td>
              <td className="px-4 py-3 min-w-[220px]">
                <button
                  onClick={() => misafirToggle(uye)}
                  disabled={uye.ana_admin || uye.id === kullanici?.id}
                  className={`text-xs px-2 py-1 rounded-lg border disabled:opacity-50 disabled:cursor-not-allowed ${uye.misafir ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-gray-50 border-gray-200 text-gray-600'}`}
                >
                  {uye.misafir ? 'Misafir' : 'Normal'}
                </button>
                {!!uye.misafir && (
                  <div className="mt-2 grid grid-cols-1 gap-1">
                    {MISAFIR_SAYFALARI.map((sayfa) => {
                      const secili = (uye.misafir_yetkiler || []).includes(sayfa.key);
                      return (
                        <label key={sayfa.key} className="flex items-center gap-1.5 text-[11px] text-gray-500">
                          <input
                            type="checkbox"
                            checked={secili}
                            onChange={() => misafirSayfaToggle(uye, sayfa.key)}
                            className="h-3 w-3 rounded border-gray-300 text-[#10B981] focus:ring-[#10B981]"
                          />
                          {sayfa.label}
                        </label>
                      );
                    })}
                  </div>
                )}
              </td>
              <td className="px-4 py-3 min-w-[180px]">
                {uye.admin ? (
                  <span className="text-xs text-gray-500">Tum sistemler</span>
                ) : (
                  <div className="grid grid-cols-1 gap-1">
                    {SISTEM_LISTESI.map((sistem) => (
                      <label key={sistem.id} className="flex items-center gap-1.5 text-[11px] text-gray-500">
                        <input
                          type="checkbox"
                          checked={(uye.sistem_yetkileri || []).includes(sistem.id)}
                          onChange={() => sistemYetkiToggle(uye, sistem.id)}
                          className="h-3 w-3 rounded border-gray-300 text-[#10B981] focus:ring-[#10B981]"
                        />
                        {sistem.marka}
                      </label>
                    ))}
                  </div>
                )}
              </td>
              <td className="px-4 py-3">
                {uye.baba_admin ? (
                  <span className="badge-amber">Baba Admin</span>
                ) : (
                  <span className="text-xs text-gray-400">—</span>
                )}
              </td>
              <td className="px-4 py-3">
                <button
                  onClick={() => isimGizliToggle(uye)}
                  className={`text-xs px-2 py-1 rounded-lg border ${uye.isim_gizli ? 'bg-amber-50 border-amber-200 text-amber-700' : 'bg-gray-50 border-gray-200 text-gray-600'}`}
                >
                  {uye.isim_gizli ? 'Gizli' : 'Görünür'}
                </button>
              </td>
              <td className="px-4 py-3">
                <div className="flex gap-1">
                  <button onClick={() => aktifToggle(uye)} className="btn-ghost text-xs p-1.5">
                    {uye.aktif ? <X size={14} /> : <Check size={14} />}
                  </button>
                  <button onClick={() => sil(uye.id)} className="btn-ghost text-xs p-1.5 hover:text-red-500">
                    <Trash2 size={14} />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
        </table>
      </div>
    </div>
  );
}

// --- Roller sekmesi ---
function RollerSekmesi() {
  const [roller, setRoller] = useState([]);
  const [yeniRol, setYeniRol] = useState({ isim: '', harita_dosya: '', renk: '#185FA5' });
  const [duzenleId, setDuzenleId] = useState(null);
  const [duzenleForm, setDuzenleForm] = useState({});

  useEffect(() => {
    api.get('/roller')
      .then((res) => setRoller(res.data))
      .catch((err) => {
        setRoller([]);
        toast.error(err.response?.data?.hata || 'Roller yüklenemedi');
      });
  }, []);

  async function ekle() {
    if (!yeniRol.isim) return toast.error('Rol ismi gerekli');
    try {
      const res = await api.post('/roller', yeniRol);
      setRoller((prev) => [...prev, res.data]);
      setYeniRol({ isim: '', harita_dosya: '', renk: '#185FA5' });
      toast.success('Rol eklendi');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Hata');
    }
  }

  async function kaydet(id) {
    try {
      await api.put(`/roller/${id}`, duzenleForm);
      setRoller((prev) => prev.map((r) => r.id === id ? { ...r, ...duzenleForm } : r));
      setDuzenleId(null);
      toast.success('Rol güncellendi');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Hata');
    }
  }

  async function sil(id) {
    try {
      await api.delete(`/roller/${id}`);
      setRoller((prev) => prev.filter((r) => r.id !== id));
      toast.success('Rol silindi');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Hata');
    }
  }

  return (
    <div className="space-y-4">
      {/* Mevcut roller */}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 bg-gray-50">
              <th className="px-4 py-3 text-left font-medium text-gray-500">Renk</th>
              <th className="px-4 py-3 text-left font-medium text-gray-500">Rol İsmi</th>
              <th className="px-4 py-3 text-left font-medium text-gray-500">Harita Dosyası</th>
              <th className="px-4 py-3 text-left font-medium text-gray-500">İşlemler</th>
            </tr>
          </thead>
          <tbody>
            {roller.map((rol) => (
              <tr key={rol.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50">
                {duzenleId === rol.id ? (
                  <>
                    <td className="px-4 py-2">
                      <input type="color" value={duzenleForm.renk || '#185FA5'} onChange={(e) => setDuzenleForm({ ...duzenleForm, renk: e.target.value })} className="w-10 h-8 rounded cursor-pointer border-0" />
                    </td>
                    <td className="px-4 py-2">
                      <input className="form-input py-1" value={duzenleForm.isim} onChange={(e) => setDuzenleForm({ ...duzenleForm, isim: e.target.value })} />
                    </td>
                    <td className="px-4 py-2">
                      <input className="form-input py-1" value={duzenleForm.harita_dosya || ''} onChange={(e) => setDuzenleForm({ ...duzenleForm, harita_dosya: e.target.value })} placeholder="rol_harita.json" />
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex gap-1">
                        <button onClick={() => kaydet(rol.id)} className="btn-success text-xs"><Check size={14} /></button>
                        <button onClick={() => setDuzenleId(null)} className="btn-ghost text-xs"><X size={14} /></button>
                      </div>
                    </td>
                  </>
                ) : (
                  <>
                    <td className="px-4 py-3">
                      <div className="w-6 h-6 rounded-full" style={{ backgroundColor: rol.renk }} />
                    </td>
                    <td className="px-4 py-3 font-medium text-gray-800">{rol.isim}</td>
                    <td className="px-4 py-3 text-gray-500 font-mono text-xs">{rol.harita_dosya || '—'}</td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1">
                        <button onClick={() => { setDuzenleId(rol.id); setDuzenleForm({ isim: rol.isim, harita_dosya: rol.harita_dosya, renk: rol.renk }); }} className="btn-ghost text-xs p-1.5"><Edit2 size={14} /></button>
                        <button onClick={() => sil(rol.id)} className="btn-ghost text-xs p-1.5 hover:text-red-500"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Yeni rol ekle */}
      <div className="card p-4">
        <h3 className="font-medium text-gray-800 mb-3 flex items-center gap-2"><Plus size={16} /> Yeni Rol Ekle</h3>
        <div className="grid grid-cols-4 gap-3">
          <div className="flex items-end gap-2">
            <div>
              <label className="form-label">Renk</label>
              <input type="color" value={yeniRol.renk} onChange={(e) => setYeniRol({ ...yeniRol, renk: e.target.value })} className="w-10 h-9 rounded cursor-pointer border border-gray-300" />
            </div>
          </div>
          <div>
            <label className="form-label">Rol İsmi</label>
            <input className="form-input" value={yeniRol.isim} onChange={(e) => setYeniRol({ ...yeniRol, isim: e.target.value })} placeholder="Yeni Rol" />
          </div>
          <div>
            <label className="form-label">Harita Dosyası</label>
            <input className="form-input" value={yeniRol.harita_dosya} onChange={(e) => setYeniRol({ ...yeniRol, harita_dosya: e.target.value })} placeholder="rol_harita.json" />
          </div>
          <div className="flex items-end">
            <button onClick={ekle} className="btn-primary w-full justify-center"><Plus size={14} /> Ekle</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// --- Görev atama sekmesi ---
function GorevlerSekmesi() {
  const { kullanici } = useAuth();
  const [uyeler, setUyeler] = useState([]);
  const [gorevler, setGorevler] = useState([]);
  const [form, setForm] = useState({ baslik: '', aciklama: '', atanan_ids: [], son_tarih: '' });

  useEffect(() => {
    Promise.all([
      api.get('/uyeler'),
      api.get('/gorevler'),
    ]).then(([u, g]) => {
      setUyeler(u.data.filter((k) => k.aktif));
      setGorevler(g.data);
    }).catch((err) => toast.error(err.response?.data?.hata || 'Yüklenemedi'));
  }, []);

  function atananToggle(id) {
    setForm((prev) => ({
      ...prev,
      atanan_ids: prev.atanan_ids.includes(id)
        ? prev.atanan_ids.filter((uyeId) => uyeId !== id)
        : [...prev.atanan_ids, id],
    }));
  }

  async function ekle() {
    if (!form.baslik || form.atanan_ids.length === 0) return toast.error('Başlık ve en az bir kişi gerekli');
    try {
      const res = await api.post('/gorevler', { ...form, atanan_ids: form.atanan_ids });
      const yeniGorevler = (res.data.gorevler || []).map((g) => ({
        ...form,
        id: g.id,
        atanan_id: g.atanan_id,
        atanan_isim: g.atanan_isim,
        atayan_isim: kullanici?.isim,
        durum: 'bekliyor',
      }));
      setGorevler((prev) => [
        ...yeniGorevler,
        ...prev,
      ]);
      setForm({ baslik: '', aciklama: '', atanan_ids: [], son_tarih: '' });
      toast.success('Görev oluşturuldu');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Hata');
    }
  }

  async function sil(id) {
    await api.delete(`/gorevler/${id}`);
    setGorevler((prev) => prev.filter((g) => g.id !== id));
    toast.success('Görev silindi');
  }

  return (
    <div className="space-y-4">
      <div className="card p-5">
        <h3 className="font-semibold text-gray-800 mb-4">Yeni Görev Oluştur</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className="form-label">Görev Başlığı</label>
            <input className="form-input" value={form.baslik} onChange={(e) => setForm({ ...form, baslik: e.target.value })} placeholder="Görev başlığı" />
          </div>
          <div className="md:col-span-2">
            <label className="form-label">Açıklama (opsiyonel)</label>
            <textarea className="form-input resize-none" rows={3} value={form.aciklama} onChange={(e) => setForm({ ...form, aciklama: e.target.value })} placeholder="Detaylar..." />
          </div>
          <div className="md:col-span-2">
            <div className="flex items-center justify-between gap-3 mb-2">
              <label className="form-label mb-0">Atanan Kişiler</label>
              <span className="text-xs text-gray-500">{form.atanan_ids.length} kişi seçildi</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {uyeler.map((u) => {
                const secili = form.atanan_ids.includes(u.id);
                return (
                  <label
                    key={u.id}
                    className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm transition ${
                      secili ? 'border-[#10B981]/45 bg-[#10B981]/10 text-[#8EF0C7]' : 'border-white/10 bg-white/[0.03] text-gray-300 hover:bg-white/[0.06]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={secili}
                      onChange={() => atananToggle(u.id)}
                      className="h-4 w-4 rounded border-gray-300 text-[#10B981] focus:ring-[#10B981]"
                    />
                    <span className="min-w-0 truncate">{u.isim}</span>
                  </label>
                );
              })}
            </div>
          </div>
          <div>
            <label className="form-label">Son Tarih</label>
            <input className="form-input" type="date" value={form.son_tarih} onChange={(e) => setForm({ ...form, son_tarih: e.target.value })} />
          </div>
          <div className="md:col-span-2">
            <button onClick={ekle} className="btn-primary"><Plus size={14} /> Görev Oluştur</button>
          </div>
        </div>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 bg-gray-50">
              <th className="px-4 py-3 text-left font-medium text-gray-500">Görev</th>
              <th className="px-4 py-3 text-left font-medium text-gray-500">Atanan</th>
              <th className="px-4 py-3 text-left font-medium text-gray-500">Durum</th>
              <th className="px-4 py-3 text-left font-medium text-gray-500">Sil</th>
            </tr>
          </thead>
          <tbody>
            {gorevler.map((g) => (
              <tr key={g.id} className="border-b border-gray-50 last:border-0">
                <td className="px-4 py-3 font-medium text-gray-800">{g.baslik}</td>
                <td className="px-4 py-3 text-gray-500">{g.atanan_isim || '—'}</td>
                <td className="px-4 py-3"><span className={g.durum === 'tamamlandi' ? 'badge-green' : g.durum === 'devam' ? 'badge-blue' : g.durum === 'test' ? 'badge-purple' : 'badge-gray'}>{g.durum}</span></td>
                <td className="px-4 py-3">
                  <button onClick={() => sil(g.id)} className="btn-ghost text-xs p-1.5 hover:text-red-500"><Trash2 size={14} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// --- Ana Admin sayfası ---
function DuyurularSekmesi() {
  const [duyurular, setDuyurular] = useState([]);
  const [metin, setMetin] = useState('');
  const [kaydediyor, setKaydediyor] = useState(false);
  const [yuklemeHatasi, setYuklemeHatasi] = useState('');

  useEffect(() => {
    api.get('/duyurular')
      .then((res) => {
        setDuyurular(res.data);
        setYuklemeHatasi('');
      })
      .catch((err) => {
        setDuyurular([]);
        setYuklemeHatasi(
          err.response?.status === 404
            ? 'Duyuru servisi bulunamadı. Backend sunucusunu yeniden başlatman gerekiyor.'
            : 'Duyurular yüklenemedi.'
        );
      });
  }, []);

  async function yayinla() {
    if (!metin.trim()) return toast.error('Duyuru metni gerekli');
    setKaydediyor(true);
    try {
      const res = await api.post('/duyurular', { icerik: metin.trim() });
      setDuyurular((prev) => [res.data, ...prev.map((d) => ({ ...d, aktif: 0 }))]);
      setMetin('');
      toast.success('Duyuru yayınlandı');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Duyuru yayınlanamadı');
    } finally {
      setKaydediyor(false);
    }
  }

  async function kaldir(id) {
    try {
      await api.put(`/duyurular/${id}/kaldir`);
      setDuyurular((prev) => prev.map((d) => d.id === id ? { ...d, aktif: 0 } : d));
      toast.success('Duyuru kaldırıldı');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Duyuru kaldırılamadı');
    }
  }

  const aktifDuyuru = duyurular.find((d) => d.aktif);

  return (
    <div className="space-y-4">
      <div className="card p-4">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h3 className="font-medium text-gray-800 flex items-center gap-2">
              <Megaphone size={17} />
              Ekip Duyurusu
            </h3>
            <p className="text-sm text-gray-500 mt-1">Panel üstünde herkese sabit görünür.</p>
          </div>
          {aktifDuyuru && (
            <button onClick={() => kaldir(aktifDuyuru.id)} className="btn-danger shrink-0">
              <X size={14} />
              Kaldır
            </button>
          )}
        </div>

        {yuklemeHatasi && (
          <div className="mb-4 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-sm text-amber-200">
            {yuklemeHatasi}
          </div>
        )}

        {aktifDuyuru ? (
          <div className="rounded-xl border border-[#10B981]/25 bg-[#10B981]/10 p-4">
            <div className="text-xs uppercase tracking-wide text-[#8EF0C7] font-semibold mb-2">Aktif duyuru</div>
            <p className="text-gray-100 font-medium">{aktifDuyuru.icerik}</p>
          </div>
        ) : (
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm text-gray-400">
            Şu an aktif duyuru yok.
          </div>
        )}

        <div className="mt-4">
          <label className="form-label">Yeni Duyuru</label>
          <textarea
            className="form-input resize-none"
            rows={3}
            maxLength={240}
            value={metin}
            onChange={(e) => setMetin(e.target.value)}
            placeholder="Örn: Cumartesi saha testi var."
          />
          <div className="flex items-center justify-between mt-3">
            <span className="text-xs text-gray-500">{metin.length}/240</span>
            <button onClick={yayinla} disabled={kaydediyor} className="btn-primary">
              <Megaphone size={14} />
              Yayınla
            </button>
          </div>
        </div>
      </div>

      <div className="card overflow-x-auto">
        <div className="px-4 py-3 border-b border-gray-100 font-medium text-gray-800">Duyuru Geçmişi</div>
        {duyurular.length === 0 ? (
          <div className="py-10 text-center text-gray-400">Henüz duyuru yok</div>
        ) : (
          <div className="divide-y divide-gray-100">
            {duyurular.map((duyuru) => (
              <div key={duyuru.id} className="p-4 flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm text-gray-800">{duyuru.icerik}</p>
                  <p className="text-xs text-gray-500 mt-1">{duyuru.admin_isim || 'Admin'}</p>
                </div>
                <span className={duyuru.aktif ? 'badge-green shrink-0' : 'badge-gray shrink-0'}>
                  {duyuru.aktif ? 'Aktif' : 'Kaldırıldı'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function formatBayt(deger) {
  const sayi = Number(deger);
  if (!Number.isFinite(sayi)) return '-';
  const birimler = ['B', 'KB', 'MB', 'GB', 'TB'];
  let sonuc = sayi;
  let index = 0;
  while (sonuc >= 1024 && index < birimler.length - 1) {
    sonuc /= 1024;
    index++;
  }
  return `${sonuc.toFixed(index === 0 ? 0 : 1)} ${birimler[index]}`;
}

function formatSure(saniye) {
  const toplam = Number(saniye) || 0;
  const gun = Math.floor(toplam / 86400);
  const saat = Math.floor((toplam % 86400) / 3600);
  const dakika = Math.floor((toplam % 3600) / 60);
  if (gun > 0) return `${gun}g ${saat}s`;
  if (saat > 0) return `${saat}s ${dakika}dk`;
  return `${dakika}dk`;
}

function SistemMetrik({ icon: Icon, baslik, deger, alt, renk = '#185FA5' }) {
  return (
    <div className="card p-4 flex items-start gap-3">
      <div className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: `${renk}18`, color: renk }}>
        <Icon size={19} />
      </div>
      <div className="min-w-0">
        <div className="text-xs text-gray-500">{baslik}</div>
        <div className="font-semibold text-gray-900 break-words mt-0.5">{deger}</div>
        {alt && <div className="text-xs text-gray-400 mt-1 break-words">{alt}</div>}
      </div>
    </div>
  );
}

function YedeklemeSekmesi() {
  const [veri, setVeri] = useState(null);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [islemde, setIslemde] = useState(false);

  function yukle() {
    setYukleniyor(true);
    api.get('/admin/yedekler')
      .then((res) => setVeri(res.data))
      .catch((err) => toast.error(err.response?.data?.hata || 'Yedek bilgileri alinamadi'))
      .finally(() => setYukleniyor(false));
  }

  useEffect(() => { yukle(); }, []);

  async function yedekAl() {
    setIslemde(true);
    try {
      const res = await api.post('/admin/yedekler');
      setVeri((prev) => ({
        ...(prev || {}),
        son_yedek: res.data.son_yedek,
        yedekler: res.data.yedekler,
      }));
      toast.success('Yedek alindi');
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Yedek alinamadi');
    } finally {
      setIslemde(false);
    }
  }

  async function indir(ad) {
    try {
      const res = await api.get(`/admin/yedekler/${encodeURIComponent(ad)}/indir`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.download = ad;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err.response?.data?.hata || 'Yedek indirilemedi');
    }
  }

  if (yukleniyor) return <div className="py-8 text-center text-gray-400">Yukleniyor...</div>;

  const yedekler = veri?.yedekler || [];

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-amber-400/20 bg-amber-400/10 p-4 text-sm text-amber-100">
        <div className="flex items-start gap-3">
          <Cloud size={18} className="mt-0.5 shrink-0" />
          <div>
            <div className="font-semibold">Google Drive yedekleme hazirlaniyor</div>
            <p className="mt-1 text-amber-100/80">
              Simdilik tam yedekler sunucuda tutuluyor. Drive baglantisi sonraki adimda eklenecek.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <SistemMetrik
          icon={Archive}
          baslik="Son yedek"
          deger={veri?.son_yedek ? new Date(veri.son_yedek.tarih).toLocaleString('tr-TR') : 'Henuz yedek yok'}
          alt={veri?.son_yedek ? `${veri.son_yedek.ad} · ${formatBayt(veri.son_yedek.boyut)}` : 'Manuel tam yedek alarak baslayabilirsin'}
          renk="#10B981"
        />
        <div className="card p-4 flex items-center justify-between gap-4">
          <div>
            <div className="text-xs text-gray-500">Manuel yedek</div>
            <div className="mt-1 font-semibold text-gray-900">Tam yedek al</div>
            <div className="mt-1 text-xs text-gray-400">Veritabani ve yuklenen dosyalar birlikte saklanir.</div>
          </div>
          <button onClick={yedekAl} disabled={islemde} className="btn-primary shrink-0">
            {islemde ? <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" /> : <Archive size={14} />}
            Simdi yedek al
          </button>
        </div>
      </div>

      <div className="card overflow-x-auto">
        <div className="px-4 py-3 border-b border-gray-100 font-medium text-gray-800">Son 5 yedek</div>
        {yedekler.length === 0 ? (
          <div className="py-10 text-center text-gray-400">Henuz yedek yok</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50">
                <th className="px-4 py-3 text-left font-medium text-gray-500">Dosya</th>
                <th className="px-4 py-3 text-left font-medium text-gray-500">Tarih</th>
                <th className="px-4 py-3 text-left font-medium text-gray-500">Tur</th>
                <th className="px-4 py-3 text-left font-medium text-gray-500">Boyut</th>
                <th className="px-4 py-3 text-left font-medium text-gray-500">Islem</th>
              </tr>
            </thead>
            <tbody>
              {yedekler.map((yedek) => (
                <tr key={yedek.ad} className="border-b border-gray-50 last:border-0">
                  <td className="px-4 py-3 font-mono text-xs text-gray-700">{yedek.ad}</td>
                  <td className="px-4 py-3 text-gray-500">{new Date(yedek.tarih).toLocaleString('tr-TR')}</td>
                  <td className="px-4 py-3">
                    <span className={yedek.tur === 'tam' ? 'badge-green' : 'badge-gray'}>
                      {yedek.tur === 'tam' ? 'DB + dosyalar' : 'Sadece DB'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-500">{formatBayt(yedek.boyut)}</td>
                  <td className="px-4 py-3">
                    <button onClick={() => indir(yedek.ad)} className="btn-ghost text-xs">
                      <Download size={14} />
                      Indir
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

// --- GitHub güncelleme akışı (çok-repo, branch seçimli) ---
function GitGuncellemeleri() {
  const [depolar, setDepolar] = useState([]);
  const [tokenVar, setTokenVar] = useState(true);
  const [seciliDepo, setSeciliDepo] = useState('');
  const [branchler, setBranchler] = useState([]);
  const [seciliBranch, setSeciliBranch] = useState('');
  const [commitler, setCommitler] = useState([]);
  const [branchYukleniyor, setBranchYukleniyor] = useState(false);
  const [commitYukleniyor, setCommitYukleniyor] = useState(false);
  const [hata, setHata] = useState('');

  // Depoları yükle
  useEffect(() => {
    api.get('/guncellemeler/depolar')
      .then((res) => {
        const liste = res.data?.depolar || [];
        setDepolar(liste);
        setTokenVar(res.data?.tokenVar !== false);
        if (liste.length > 0) setSeciliDepo(liste[0].id);
      })
      .catch((err) => setHata(err.response?.data?.hata || 'Depolar alınamadı'));
  }, []);

  // Depo değişince branch'leri yükle
  useEffect(() => {
    if (!seciliDepo) return;
    setBranchYukleniyor(true);
    setHata('');
    setCommitler([]);
    api.get('/guncellemeler/branchler', { params: { depo: seciliDepo } })
      .then((res) => {
        const liste = res.data?.branchler || [];
        setBranchler(liste);
        setSeciliBranch(res.data?.varsayilan || liste[0]?.ad || '');
      })
      .catch((err) => {
        setBranchler([]);
        setSeciliBranch('');
        setHata(err.response?.data?.hata || 'Branch listesi alınamadı');
      })
      .finally(() => setBranchYukleniyor(false));
  }, [seciliDepo]);

  // Branch değişince commit'leri yükle
  useEffect(() => {
    if (!seciliDepo || !seciliBranch) return;
    setCommitYukleniyor(true);
    setHata('');
    api.get('/guncellemeler/commitler', { params: { depo: seciliDepo, branch: seciliBranch } })
      .then((res) => setCommitler(res.data?.commitler || []))
      .catch((err) => {
        setCommitler([]);
        setHata(err.response?.data?.hata || 'Commit listesi alınamadı');
      })
      .finally(() => setCommitYukleniyor(false));
  }, [seciliDepo, seciliBranch]);

  const aktifDepo = depolar.find((d) => d.id === seciliDepo);

  return (
    <div className="card p-5">
      <div className="flex items-center gap-2 mb-1">
        <GitCommit size={18} className="text-[#185FA5]" />
        <h3 className="font-medium text-gray-900">Güncellemeler</h3>
      </div>
      <p className="text-xs text-gray-400 mb-4">Depo ve branch seçerek son commit'leri görün</p>

      {!tokenVar && (
        <div className="mb-4 flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-700">
          <AlertCircle size={14} className="shrink-0 mt-0.5" />
          <span>GitHub token tanımlı değil. Private depolar için <code>GITHUB_TOKEN</code> env'i gerekir.</span>
        </div>
      )}

      {/* Depo seçimi */}
      {depolar.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-3">
          {depolar.map((depo) => (
            <button
              key={depo.id}
              onClick={() => setSeciliDepo(depo.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition ${
                seciliDepo === depo.id
                  ? 'bg-gray-900 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              <GitBranch size={14} />
              {depo.ad}
            </button>
          ))}
        </div>
      )}

      {/* Branch seçimi */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <label className="text-xs text-gray-500">Branch:</label>
        <select
          value={seciliBranch}
          onChange={(e) => setSeciliBranch(e.target.value)}
          disabled={branchYukleniyor || branchler.length === 0}
          className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm text-gray-800 focus:border-[#185FA5] focus:outline-none disabled:opacity-50"
        >
          {branchYukleniyor && <option>Yükleniyor...</option>}
          {!branchYukleniyor && branchler.length === 0 && <option>Branch yok</option>}
          {branchler.map((b) => (
            <option key={b.ad} value={b.ad}>
              {b.ad}{b.varsayilanMi ? ' (varsayılan)' : ''}
            </option>
          ))}
        </select>
        {aktifDepo && (
          <a
            href={seciliBranch ? `${aktifDepo.url}/commits/${seciliBranch}` : aktifDepo.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs text-[#185FA5] hover:underline"
          >
            GitHub'da aç <ExternalLink size={12} />
          </a>
        )}
      </div>

      {hata ? (
        <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-600">
          <AlertCircle size={16} className="shrink-0 mt-0.5" />
          <span>{hata}</span>
        </div>
      ) : commitYukleniyor ? (
        <div className="py-8 text-center text-sm text-gray-400">Commit'ler yükleniyor...</div>
      ) : commitler.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-400">Bu branch'te commit kaydı yok</p>
      ) : (
        <div className="divide-y divide-gray-100">
          {commitler.map((c) => (
            <a
              key={c.hash}
              href={c.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-start gap-3 py-3 -mx-2 px-2 rounded-lg hover:bg-gray-50 transition"
            >
              {c.yazarAvatar ? (
                <img src={c.yazarAvatar} alt={c.yazar} className="h-8 w-8 rounded-full shrink-0" />
              ) : (
                <div className="h-8 w-8 rounded-full bg-[#185FA5]/10 text-[#185FA5] flex items-center justify-center shrink-0">
                  <GitCommit size={16} />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-gray-800 break-words">{c.mesaj}</span>
                  <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[11px] font-mono text-gray-500">{c.kisaHash}</span>
                </div>
                <div className="mt-0.5 text-xs text-gray-400">
                  {c.yazar}
                  {c.commitleyen && <span> · commit: {c.commitleyen}</span>}
                  {c.tarih && <span> · {goreceliZaman(c.tarih)}</span>}
                </div>
              </div>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

function SistemDurumuSekmesi() {
  const [veri, setVeri] = useState(null);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [hata, setHata] = useState('');

  function yukle() {
    setYukleniyor(true);
    setHata('');
    api.get('/admin/sistem-durumu')
      .then((res) => setVeri(res.data))
      .catch((err) => setHata(err.response?.data?.hata || 'Sistem durumu alınamadı'))
      .finally(() => setYukleniyor(false));
  }

  useEffect(() => { yukle(); }, []);

  if (yukleniyor) return <div className="py-8 text-center text-gray-400">Yükleniyor...</div>;
  if (hata) return <div className="card p-5 text-sm text-red-500">{hata}</div>;

  const bellek = veri?.backend?.bellek;
  const disk = veri?.disk;

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button onClick={yukle} className="btn-secondary">
          <RefreshCw size={14} />
          Yenile
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <SistemMetrik
          icon={Activity}
          baslik="Backend"
          deger="Çalışıyor"
          alt={`Başlama: ${veri?.backend?.baslama_zamani ? new Date(veri.backend.baslama_zamani).toLocaleString('tr-TR') : '-'}`}
          renk="#10B981"
        />
        <SistemMetrik
          icon={Server}
          baslik="Çalışma süresi"
          deger={formatSure(veri?.backend?.calisma_suresi_saniye)}
          alt={veri?.backend?.platform}
          renk="#185FA5"
        />
        <SistemMetrik
          icon={GitBranch}
          baslik="Git"
          deger={veri?.git ? `${veri.git.branch} · ${veri.git.kisaHash}` : 'Git bilgisi yok'}
          alt={veri?.git ? `${veri.git.mesaj} · ${veri.git.yazar}` : 'Sunucuda .git klasörü bulunamayabilir'}
          renk="#854F0B"
        />
        <SistemMetrik
          icon={Cpu}
          baslik="Node"
          deger={veri?.backend?.node || '-'}
          alt={bellek ? `Bellek: ${formatBayt(bellek.kullanilan)} / ${formatBayt(bellek.toplam)}` : ''}
          renk="#6D5BFF"
        />
      </div>

      <div className="card p-5">
        <div className="flex items-center gap-2 mb-3">
          <HardDrive size={18} className="text-[#185FA5]" />
          <h3 className="font-medium text-gray-900">Disk Durumu</h3>
        </div>
        {disk ? (
          <>
            <div className="flex items-center justify-between text-sm mb-2">
              <span className="text-gray-500">{formatBayt(disk.kullanilan)} kullanılıyor</span>
              <span className="font-medium text-gray-700">%{disk.yuzde}</span>
            </div>
            <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
              <div className="h-full rounded-full bg-[#10B981]" style={{ width: `${Math.min(disk.yuzde, 100)}%` }} />
            </div>
            <div className="text-xs text-gray-400 mt-2">
              Boş alan: {formatBayt(disk.bos)} · Toplam: {formatBayt(disk.toplam)}
            </div>
          </>
        ) : (
          <p className="text-sm text-gray-500">Disk bilgisi bu sunucuda okunamadı.</p>
        )}
      </div>

      <GitGuncellemeleri />
    </div>
  );
}

const SEKMELER = [
  { id: 'basvurular', label: 'Başvurular', icon: UserCheck },
  { id: 'uyeler', label: 'Üyeler', icon: Users },
  { id: 'gruplar', label: 'Ekipler', icon: UsersRound },
  { id: 'roller', label: 'Roller', icon: Tag },
  { id: 'gorevler', label: 'Görevler', icon: ClipboardList },
  { id: 'duyurular', label: 'Duyurular', icon: Megaphone },
  { id: 'sistem', label: 'Sistem', icon: Server },
  { id: 'yedekleme', label: 'Yedekleme', icon: Archive, anaAdmin: true },
];

export default function Admin() {
  const { kullanici } = useAuth();
  const [aktifSekme, setAktifSekme] = useState('basvurular');
  const gorunenSekmeler = SEKMELER.filter((sekme) => !sekme.anaAdmin || anaAdminMi(kullanici));

  useEffect(() => {
    if (!gorunenSekmeler.some((sekme) => sekme.id === aktifSekme)) {
      setAktifSekme('basvurular');
    }
  }, [aktifSekme, gorunenSekmeler]);

  return (
    <div className="admin-page p-4 sm:p-6 max-w-5xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Admin Paneli</h1>
        <p className="text-gray-500 text-sm mt-1">Ekip yönetimi ve sistem ayarları</p>
      </div>

      {/* Sekmeler */}
      <div className="flex max-w-full gap-1 mb-6 overflow-x-auto bg-gray-100 p-1 rounded-xl sm:w-fit">
        {gorunenSekmeler.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setAktifSekme(id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              aktifSekme === id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <Icon size={15} />
            {label}
          </button>
        ))}
      </div>

      {/* Sekme içeriği */}
      {aktifSekme === 'basvurular' && <BasvurularSekmesi />}
      {aktifSekme === 'uyeler' && <UyelerSekmesi />}
      {aktifSekme === 'gruplar' && <GruplarSekmesi />}
      {aktifSekme === 'roller' && <RollerSekmesi />}
      {aktifSekme === 'gorevler' && <GorevlerSekmesi />}
      {aktifSekme === 'duyurular' && <DuyurularSekmesi />}
      {aktifSekme === 'sistem' && <SistemDurumuSekmesi />}
      {aktifSekme === 'yedekleme' && anaAdminMi(kullanici) && <YedeklemeSekmesi />}
    </div>
  );
}
