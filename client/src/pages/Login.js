import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, Eye, EyeOff, FileText, Lock, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { SISTEMLER, SISTEM_LISTESI, sistemBilgisi } from '../utils/sistemler';

const LOGIN_STYLES = `
  .login-bg {
    position: fixed;
    inset: 0;
    overflow: hidden;
    background: radial-gradient(80% 60% at 50% 40%, #0a0d12 0%, #050608 60%, #000 100%);
  }
  .login-grid {
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px),
      linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px);
    background-size: 64px 64px;
    mask-image: radial-gradient(ellipse 80% 70% at 50% 50%, black 30%, transparent 85%);
    -webkit-mask-image: radial-gradient(ellipse 80% 70% at 50% 50%, black 30%, transparent 85%);
    animation: login-grid-pan 60s linear infinite;
  }
  .login-orb {
    position: absolute;
    border-radius: 9999px;
    filter: blur(80px);
    opacity: 0.55;
    mix-blend-mode: screen;
  }
  .login-orb-a {
    width: 620px;
    height: 620px;
    left: -180px;
    top: -160px;
    background: radial-gradient(closest-side, rgba(16,185,129,0.55), rgba(16,185,129,0) 70%);
    animation: login-orb-a 22s ease-in-out infinite alternate;
  }
  .login-orb-b {
    width: 560px;
    height: 560px;
    right: -160px;
    top: 20%;
    background: radial-gradient(closest-side, rgba(56,128,255,0.45), rgba(56,128,255,0) 70%);
    animation: login-orb-b 26s ease-in-out infinite alternate;
  }
  .login-orb-c {
    width: 720px;
    height: 720px;
    left: 30%;
    bottom: -260px;
    background: radial-gradient(closest-side, rgba(139,92,246,0.32), rgba(139,92,246,0) 70%);
    animation: login-orb-c 30s ease-in-out infinite alternate;
  }
  .login-beam {
    position: absolute;
    top: -50%;
    left: -50%;
    width: 200%;
    height: 200%;
    background: linear-gradient(115deg, transparent 35%, rgba(255,255,255,0.025) 48%, rgba(255,255,255,0.055) 50%, rgba(255,255,255,0.025) 52%, transparent 65%);
    animation: login-beam 14s linear infinite;
    mix-blend-mode: screen;
  }
  .login-stars, .login-stars::after {
    position: absolute;
    inset: 0;
    background-image:
      radial-gradient(1px 1px at 8% 14%, rgba(255,255,255,0.75), transparent 50%),
      radial-gradient(1px 1px at 22% 78%, rgba(255,255,255,0.6), transparent 50%),
      radial-gradient(1.5px 1.5px at 38% 32%, rgba(180,210,255,0.85), transparent 50%),
      radial-gradient(1px 1px at 55% 62%, rgba(255,255,255,0.5), transparent 50%),
      radial-gradient(1px 1px at 70% 18%, rgba(180,255,210,0.7), transparent 50%),
      radial-gradient(1.2px 1.2px at 82% 84%, rgba(255,255,255,0.65), transparent 50%);
    animation: login-twinkle 5s ease-in-out infinite;
  }
  .login-stars::after {
    content: '';
    background-image:
      radial-gradient(1px 1px at 17% 26%, rgba(255,255,255,0.55), transparent 50%),
      radial-gradient(1.2px 1.2px at 33% 88%, rgba(180,210,255,0.6), transparent 50%),
      radial-gradient(1px 1px at 48% 12%, rgba(255,255,255,0.5), transparent 50%),
      radial-gradient(1px 1px at 62% 48%, rgba(255,255,255,0.45), transparent 50%),
      radial-gradient(1.5px 1.5px at 76% 64%, rgba(180,255,210,0.6), transparent 50%);
    animation-delay: -2.5s;
  }
  .login-vignette {
    position: absolute;
    inset: 0;
    background: radial-gradient(120% 90% at 50% 50%, transparent 50%, rgba(0,0,0,0.55) 100%);
  }
  .login-card {
    background:
      radial-gradient(120% 80% at 0% 0%, rgba(255,255,255,0.04), transparent 50%),
      linear-gradient(180deg, rgba(22,22,24,0.96), rgba(12,12,14,0.96));
    border: 1px solid rgba(255,255,255,0.06);
    box-shadow: 0 0 0 1px rgba(255,255,255,0.04), 0 40px 80px -30px rgba(0,0,0,0.9);
  }
  @keyframes login-grid-pan {
    from { background-position: 0 0, 0 0; }
    to { background-position: 64px 64px, 64px 64px; }
  }
  @keyframes login-orb-a {
    0% { transform: translate(0,0) scale(1); }
    50% { transform: translate(120px,80px) scale(1.1); }
    100% { transform: translate(60px,160px) scale(0.95); }
  }
  @keyframes login-orb-b {
    0% { transform: translate(0,0) scale(1); }
    50% { transform: translate(-140px,60px) scale(1.08); }
    100% { transform: translate(-60px,200px) scale(0.92); }
  }
  @keyframes login-orb-c {
    0% { transform: translate(0,0) scale(1); }
    50% { transform: translate(80px,-120px) scale(1.05); }
    100% { transform: translate(-60px,-200px) scale(0.96); }
  }
  @keyframes login-beam {
    from { transform: translate(-30%,-30%) rotate(0deg); }
    to { transform: translate(-30%,-30%) rotate(360deg); }
  }
  @keyframes login-twinkle {
    0%,100% { opacity: 0.55; }
    50% { opacity: 1; }
  }
  @media (prefers-reduced-motion: reduce) {
    .login-grid, .login-orb, .login-beam, .login-stars, .login-stars::after { animation: none !important; }
  }
`;

function EdMark({ size = 36 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-label="ED Sistem">
      <defs>
        <linearGradient id="edStrokeLogin" x1="0" y1="0" x2="0" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0.65" />
        </linearGradient>
      </defs>
      <rect x="13" y="18" width="3" height="28" rx="1" fill="url(#edStrokeLogin)" />
      <rect x="13" y="18" width="13" height="3" rx="1" fill="url(#edStrokeLogin)" />
      <rect x="13" y="30.5" width="10" height="3" rx="1" fill="url(#edStrokeLogin)" />
      <rect x="13" y="43" width="13" height="3" rx="1" fill="url(#edStrokeLogin)" />
      <path
        d="M33 18 H40.5 a12 12 0 0 1 12 12 v4 a12 12 0 0 1 -12 12 H33 Z"
        fill="none"
        stroke="url(#edStrokeLogin)"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <circle cx="51" cy="13" r="2" fill="#10B981" />
    </svg>
  );
}

export default function Login() {
  const { girisYap } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ kullanici_adi: '', sifre: '' });
  const [secilenSistem, setSecilenSistem] = useState(localStorage.getItem('aktif_sistem') || SISTEMLER.TEKNOFEST);
  const [sifreGoster, setSifreGoster] = useState(false);
  const [hata, setHata] = useState('');
  const [yukleniyor, setYukleniyor] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (yukleniyor) return;

    if (!form.kullanici_adi.trim() || !form.sifre) {
      setHata('Kullanıcı adı ve şifre alanlarını doldur.');
      return;
    }

    setHata('');
    setYukleniyor(true);
    try {
      await girisYap(form.kullanici_adi, form.sifre, secilenSistem);
      navigate('/panel');
    } catch (err) {
      setHata(err.response?.data?.hata || 'Kullanıcı adı veya şifre hatalı.');
    } finally {
      setYukleniyor(false);
    }
  }

  return (
    <>
      <style>{LOGIN_STYLES}</style>

      <div className="login-bg" aria-hidden="true">
        <div className="login-grid" />
        <div className="login-orb login-orb-a" />
        <div className="login-orb login-orb-b" />
        <div className="login-orb login-orb-c" />
        <div className="login-beam" />
        <div className="login-stars" />
        <div className="login-vignette" />
      </div>

      <main className="relative z-10 flex min-h-screen items-center justify-center px-5 py-8 text-white">
        <div className="w-full max-w-[420px]">
          <div className="mb-7 flex flex-col items-center gap-3">
            <div className="relative">
              <EdMark size={38} />
              <div className="absolute inset-0 -z-10 rounded-full bg-[#10B981] opacity-40 blur-2xl" />
            </div>
            <div className="text-center">
              <div className="text-[13px] font-semibold uppercase tracking-[0.18em] text-white/85">
                {sistemBilgisi(secilenSistem).marka}
              </div>
              <div className="mt-1 text-[11px] font-medium tracking-wide text-white/40">
                {sistemBilgisi(secilenSistem).alt}
              </div>
            </div>
          </div>

          <section className="login-card relative overflow-hidden rounded-[28px]">
            <div className="pointer-events-none absolute -left-24 -top-24 h-[340px] w-[340px] rounded-full bg-[radial-gradient(closest-side,rgba(52,211,153,0.95)_0%,rgba(16,185,129,0.55)_35%,rgba(6,78,59,0)_75%)] blur-[2px] mix-blend-screen" />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />

            <div className="relative px-7 py-8 sm:px-9 sm:py-9">
              <h1 className="text-[34px] font-semibold leading-[1.05] tracking-tight text-white">
                Tekrar hoş geldin
              </h1>
              <p className="mt-2 text-sm text-white/45">
                Hesabına giriş yap.
              </p>

              <form onSubmit={handleSubmit} className="mt-7 space-y-4" noValidate>
                <div>
                  <label className="mb-2 block text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/40">
                    Sistem
                  </label>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {SISTEM_LISTESI.map((sistem) => {
                      const aktif = secilenSistem === sistem.id;
                      return (
                        <button
                          key={sistem.id}
                          type="button"
                          onClick={() => {
                            setSecilenSistem(sistem.id);
                            localStorage.setItem('aktif_sistem', sistem.id);
                            if (hata) setHata('');
                          }}
                          className={`rounded-2xl border px-4 py-3 text-left transition ${
                            aktif
                              ? 'border-[#10B981]/70 bg-[#10B981]/14 text-white shadow-[0_0_24px_rgba(16,185,129,0.18)]'
                              : 'border-white/[0.07] bg-white/[0.025] text-white/60 hover:border-white/15 hover:bg-white/[0.045]'
                          }`}
                        >
                          <span className="block text-sm font-semibold">{sistem.marka}</span>
                          <span className="mt-0.5 block text-xs text-white/40">{sistem.alt}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/40">
                    Kullanıcı Adı
                  </label>
                  <div className="flex h-12 items-center gap-3 rounded-[18px] border border-white/[0.07] bg-white/[0.025] px-4 transition hover:border-white/[0.11] focus-within:border-white/20 focus-within:bg-white/[0.04] focus-within:shadow-[0_0_0_4px_rgba(255,255,255,0.03)]">
                    <User size={17} className="text-white/35" />
                    <input
                      className="h-full flex-1 bg-transparent text-sm font-medium text-[#f4f6fb] outline-none placeholder:text-white/30"
                      type="text"
                      value={form.kullanici_adi}
                      onChange={(e) => {
                        setForm({ ...form, kullanici_adi: e.target.value });
                        if (hata) setHata('');
                      }}
                      placeholder="kullanici_adi"
                      autoComplete="username"
                      spellCheck={false}
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/40">
                    Şifre
                  </label>
                  <div className="flex h-12 items-center gap-3 rounded-[18px] border border-white/[0.07] bg-white/[0.025] px-4 transition hover:border-white/[0.11] focus-within:border-white/20 focus-within:bg-white/[0.04] focus-within:shadow-[0_0_0_4px_rgba(255,255,255,0.03)]">
                    <Lock size={17} className="text-white/35" />
                    <input
                      className="h-full flex-1 bg-transparent text-sm font-medium text-[#f4f6fb] outline-none placeholder:text-white/30"
                      type={sifreGoster ? 'text' : 'password'}
                      value={form.sifre}
                      onChange={(e) => {
                        setForm({ ...form, sifre: e.target.value });
                        if (hata) setHata('');
                      }}
                      placeholder="••••••••"
                      autoComplete="current-password"
                      spellCheck={false}
                    />
                    <button
                      type="button"
                      onClick={() => setSifreGoster((v) => !v)}
                      className="rounded-lg p-1.5 text-white/40 transition hover:bg-white/[0.06] hover:text-white/80"
                      aria-label={sifreGoster ? 'Şifreyi gizle' : 'Şifreyi göster'}
                    >
                      {sifreGoster ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                </div>

                <div aria-live="polite" className="min-h-[22px]">
                  {hata && (
                    <div className="flex items-center gap-2 text-[12.5px] text-red-300/90">
                      <AlertCircle size={15} className="shrink-0" />
                      <span>
                        <span className="font-semibold text-red-200">Giriş başarısız.</span> {hata}
                      </span>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={yukleniyor}
                  className="group flex h-12 w-full items-center justify-center gap-2 rounded-[18px] bg-[#10B981] text-sm font-semibold text-[#03130d] shadow-[0_18px_38px_-18px_rgba(16,185,129,0.9)] transition hover:scale-[1.01] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {yukleniyor ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-black/30 border-t-black" />
                      Doğrulanıyor
                    </>
                  ) : (
                    <>
                      Giriş Yap
                      <ArrowRight size={17} className="transition group-hover:translate-x-0.5" />
                    </>
                  )}
                </button>

                <div className="flex items-center gap-3 pt-1">
                  <div className="h-px flex-1 bg-gradient-to-r from-transparent to-white/10" />
                  <span className="text-[11px] uppercase tracking-[0.2em] text-white/35">veya</span>
                  <div className="h-px flex-1 bg-gradient-to-r from-white/10 to-transparent" />
                </div>

                <Link
                  to="/basvuru"
                  className="group relative flex w-full items-center justify-between overflow-hidden rounded-2xl border border-[#10B981]/35 bg-[#10B981]/10 px-4 py-4 text-[13.5px] font-medium text-white transition hover:border-[#10B981]/70 hover:bg-[#10B981]/16"
                >
                  <div className="absolute -right-10 -top-10 h-28 w-28 rounded-full bg-[#10B981]/20 blur-2xl transition group-hover:bg-[#10B981]/30" />
                  <span className="relative flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#10B981]/18 text-[#8EF0C7] ring-1 ring-[#10B981]/25">
                      <FileText size={17} />
                    </span>
                    <span>
                      <span className="block text-sm font-semibold">Üyelik Başvurusu</span>
                      <span className="mt-0.5 block text-xs font-normal text-white/45">
                        Ekibe katılmak için formu doldur.
                      </span>
                    </span>
                  </span>
                  <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-[#10B981] text-[#03130d] shadow-[0_0_24px_rgba(16,185,129,0.45)] transition group-hover:translate-x-0.5">
                    <ArrowRight size={14} />
                  </span>
                </Link>
              </form>
            </div>

            <div className="relative px-7 pb-7 text-center sm:px-9">
              <p className="text-[12.5px] text-white/40">
                Giriş hesabın yoksa başvuru üzerinden ekibe katılabilirsin.
              </p>
            </div>
          </section>
        </div>
      </main>
    </>
  );
}
