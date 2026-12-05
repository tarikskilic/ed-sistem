import { forwardRef, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';

const ACCENT = '#10B981';

const BIRIMLER = [
  'Mekanik',
  'Elektronik',
  'Yazılım',
  'AI / Görüntü İşleme',
  'Haberleşme',
  'Simülasyon',
  'Saha / Operasyon',
  'Dokümantasyon',
];

const DENEYIM = ['Yeni başlıyorum', '1-2 yıl', '3+ yıl', 'Uzman seviyesi'];

const BASVURU_STYLES = `
  .apply-page {
    --accent: ${ACCENT};
    min-height: 100vh;
    background: #000;
    color: #e6ecff;
    font-family: Inter, ui-sans-serif, system-ui;
  }
  .apply-display {
    font-family: "Space Grotesk", Inter, ui-sans-serif, system-ui;
  }
  .apply-bg {
    position: fixed;
    inset: 0;
    z-index: 0;
    overflow: hidden;
    pointer-events: none;
    background: radial-gradient(80% 60% at 50% 40%, #0a0d12 0%, #050608 60%, #000 100%);
  }
  .apply-orb {
    position: absolute;
    border-radius: 9999px;
    filter: blur(80px);
    opacity: 0.55;
    mix-blend-mode: screen;
    will-change: transform;
  }
  .apply-orb.a {
    width: 620px;
    height: 620px;
    left: -180px;
    top: -160px;
    background: radial-gradient(closest-side, rgba(16,185,129,0.55), rgba(16,185,129,0) 70%);
    animation: apply-drift-a 22s ease-in-out infinite alternate;
  }
  .apply-orb.b {
    width: 560px;
    height: 560px;
    right: -160px;
    top: 20%;
    background: radial-gradient(closest-side, rgba(56,128,255,0.45), rgba(56,128,255,0) 70%);
    animation: apply-drift-b 26s ease-in-out infinite alternate;
  }
  .apply-orb.c {
    width: 720px;
    height: 720px;
    left: 30%;
    bottom: -260px;
    background: radial-gradient(closest-side, rgba(139,92,246,0.32), rgba(139,92,246,0) 70%);
    animation: apply-drift-c 30s ease-in-out infinite alternate;
  }
  .apply-grid {
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px),
      linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px);
    background-size: 64px 64px;
    mask-image: radial-gradient(ellipse 80% 70% at 50% 50%, black 30%, transparent 85%);
    -webkit-mask-image: radial-gradient(ellipse 80% 70% at 50% 50%, black 30%, transparent 85%);
    animation: apply-grid-pan 60s linear infinite;
  }
  .apply-beam {
    position: absolute;
    top: -50%;
    left: -50%;
    width: 200%;
    height: 200%;
    background: linear-gradient(115deg, transparent 35%, rgba(255,255,255,0.025) 48%, rgba(255,255,255,0.055) 50%, rgba(255,255,255,0.025) 52%, transparent 65%);
    animation: apply-beam-sweep 14s linear infinite;
    mix-blend-mode: screen;
  }
  .apply-stars,
  .apply-stars::after {
    position: absolute;
    inset: 0;
    background-image:
      radial-gradient(1px 1px at 8% 14%, rgba(255,255,255,0.75), transparent 50%),
      radial-gradient(1px 1px at 22% 78%, rgba(255,255,255,0.6), transparent 50%),
      radial-gradient(1.5px 1.5px at 38% 32%, rgba(180,210,255,0.85), transparent 50%),
      radial-gradient(1px 1px at 55% 62%, rgba(255,255,255,0.5), transparent 50%),
      radial-gradient(1px 1px at 70% 18%, rgba(180,255,210,0.7), transparent 50%),
      radial-gradient(1.2px 1.2px at 82% 84%, rgba(255,255,255,0.65), transparent 50%),
      radial-gradient(1px 1px at 92% 42%, rgba(200,200,255,0.55), transparent 50%);
    animation: apply-twinkle 5s ease-in-out infinite;
  }
  .apply-stars::after {
    content: '';
    background-image:
      radial-gradient(1px 1px at 17% 26%, rgba(255,255,255,0.55), transparent 50%),
      radial-gradient(1.2px 1.2px at 33% 88%, rgba(180,210,255,0.6), transparent 50%),
      radial-gradient(1px 1px at 48% 12%, rgba(255,255,255,0.5), transparent 50%),
      radial-gradient(1px 1px at 62% 48%, rgba(255,255,255,0.45), transparent 50%),
      radial-gradient(1.5px 1.5px at 76% 64%, rgba(180,255,210,0.6), transparent 50%);
    animation-delay: -2.5s;
  }
  .apply-shooting {
    position: absolute;
    width: 140px;
    height: 1px;
    background: linear-gradient(90deg, rgba(255,255,255,0.9), rgba(255,255,255,0));
    transform-origin: left center;
    opacity: 0;
    filter: drop-shadow(0 0 6px rgba(180,220,255,0.8));
  }
  .apply-shooting.s1 { top: 18%; left: -10%; animation: apply-shoot 7s linear infinite 1s; }
  .apply-shooting.s2 { top: 36%; left: -10%; animation: apply-shoot 9s linear infinite 4s; }
  .apply-shooting.s3 { top: 62%; left: -10%; animation: apply-shoot 11s linear infinite 6s; }
  .apply-noise {
    position: absolute;
    inset: 0;
    opacity: 0.035;
    mix-blend-mode: overlay;
    background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.6 0'/></filter><rect width='100%25' height='100%25' filter='url(%23n)'/></svg>");
  }
  .apply-vignette {
    position: absolute;
    inset: 0;
    background: radial-gradient(120% 90% at 50% 50%, transparent 50%, rgba(0,0,0,0.55) 100%);
  }
  .apply-card {
    background:
      radial-gradient(120% 80% at 0% 0%, rgba(255,255,255,0.04), transparent 50%),
      linear-gradient(180deg, rgba(22,22,24,0.96), rgba(12,12,14,0.96));
    border: 1px solid rgba(255,255,255,0.06);
  }
  .apply-field {
    background: linear-gradient(180deg, rgba(255,255,255,0.025), rgba(255,255,255,0.012));
    border: 1px solid rgba(255,255,255,0.07);
    border-radius: 18px;
    transition: border-color .18s ease, box-shadow .18s ease, background .18s ease;
  }
  .apply-field:hover { border-color: rgba(255,255,255,0.11); }
  .apply-field.is-focused,
  .apply-field:focus-within {
    border-color: rgba(255,255,255,0.20);
    background: linear-gradient(180deg, rgba(255,255,255,0.04), rgba(255,255,255,0.015));
    box-shadow: 0 0 0 4px rgba(255,255,255,0.03);
  }
  .apply-field.is-error {
    border-color: rgba(248,113,113,0.45);
    box-shadow: 0 0 0 4px rgba(248,113,113,0.08);
  }
  .apply-input {
    width: 100%;
    background: transparent;
    color: #f4f6fb;
    outline: none;
    font: 500 14.5px/1.3 Inter, sans-serif;
    letter-spacing: 0;
  }
  .apply-input::placeholder { color: rgba(244,246,251,0.32); font-weight: 500; }
  .apply-shake { animation: apply-shake .35s ease-in-out; }
  .apply-fade { animation: apply-fade-in .22s ease-out both; }
  .apply-pulse-dot { animation: apply-pulse-dot 2s ease-in-out infinite; }
  .apply-submit:hover { transform: scale(1.01); }
  .apply-submit:active { transform: scale(0.98); }
  @keyframes apply-shake {
    0%,100% { transform: translateX(0); }
    20% { transform: translateX(-5px); }
    40% { transform: translateX(5px); }
    60% { transform: translateX(-3px); }
    80% { transform: translateX(3px); }
  }
  @keyframes apply-fade-in {
    from { opacity: 0; transform: translateY(2px); }
    to { opacity: 1; transform: translateY(0); }
  }
  @keyframes apply-pulse-dot {
    0%,100% { opacity: .55; transform: scale(1); }
    50% { opacity: 1; transform: scale(1.35); }
  }
  @keyframes apply-grid-pan {
    from { background-position: 0 0, 0 0; }
    to { background-position: 64px 64px, 64px 64px; }
  }
  @keyframes apply-drift-a {
    0% { transform: translate(0,0) scale(1); }
    50% { transform: translate(120px,80px) scale(1.1); }
    100% { transform: translate(60px,160px) scale(.95); }
  }
  @keyframes apply-drift-b {
    0% { transform: translate(0,0) scale(1); }
    50% { transform: translate(-140px,60px) scale(1.08); }
    100% { transform: translate(-60px,200px) scale(.92); }
  }
  @keyframes apply-drift-c {
    0% { transform: translate(0,0) scale(1); }
    50% { transform: translate(80px,-120px) scale(1.05); }
    100% { transform: translate(-60px,-200px) scale(.96); }
  }
  @keyframes apply-beam-sweep {
    from { transform: translate(-30%,-30%) rotate(0deg); }
    to { transform: translate(-30%,-30%) rotate(360deg); }
  }
  @keyframes apply-twinkle {
    0%,100% { opacity: .55; }
    50% { opacity: 1; }
  }
  @keyframes apply-shoot {
    0% { opacity: 0; transform: translateX(0) rotate(20deg); }
    4% { opacity: 1; }
    14% { opacity: 1; transform: translateX(120vw) rotate(20deg); }
    18%,100% { opacity: 0; transform: translateX(120vw) rotate(20deg); }
  }
  @media (prefers-reduced-motion: reduce) {
    .apply-orb, .apply-grid, .apply-beam, .apply-stars, .apply-stars::after, .apply-shooting, .apply-pulse-dot {
      animation: none !important;
    }
  }
`;

const Icon = {
  Back: (props) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M19 12H5M11 18l-6-6 6-6" />
    </svg>
  ),
  Check: (props) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M5 12l5 5L20 7" />
    </svg>
  ),
  Send: (props) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7Z" />
    </svg>
  ),
  Chevron: (props) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  ),
  Alert: (props) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 8v4M12 16h.01" />
    </svg>
  ),
};

function buildNeden({ telefon, okul, birim, deneyim, motivasyon }) {
  return [
    `Katılmak istediği birim: ${birim}`,
    deneyim ? `Deneyim seviyesi: ${deneyim}` : null,
    telefon ? `Telefon: ${telefon}` : null,
    okul ? `Okul / Bölüm: ${okul}` : null,
    '',
    'Motivasyon:',
    motivasyon,
  ].filter((line) => line !== null).join('\n');
}

export default function Basvuru() {
  const navigate = useNavigate();
  const firstRef = useRef(null);
  const [form, setForm] = useState({
    adSoyad: '',
    email: '',
    telefon: '',
    okul: '',
    birim: '',
    deneyim: '',
    motivasyon: '',
    kvkk: false,
  });
  const [focus, setFocus] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const [basvuruNo] = useState(() => Math.floor(100000 + Math.random() * 900000));

  useEffect(() => {
    const t = setTimeout(() => firstRef.current?.focus(), 280);
    return () => clearTimeout(t);
  }, []);

  const motMin = 30;
  const motMax = 400;
  const motCount = form.motivasyon.length;

  function update(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (error) setError('');
  }

  function fail(message) {
    setError(message);
    setShakeKey((key) => key + 1);
  }

  async function submit(e) {
    e.preventDefault();
    if (submitting || done) return;

    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim());
    if (!form.adSoyad.trim()) return fail('Ad soyad alanı zorunlu.');
    if (!emailOk) return fail('Geçerli bir e-posta gir.');
    if (!form.birim) return fail('Lütfen bir birim seç.');
    if (form.motivasyon.trim().length < motMin) return fail(`Motivasyon en az ${motMin} karakter olmalı.`);
    if (!form.kvkk) return fail('Devam etmek için aydınlatma metnini onayla.');

    setError('');
    setSubmitting(true);
    try {
      await api.post('/basvuru', {
        isim: form.adSoyad.trim(),
        eposta: form.email.trim(),
        kvkk_onay: form.kvkk,
        neden: buildNeden({
          telefon: form.telefon.trim(),
          okul: form.okul.trim(),
          birim: form.birim,
          deneyim: form.deneyim,
          motivasyon: form.motivasyon.trim(),
        }),
      });
      setDone(true);
    } catch (err) {
      fail(err.response?.data?.hata || 'Başvuru gönderilirken bir hata oluştu.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="apply-page relative min-h-screen w-full">
      <style>{BASVURU_STYLES}</style>
      <ApplyBackground />

      <div className="pointer-events-none absolute inset-0 z-[1] bg-[radial-gradient(70%_60%_at_50%_50%,rgba(255,255,255,0.018),transparent_65%)]" />

      <main className="relative z-10 flex min-h-screen w-full items-start justify-center px-5 py-10 sm:items-center sm:p-8">
        <div className="w-full max-w-[520px]">
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="mb-6 inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.025] px-3 py-1.5 text-[12px] font-medium text-white/65 transition hover:border-white/[0.14] hover:bg-white/[0.06] hover:text-white/90"
          >
            <Icon.Back className="h-3.5 w-3.5" />
            Giriş Sayfasına Dön
          </button>

          <header className="mb-7">
            <div className="mb-3 flex items-center gap-2">
              <div className="font-mono text-[10.5px] tracking-[0.2em] text-white/40">ED · TEKNOFEST 2026</div>
              <div className="h-px flex-1 bg-white/[0.08]" />
              <div className="font-mono text-[10.5px] tracking-[0.16em] text-white/40">FORM · 01/01</div>
            </div>
            <h1 className="apply-display text-[36px] font-semibold leading-[1.02] tracking-tight text-white sm:text-[42px]">
              Üyelik <span className="text-[#10B981]">Başvurusu.</span>
            </h1>
            <p className="mt-3 max-w-[440px] text-[14px] leading-relaxed text-white/55">
              Ekibimize katılmak istiyorsan, aşağıdaki formu doldur. Başvurun ekip lideri tarafından
              <span className="text-white/80"> 48 saat içinde</span> değerlendirilir.
            </p>
          </header>

          <section key={shakeKey} className={`relative rounded-[28px] ${error ? 'apply-shake' : ''}`}>
            <div
              className="pointer-events-none absolute inset-0 rounded-[28px]"
              style={{ boxShadow: '0 0 0 1px rgba(255,255,255,0.04), 0 40px 80px -30px rgba(0,0,0,0.9)' }}
            />

            <div className="apply-card relative overflow-hidden rounded-[28px]">
              <div className="pointer-events-none absolute -left-24 -top-24 h-[340px] w-[340px] rounded-full bg-[radial-gradient(closest-side,rgba(52,211,153,0.95)_0%,rgba(16,185,129,0.55)_35%,rgba(6,78,59,0)_75%)] blur-[2px] mix-blend-screen" />
              <div className="pointer-events-none absolute -left-10 -top-10 h-40 w-40 rounded-full bg-[radial-gradient(closest-side,rgba(52,211,153,0.95)_0%,transparent_70%)] opacity-70 blur-[6px] mix-blend-screen" />
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />

              {done ? (
                <SuccessState
                  accent={ACCENT}
                  adSoyad={form.adSoyad}
                  basvuruNo={basvuruNo}
                  onBack={() => navigate('/login')}
                />
              ) : (
                <form onSubmit={submit} className="relative space-y-5 px-7 py-8 sm:px-9 sm:py-9" noValidate>
                  <SectionLabel index="01" title="Kişisel Bilgiler" />

                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <TextField
                      ref={firstRef}
                      id="adSoyad"
                      label="Ad Soyad"
                      value={form.adSoyad}
                      onChange={(value) => update('adSoyad', value)}
                      onFocus={() => setFocus('ad')}
                      onBlur={() => setFocus(null)}
                      focused={focus === 'ad'}
                      placeholder="Kerem Aydın"
                      required
                    />
                    <TextField
                      id="email"
                      type="email"
                      label="E-posta"
                      value={form.email}
                      onChange={(value) => update('email', value)}
                      onFocus={() => setFocus('email')}
                      onBlur={() => setFocus(null)}
                      focused={focus === 'email'}
                      placeholder="kerem@takim.com"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <TextField
                      id="telefon"
                      type="tel"
                      label="Telefon"
                      value={form.telefon}
                      onChange={(value) => update('telefon', value)}
                      onFocus={() => setFocus('telefon')}
                      onBlur={() => setFocus(null)}
                      focused={focus === 'telefon'}
                      placeholder="+90 5.. ... .. .."
                      optional
                    />
                    <TextField
                      id="okul"
                      label="Okul / Bölüm"
                      value={form.okul}
                      onChange={(value) => update('okul', value)}
                      onFocus={() => setFocus('okul')}
                      onBlur={() => setFocus(null)}
                      focused={focus === 'okul'}
                      placeholder="ODTÜ - Makine Müh."
                      optional
                    />
                  </div>

                  <div className="pt-2">
                    <SectionLabel index="02" title="Katılmak İstediğin Birim" />
                  </div>

                  <ChipGroup
                    options={BIRIMLER}
                    value={form.birim}
                    onChange={(value) => update('birim', value === form.birim ? '' : value)}
                  />

                  <div>
                    <FieldLabel>
                      Deneyim Seviyesi <span className="font-normal text-white/30">(opsiyonel)</span>
                    </FieldLabel>
                    <SelectField
                      value={form.deneyim}
                      onChange={(value) => update('deneyim', value)}
                      placeholder="Seviye seç"
                      options={DENEYIM}
                      focused={focus === 'deneyim'}
                      onFocus={() => setFocus('deneyim')}
                      onBlur={() => setFocus(null)}
                    />
                  </div>

                  <div className="pt-2">
                    <SectionLabel index="03" title="Motivasyon" />
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-baseline justify-between">
                      <FieldLabel>Neden katılmak istiyorsun?</FieldLabel>
                      <span className={`font-mono text-[10.5px] ${motCount > motMax ? 'text-red-300' : motCount >= motMin ? 'text-white/55' : 'text-white/35'}`}>
                        {motCount}/{motMax}
                      </span>
                    </div>
                    <div className={`apply-field ${focus === 'motivasyon' ? 'is-focused' : ''} ${error && motCount < motMin ? 'is-error' : ''}`}>
                      <textarea
                        value={form.motivasyon}
                        onChange={(e) => update('motivasyon', e.target.value.slice(0, motMax))}
                        onFocus={() => setFocus('motivasyon')}
                        onBlur={() => setFocus(null)}
                        placeholder="Kendinden ve takıma ne katacağından kısaca bahset..."
                        rows={4}
                        className="apply-input resize-none px-4 py-3 placeholder:text-white/30"
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] text-white/35">
                      İpucu: önceki projelerin, ilgilendiğin teknolojiler ve haftalık ne kadar vakit ayırabileceğin işimize yarar.
                    </p>
                  </div>

                  <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3.5 transition hover:bg-white/[0.04]">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={form.kvkk}
                      onClick={() => update('kvkk', !form.kvkk)}
                      className="mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md transition"
                      style={{
                        background: form.kvkk ? ACCENT : 'transparent',
                        border: form.kvkk ? `1px solid ${ACCENT}` : '1px solid rgba(255,255,255,0.18)',
                      }}
                    >
                      {form.kvkk && <Icon.Check className="h-3 w-3 text-black" />}
                    </button>
                    <span className="text-[12.5px] leading-relaxed text-white/65">
                      <span className="font-medium text-white/85">Aydınlatma metnini</span> okudum.
                      Kişisel verilerimin başvuru değerlendirme amacıyla işlenmesine onay veriyorum.
                    </span>
                  </label>

                  <div aria-live="polite" className="min-h-[20px]">
                    {error && (
                      <div className="apply-fade flex items-center gap-2 px-1 text-[12.5px] text-red-300/90">
                        <Icon.Alert className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          <span className="font-semibold text-red-200">Eksik bilgi.</span> {error}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:items-center">
                    <button
                      type="button"
                      onClick={() => navigate('/login')}
                      className="rounded-2xl border border-white/[0.08] bg-white/[0.025] px-5 py-3 text-[13.5px] font-medium text-white/75 transition hover:bg-white/[0.05] hover:text-white/95 sm:flex-shrink-0"
                    >
                      İptal
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="apply-submit apply-display group flex flex-1 items-center justify-center gap-2 rounded-2xl px-5 py-3 text-[14px] font-semibold tracking-tight transition disabled:cursor-not-allowed disabled:opacity-80"
                      style={{
                        background: ACCENT,
                        color: '#03130d',
                        boxShadow: `0 0 0 1px ${ACCENT}, 0 10px 24px -8px ${ACCENT}aa`,
                      }}
                    >
                      {submitting ? (
                        <>
                          <span className="h-4 w-4 animate-spin rounded-full border-2 border-black/30 border-t-black" />
                          Gönderiliyor...
                        </>
                      ) : (
                        <>
                          Başvuruyu Gönder
                          <Icon.Send className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </section>

          <footer className="mt-6 flex items-center justify-center gap-2 text-[11px] text-white/25">
            <span className="font-mono">© 2026 ED Sistem</span>
            <span>·</span>
            <span>Başvurular SSL ile korunur</span>
          </footer>
        </div>
      </main>
    </div>
  );
}

function ApplyBackground() {
  return (
    <div className="apply-bg" aria-hidden="true">
      <div className="apply-grid" />
      <div className="apply-orb a" />
      <div className="apply-orb b" />
      <div className="apply-orb c" />
      <div className="apply-beam" />
      <div className="apply-stars" />
      <div className="apply-shooting s1" />
      <div className="apply-shooting s2" />
      <div className="apply-shooting s3" />
      <div className="apply-noise" />
      <div className="apply-vignette" />
    </div>
  );
}

function SectionLabel({ index, title }) {
  return (
    <div className="flex items-center gap-3">
      <span className="font-mono text-[10.5px] tracking-[0.18em] text-white/35">{index}</span>
      <div className="h-px w-4 bg-white/10" />
      <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/65">{title}</span>
    </div>
  );
}

function FieldLabel({ children }) {
  return <div className="mb-1.5 text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/45">{children}</div>;
}

const TextField = forwardRef(function TextField(
  { id, label, type = 'text', value, onChange, onFocus, onBlur, focused, placeholder, required, optional },
  ref
) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/45">
          {label}
          {required && <span className="font-normal normal-case text-white/30"> *</span>}
        </span>
        {optional && <span className="text-[10px] text-white/30">opsiyonel</span>}
      </div>
      <div className={`apply-field ${focused ? 'is-focused' : ''}`}>
        <input
          ref={ref}
          id={id}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={onFocus}
          onBlur={onBlur}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          className="apply-input px-4 py-3"
        />
      </div>
    </div>
  );
});

function ChipGroup({ options, value, onChange }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((option) => {
        const active = value === option;
        return (
          <button
            key={option}
            type="button"
            onClick={() => onChange(option)}
            className="rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition"
            style={{
              background: active ? `${ACCENT}26` : 'rgba(255,255,255,0.025)',
              border: `1px solid ${active ? ACCENT : 'rgba(255,255,255,0.08)'}`,
              color: active ? '#ffffff' : 'rgba(255,255,255,0.7)',
              boxShadow: active ? `0 0 0 3px ${ACCENT}1a` : 'none',
            }}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}

function SelectField({ value, options, onChange, placeholder, focused, onFocus, onBlur }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    function onDoc(e) {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false);
        onBlur?.();
      }
    }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [onBlur]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((current) => !current);
          if (!open) onFocus?.();
          else onBlur?.();
        }}
        className={`apply-field flex w-full items-center justify-between px-4 py-3 text-left ${focused || open ? 'is-focused' : ''}`}
      >
        <span className={`text-[14.5px] font-medium ${value ? 'text-white' : 'text-white/35'}`}>
          {value || placeholder}
        </span>
        <Icon.Chevron className={`h-4 w-4 text-white/45 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="apply-fade absolute z-30 mt-1.5 w-full rounded-2xl border border-white/[0.08] bg-[#101012]/95 p-1.5 shadow-2xl backdrop-blur-xl">
          {options.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => {
                onChange(option);
                setOpen(false);
                onBlur?.();
              }}
              className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13.5px] text-white/80 hover:bg-white/[0.06]"
            >
              {option}
              {value === option && <Icon.Check className="h-3.5 w-3.5 text-white/60" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function SuccessState({ accent, adSoyad, basvuruNo, onBack }) {
  const firstName = adSoyad.trim().split(' ')[0];

  return (
    <div className="apply-fade relative px-7 py-12 text-center sm:px-9">
      <div
        className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full"
        style={{ background: `${accent}22`, border: `1px solid ${accent}55`, boxShadow: `0 0 30px ${accent}40` }}
      >
        <Icon.Check className="h-6 w-6" style={{ color: accent }} />
      </div>
      <h2 className="apply-display text-[26px] font-semibold tracking-tight text-white">
        Başvurun alındı{firstName ? `, ${firstName}` : ''}.
      </h2>
      <p className="mx-auto mt-2 max-w-[340px] text-[14px] text-white/55">
        Ekip lideri başvurunu en geç <span className="text-white/80">48 saat içinde</span> değerlendirecek.
        Sonuç e-posta ile iletilecek.
      </p>
      <div className="mt-7 inline-flex items-center gap-3 rounded-full border border-white/[0.08] bg-white/[0.025] px-4 py-2 font-mono text-[11px] text-white/55">
        <span className="apply-pulse-dot inline-block h-1.5 w-1.5 rounded-full" style={{ background: accent }} />
        Başvuru #ED-{basvuruNo}
      </div>
      <div className="mt-7">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-2xl border border-white/[0.08] bg-white/[0.025] px-5 py-3 text-[13.5px] font-medium text-white/85 transition hover:bg-white/[0.05]"
        >
          <Icon.Back className="h-4 w-4" />
          Giriş Sayfasına Dön
        </button>
      </div>
    </div>
  );
}
