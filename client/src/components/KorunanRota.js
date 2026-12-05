import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ilkMisafirSayfasi, misafirSayfayaGirebilir } from '../utils/misafirYetkileri';
import { MODU_GRID_PASIF_SAYFALAR, moduGridMi } from '../utils/sistemler';

export default function KorunanRota({ children, adminGerekli = false, liderGerekli = false, misafirSayfa = null }) {
  const { kullanici, yukleniyor, aktifSistem } = useAuth();

  if (yukleniyor) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-[#185FA5] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!kullanici) return <Navigate to="/login" replace />;

  if (misafirSayfa && moduGridMi(aktifSistem) && MODU_GRID_PASIF_SAYFALAR.has(misafirSayfa)) {
    return <Navigate to="/panel" replace />;
  }

  if (misafirSayfa && !misafirSayfayaGirebilir(kullanici, misafirSayfa)) {
    return <Navigate to={ilkMisafirSayfasi(kullanici)} replace />;
  }

  if (adminGerekli && !kullanici.admin) return <Navigate to="/panel" replace />;

  if (liderGerekli && !kullanici.grup_lider) return <Navigate to="/panel" replace />;

  return children;
}
