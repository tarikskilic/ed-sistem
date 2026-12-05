import { createContext, useContext, useState, useEffect } from 'react';
import api from '../api/client';
import { SISTEMLER, sistemGecerliMi } from '../utils/sistemler';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [kullanici, setKullanici] = useState(null);
  const [aktifSistem, setAktifSistemState] = useState(localStorage.getItem('aktif_sistem') || SISTEMLER.TEKNOFEST);
  const [yukleniyor, setYukleniyor] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      api.get('/auth/ben')
        .then((res) => {
          setKullanici(res.data);
          if (res.data?.aktif_sistem) setAktifSistemState(res.data.aktif_sistem);
        })
        .catch(() => {
          localStorage.removeItem('token');
          localStorage.removeItem('aktif_sistem');
        })
        .finally(() => setYukleniyor(false));
    } else {
      setYukleniyor(false);
    }
  }, []);

  async function girisYap(kullanici_adi, sifre, sistem = aktifSistem) {
    const secilenSistem = sistemGecerliMi(sistem) ? sistem : SISTEMLER.TEKNOFEST;
    localStorage.setItem('aktif_sistem', secilenSistem);
    setAktifSistemState(secilenSistem);
    const res = await api.post('/auth/giris', { kullanici_adi, sifre, sistem: secilenSistem });
    if (!res.data?.token) throw new Error('Token alinamadi');
    localStorage.setItem('token', res.data.token);
    localStorage.setItem('aktif_sistem', res.data.kullanici?.aktif_sistem || secilenSistem);
    setKullanici(res.data.kullanici);
    return res.data.kullanici;
  }

  async function sistemDegistir(sistem) {
    if (!sistemGecerliMi(sistem)) return;
    localStorage.setItem('aktif_sistem', sistem);
    setAktifSistemState(sistem);
    const res = await api.get('/auth/ben');
    setKullanici(res.data);
  }

  function cikisYap() {
    localStorage.removeItem('token');
    localStorage.removeItem('aktif_sistem');
    setKullanici(null);
  }

  function kullaniciyiGuncelle(yeniVeri) {
    setKullanici((prev) => ({ ...prev, ...yeniVeri }));
  }

  return (
    <AuthContext.Provider value={{ kullanici, yukleniyor, girisYap, cikisYap, kullaniciyiGuncelle, aktifSistem, sistemDegistir }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth AuthProvider icinde kullanilmali');
  return ctx;
}
