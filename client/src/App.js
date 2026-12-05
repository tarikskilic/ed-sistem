import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext';
import KorunanRota from './components/KorunanRota';
import Layout from './components/Layout';
import Login from './pages/Login';
import Basvuru from './pages/Basvuru';
import Panel from './pages/Panel';
import Harita from './pages/Harita';
import EkipIlerlemesi from './pages/EkipIlerlemesi';
import OrtakEgitim from './pages/OrtakEgitim';
import Gorevler from './pages/Gorevler';
import Pano from './pages/Pano';
import Yardim from './pages/Yardim';
import Kaynaklar from './pages/Kaynaklar';
import Admin from './pages/Admin';
import Profil from './pages/Profil';
import ProfilGoruntule from './pages/ProfilGoruntule';
import Bildirimler from './pages/Bildirimler';
import Guncellemeler from './pages/Guncellemeler';
import EhKonfigurator from './pages/EhKonfigurator';
import Grubum from './pages/Grubum';
import Forum from './pages/Forum';

function UygulamaRotalar() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/basvuru" element={<Basvuru />} />

      <Route
        path="/panel"
        element={
          <KorunanRota misafirSayfa="panel">
            <Layout><Panel /></Layout>
          </KorunanRota>
        }
      />
      <Route
        path="/harita"
        element={
          <KorunanRota misafirSayfa="harita">
            <Layout><Harita /></Layout>
          </KorunanRota>
        }
      />
      <Route
        path="/ekip-ilerlemesi"
        element={
          <KorunanRota misafirSayfa="ekip-ilerlemesi">
            <Layout><EkipIlerlemesi /></Layout>
          </KorunanRota>
        }
      />
      <Route
        path="/ortak-egitim"
        element={
          <KorunanRota misafirSayfa="ortak-egitim">
            <Layout><OrtakEgitim /></Layout>
          </KorunanRota>
        }
      />
      <Route
        path="/eh-konfigurator"
        element={
          <KorunanRota misafirSayfa="eh-konfigurator">
            <Layout><EhKonfigurator /></Layout>
          </KorunanRota>
        }
      />
      <Route
        path="/grubum"
        element={
          <KorunanRota liderGerekli>
            <Layout><Grubum /></Layout>
          </KorunanRota>
        }
      />
      <Route
        path="/gorevler"
        element={
          <KorunanRota misafirSayfa="gorevler">
            <Layout><Gorevler /></Layout>
          </KorunanRota>
        }
      />
      <Route
        path="/pano"
        element={
          <KorunanRota misafirSayfa="pano">
            <Layout><Pano /></Layout>
          </KorunanRota>
        }
      />
      <Route
        path="/yardim"
        element={
          <KorunanRota misafirSayfa="yardim">
            <Layout><Yardim /></Layout>
          </KorunanRota>
        }
      />
      <Route
        path="/kaynaklar"
        element={
          <KorunanRota misafirSayfa="kaynaklar">
            <Layout><Kaynaklar /></Layout>
          </KorunanRota>
        }
      />
      <Route
        path="/forum"
        element={
          <KorunanRota misafirSayfa="forum">
            <Layout><Forum /></Layout>
          </KorunanRota>
        }
      />
      <Route
        path="/admin"
        element={
          <KorunanRota adminGerekli>
            <Layout><Admin /></Layout>
          </KorunanRota>
        }
      />
      <Route
        path="/guncellemeler"
        element={
          <KorunanRota adminGerekli>
            <Layout><Guncellemeler /></Layout>
          </KorunanRota>
        }
      />
      <Route
        path="/profil"
        element={
          <KorunanRota>
            <Layout><Profil /></Layout>
          </KorunanRota>
        }
      />
      <Route
        path="/profil/:id"
        element={
          <KorunanRota>
            <Layout><ProfilGoruntule /></Layout>
          </KorunanRota>
        }
      />
      <Route
        path="/bildirimler"
        element={
          <KorunanRota>
            <Layout><Bildirimler /></Layout>
          </KorunanRota>
        }
      />

      <Route path="/" element={<Navigate to="/panel" replace />} />
      <Route path="*" element={<Navigate to="/panel" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <UygulamaRotalar />
        <Toaster
          position="top-right"
          toastOptions={{
            style: { fontSize: '14px' },
            success: { duration: 3000 },
            error: { duration: 4000 },
          }}
        />
      </AuthProvider>
    </BrowserRouter>
  );
}
