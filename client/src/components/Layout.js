import { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Map, Users, BookOpen, ClipboardList, SlidersHorizontal,
  Settings, LogOut, ChevronLeft, ChevronRight, ExternalLink, Pin, LifeBuoy, Library, Bell, GitBranch, UsersRound, Menu, X,
  MessageSquareText,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';
import api from '../api/client';
import Avatar from './Avatar';
import StyledName from './StyledName';
import { misafirSayfayaGirebilir } from '../utils/misafirYetkileri';
import { kullaniciRolEtiketi } from '../utils/kullaniciEtiketi';
import { MODU_GRID_PASIF_SAYFALAR, moduGridMi, sistemBilgisi } from '../utils/sistemler';

const navItems = [
  { to: '/panel', key: 'panel', label: 'Panel', icon: LayoutDashboard },
  { to: '/harita', key: 'harita', label: 'Benim Haritam', icon: Map },
  { to: '/ekip-ilerlemesi', key: 'ekip-ilerlemesi', label: 'Ekip İlerlemesi', icon: Users },
  { to: '/ortak-egitim', key: 'ortak-egitim', label: 'Ortak Eğitim', icon: BookOpen },
  { to: '/gorevler', key: 'gorevler', label: 'Görevler', icon: ClipboardList, badge: 'gorev' },
  { to: '/eh-konfigurator', key: 'eh-konfigurator', label: 'EH Sistem Konfigurator', icon: SlidersHorizontal },
  { to: '/pano', key: 'pano', label: 'Pano', icon: Pin, badge: 'pano' },
  { to: '/yardim', key: 'yardim', label: 'Yardım', icon: LifeBuoy, badge: 'yardim' },
  { to: '/forum', key: 'forum', label: 'Forum arşivi', icon: MessageSquareText },
  { to: '/kaynaklar', key: 'kaynaklar', label: 'Kaynaklar', icon: Library, badge: 'kaynak' },
];

function bildirimTuru(mesaj = '') {
  const m = mesaj
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (m.includes('yardim') || m.includes('talep') || m.includes('takildi')) return 'yardim';
  if (m.includes('kaynak') || m.includes('dokuman') || m.includes('dosya')) return 'kaynak';
  if (m.includes('pano') || m.includes('duyuru')) return 'pano';
  if (m.includes('gorev')) return 'gorev';
  return 'diger';
}

export default function Layout({ children }) {
  const { kullanici, cikisYap, aktifSistem, sistemDegistir } = useAuth();
  const navigate = useNavigate();
  const [kapali, setKapali] = useState(false);
  const [mobilMenuAcik, setMobilMenuAcik] = useState(false);
  const [bildirimSayisi, setBildirimSayisi] = useState(0);
  const [bildirimRozetleri, setBildirimRozetleri] = useState({});
  const [basvuruSayisi, setBasvuruSayisi] = useState(null);
  const [panoSayisi, setPanoSayisi] = useState(0);

  useEffect(() => {
    let aktif = true;

    function bildirimSayisiniGetir() {
      api.get('/profil/bildirimler').then((res) => {
        if (!aktif) return;
        const okunmamislar = res.data.filter((b) => !b.okundu);
        const rozetler = {};
        for (const bildirim of okunmamislar) {
          const tur = bildirimTuru(bildirim.mesaj);
          rozetler[tur] = (rozetler[tur] || 0) + 1;
        }
        setBildirimSayisi(okunmamislar.length);
        setBildirimRozetleri(rozetler);
      }).catch(() => {});
    }

    function panoSayisiniGetir() {
      api.get('/pano/okunmamis').then((res) => {
        if (aktif) setPanoSayisi(Number(res.data.sayi) || 0);
      }).catch(() => {
        if (aktif) setPanoSayisi(0);
      });
    }

    bildirimSayisiniGetir();
    panoSayisiniGetir();
    const bildirimIntervalId = setInterval(bildirimSayisiniGetir, 10000);
    const intervalId = setInterval(panoSayisiniGetir, 10000);
    window.addEventListener('pano-okundu', panoSayisiniGetir);
    window.addEventListener('bildirimler-okundu', bildirimSayisiniGetir);

    if (kullanici?.admin) {
      api.get('/admin/istatistik').then((res) => {
        setBasvuruSayisi(res.data.bekleyen_basvuru);
      }).catch(() => setBasvuruSayisi(null));
    } else {
      setBasvuruSayisi(null);
    }

    return () => {
      aktif = false;
      clearInterval(bildirimIntervalId);
      clearInterval(intervalId);
      window.removeEventListener('pano-okundu', panoSayisiniGetir);
      window.removeEventListener('bildirimler-okundu', bildirimSayisiniGetir);
    };
  }, [kullanici]);

  function handleCikis() {
    setMobilMenuAcik(false);
    cikisYap();
    navigate('/login');
  }

  function menuKapat() {
    setMobilMenuAcik(false);
  }

  function rozet(sayi, kapaliMi = false) {
    const sayiDegeri = Number(sayi);
    if (!Number.isFinite(sayiDegeri) || sayiDegeri <= 0) return null;

    return (
      <span className={`${kapaliMi ? 'ml-auto md:absolute md:right-1 md:top-1' : 'ml-auto'} bg-red-500 text-white text-xs rounded-full min-w-5 h-5 px-1.5 flex items-center justify-center`}>
        {sayiDegeri > 9 ? '9+' : sayiDegeri}
      </span>
    );
  }

  function navRozetSayisi(badge) {
    if (!badge) return 0;
    if (badge === 'pano') return Math.max(Number(panoSayisi) || 0, Number(bildirimRozetleri.pano) || 0);
    return Number(bildirimRozetleri[badge]) || 0;
  }

  function navLinkSinifi(isActive) {
    return `flex items-center rounded-xl text-sm transition-all duration-300 relative ${
      kapali ? 'gap-3 px-3 py-3 md:justify-center md:gap-0 md:px-0' : 'gap-3 px-3 py-3'
    } ${
      isActive ? 'bg-[#10B981] text-[#03130d] shadow-[0_14px_30px_-20px_rgba(16,185,129,0.9)]' : 'text-white/70 hover:bg-white/10 hover:text-white'
    }`;
  }

  function navPasifSinifi() {
    return `flex items-center rounded-xl text-sm transition-all duration-300 relative cursor-not-allowed ${
      kapali ? 'gap-3 px-3 py-3 md:justify-center md:gap-0 md:px-0' : 'gap-3 px-3 py-3'
    } text-white/25 bg-transparent`;
  }

  function sistemSayfasiPasifMi(key) {
    return moduGridMi(aktifSistem) && MODU_GRID_PASIF_SAYFALAR.has(key);
  }

  function navEtiketi(label) {
    return (
      <span
        className={`overflow-hidden whitespace-nowrap transition-all duration-300 ${
          kapali ? 'max-w-[12rem] opacity-100 md:max-w-0 md:opacity-0' : 'max-w-[12rem] opacity-100'
        }`}
      >
        {label}
      </span>
    );
  }

  return (
    <div className="flex min-h-screen overflow-hidden">
      <header className="fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between border-b border-white/10 bg-[#080a0f]/95 px-4 text-white shadow-2xl backdrop-blur md:hidden">
        <button
          type="button"
          onClick={() => setMobilMenuAcik(true)}
          className="rounded-lg p-2 text-white/80 hover:bg-white/10 hover:text-white"
          aria-label="Menüyü aç"
        >
          <Menu size={21} />
        </button>
        <div className="min-w-0 px-3 text-center">
          <div className="truncate text-sm font-semibold">{sistemBilgisi(aktifSistem).marka}</div>
          <div className="truncate text-[11px] text-white/45">{sistemBilgisi(aktifSistem).alt}</div>
        </div>
        <NavLink
          to="/bildirimler"
          className="relative rounded-lg p-2 text-white/80 hover:bg-white/10 hover:text-white"
          aria-label="Bildirimler"
        >
          <Bell size={20} />
          {bildirimSayisi > 0 && (
            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[11px] text-white">
              {bildirimSayisi > 9 ? '9+' : bildirimSayisi}
            </span>
          )}
        </NavLink>
      </header>

      {mobilMenuAcik && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden"
          aria-label="Menüyü kapat"
          onClick={() => setMobilMenuAcik(false)}
        />
      )}

      <aside className={`fixed inset-y-0 left-0 z-50 flex h-dvh min-h-0 flex-col overflow-hidden bg-[#080a0f] text-white transition-all duration-300 ease-in-out md:relative md:z-auto md:h-screen ${kapali ? 'md:w-20' : 'md:w-72'} w-72 shrink-0 border-r border-white/10 ${mobilMenuAcik ? 'translate-x-0 shadow-2xl' : '-translate-x-full md:translate-x-0'}`}>
        <div className={`flex items-center py-4 ${kapali ? 'justify-between px-3 md:justify-center md:px-2' : 'justify-between px-4 md:justify-end'}`}>
          <button
            type="button"
            onClick={() => setMobilMenuAcik(false)}
            className="rounded-lg p-1.5 transition-colors hover:bg-white/10 md:hidden"
            aria-label="Menüyü kapat"
          >
            <X size={17} />
          </button>
          <button
            onClick={() => setKapali(!kapali)}
            className="hidden rounded-lg p-1.5 transition-colors hover:bg-white/10 md:block"
            aria-label={kapali ? 'Menüyü genişlet' : 'Menüyü daralt'}
          >
            {kapali ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>

        <div className={`mx-3 mb-4 rounded-2xl border border-white/10 bg-white/[0.035] transition-all duration-300 hover:bg-white/[0.06] ${kapali ? 'px-4 py-5 md:p-2' : 'px-4 py-5'}`}>
          <div className={`flex transition-all duration-300 ${kapali ? 'flex-col items-center text-center md:justify-center' : 'flex-col items-center text-center'}`}>
            <div className="relative shrink-0">
              <NavLink
                to="/profil"
                onClick={menuKapat}
                className="block rounded-full outline-none transition-transform duration-300 focus-visible:ring-2 focus-visible:ring-[#185FA5]"
                title="Profil"
              >
                <Avatar kullanici={kullanici} size={kapali && !mobilMenuAcik ? 40 : 80} className="transition-all duration-300" />
              </NavLink>
              <NavLink
                to="/bildirimler"
                onClick={menuKapat}
                className={`absolute flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-white/70 transition-all duration-300 hover:border-[#10B981]/45 hover:bg-[#10B981]/10 hover:text-[#8EF0C7] ${
                  kapali && !mobilMenuAcik ? 'hidden' : '-right-4 -top-4'
                }`}
                title="Bildirimler"
              >
                <Bell size={15} />
                {bildirimSayisi > 0 && (
                  <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[11px] rounded-full min-w-5 h-5 px-1 flex items-center justify-center">
                    {bildirimSayisi > 9 ? '9+' : bildirimSayisi}
                  </span>
                )}
              </NavLink>
            </div>
            <div
              className={`overflow-hidden transition-all duration-300 ${
                kapali ? 'mt-3 max-h-40 opacity-100 md:mt-0 md:max-h-0 md:opacity-0' : 'mt-3 max-h-40 opacity-100'
              }`}
            >
              <NavLink to="/profil" onClick={menuKapat} className="max-w-full rounded-md outline-none focus-visible:ring-2 focus-visible:ring-[#185FA5]">
                <div className="text-base font-semibold leading-tight truncate max-w-full">
                  <StyledName kullanici={kullanici} />
                </div>
                <div className="mt-1 text-xs text-white/50 truncate max-w-full">{kullaniciRolEtiketi(kullanici)}</div>
              </NavLink>
              {kullanici?.isim_gizli ? (
                <div className="mt-2 inline-flex items-center rounded-full border border-amber-300/20 bg-amber-300/10 px-2.5 py-1 text-[11px] font-medium text-amber-100">
                  Gizli Üye
                </div>
              ) : null}
            </div>
          </div>
        </div>

        <nav className="min-h-0 flex-1 overflow-y-auto px-3 space-y-1 pb-3">
          {navItems
            .filter(({ to }) => kullanici?.misafir || to !== '/harita' || kullanici?.rol_id || (kullanici?.haritalar || []).length > 0)
            .map(({ to, key, label, icon: Icon, badge }) => {
              const kilitli = kullanici?.misafir && !misafirSayfayaGirebilir(kullanici, key);
              const sistemPasif = sistemSayfasiPasifMi(key);
              if (kilitli || sistemPasif) {
                return (
                  <button
                    key={to}
                    type="button"
                    title={kapali ? label : undefined}
                    onClick={() => toast.error(sistemPasif ? 'Bu bölüm MODU-GRID sistemi için kullanılmıyor.' : 'Erişim yetkin yok')}
                    className={navPasifSinifi()}
                  >
                    <Icon size={18} className="shrink-0" />
                    {navEtiketi(label)}
                  </button>
                );
              }

              return (
                <NavLink
                  key={to}
                  to={to}
                  onClick={menuKapat}
                  title={kapali ? label : undefined}
                  className={({ isActive }) => navLinkSinifi(isActive)}
                >
                  <Icon size={18} className="shrink-0" />
                  {navEtiketi(label)}
                  {rozet(navRozetSayisi(badge), kapali)}
                </NavLink>
              );
            })}

          {!kullanici?.misafir && !!kullanici?.grup_lider && (
            <NavLink
              to="/grubum"
              onClick={menuKapat}
              title={kapali ? 'Ekibim' : undefined}
              className={({ isActive }) => navLinkSinifi(isActive)}
            >
              <UsersRound size={18} className="shrink-0" />
              {navEtiketi('Ekibim')}
            </NavLink>
          )}

          {!!kullanici?.admin && (
            <NavLink
              to="/admin"
              onClick={menuKapat}
              title={kapali ? 'Admin Paneli' : undefined}
              className={({ isActive }) => navLinkSinifi(isActive)}
            >
              <Settings size={18} className="shrink-0" />
              {navEtiketi('Admin Paneli')}
              {rozet(basvuruSayisi, kapali)}
            </NavLink>
          )}

          {!kullanici?.misafir && (
            <a
              href="https://wa.me"
              target="_blank"
              rel="noopener noreferrer"
              title={kapali ? 'Mesajlar' : undefined}
              className={`${navLinkSinifi(false)} text-white/70 hover:bg-white/10 hover:text-white`}
            >
              <ExternalLink size={18} className="shrink-0" />
              {navEtiketi('Mesajlar')}
            </a>
          )}
        </nav>

        <div className="shrink-0 border-t border-white/10 p-3 space-y-2">
          {!!kullanici?.admin && (
            <NavLink
              to="/guncellemeler"
              onClick={menuKapat}
              title={kapali ? 'Güncellemeler' : undefined}
              className={({ isActive }) => navLinkSinifi(isActive)}
            >
              <GitBranch size={18} className="shrink-0" />
              {navEtiketi('Güncellemeler')}
            </NavLink>
          )}

          <div
            className={`overflow-hidden px-3 transition-all duration-300 ${
              kapali ? 'max-h-0 py-0 opacity-0' : 'max-h-20 py-3 opacity-100'
            }`}
          >
            <div className="font-bold text-lg tracking-tight">{sistemBilgisi(aktifSistem).marka}</div>
            <div className="text-xs text-white/50">{sistemBilgisi(aktifSistem).alt}</div>
          </div>

          {(kullanici?.sistemler || []).length > 1 && (
            <button
              type="button"
              onClick={async () => {
                const sonraki = aktifSistem === 'teknofest' ? 'modu-grid' : 'teknofest';
                try {
                  await sistemDegistir(sonraki);
                  toast.success(`${sistemBilgisi(sonraki).marka} sistemine geçildi`);
                  navigate('/panel');
                  menuKapat();
                } catch (err) {
                  toast.error(err.response?.data?.hata || 'Sistem değiştirilemedi');
                }
              }}
              title={kapali ? 'Sistem değiştir' : undefined}
              className={`w-full ${navLinkSinifi(false)} text-white/70 hover:bg-white/10 hover:text-white`}
            >
              <GitBranch size={18} className="shrink-0" />
              {navEtiketi('Sistem değiştir')}
            </button>
          )}

          <button
            onClick={handleCikis}
            title={kapali ? 'Çıkış Yap' : undefined}
            className={`w-full ${navLinkSinifi(false)} text-white/70 hover:bg-red-500/20 hover:text-red-400`}
          >
            <LogOut size={18} className="shrink-0" />
            {navEtiketi('Çıkış Yap')}
          </button>
        </div>
      </aside>

      <main className="app-theme min-h-screen flex-1 min-w-0 overflow-y-auto overflow-x-hidden pt-14 md:h-screen md:pt-0">
        {children}
      </main>
    </div>
  );
}

