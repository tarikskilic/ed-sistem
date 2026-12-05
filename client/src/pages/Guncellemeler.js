import { useEffect, useState } from 'react';
import { GitBranch, GitCommit, RefreshCw, AlertCircle, CheckCircle2, Server } from 'lucide-react';
import api from '../api/client';
import { goreceliZaman } from '../utils/tarih';

export default function Guncellemeler() {
  const [veri, setVeri] = useState({ branch: '', commits: [], github: {} });
  const [yukleniyor, setYukleniyor] = useState(true);
  const [hata, setHata] = useState('');

  function guncellemeleriGetir() {
    setYukleniyor(true);
    setHata('');
    api.get('/guncellemeler')
      .then((res) => setVeri(res.data))
      .catch((err) => {
        setHata(err.response?.data?.aciklama || err.response?.data?.hata || 'Güncellemeler alınamadı');
      })
      .finally(() => setYukleniyor(false));
  }

  useEffect(() => {
    guncellemeleriGetir();
  }, []);

  const githubDurum = veri.github?.durum;
  const githubMetin = (() => {
    if (githubDurum === 'guncel') return 'Sunucu güncel';
    if (githubDurum === 'geride') {
      if (veri.github?.geride !== null && veri.github?.geride !== undefined) {
        return `Sunucu ${veri.github.geride} commit geride`;
      }
      return "Sunucu GitHub'dan geride";
    }
    return 'Kontrol edilemedi';
  })();

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-100">Güncellemeler</h1>
          <p className="text-gray-400 text-sm mt-1">Sunucudaki Git kayıtları ve GitHub durumu</p>
        </div>
        <button
          onClick={guncellemeleriGetir}
          disabled={yukleniyor}
          className="btn-secondary inline-flex items-center justify-center gap-2"
        >
          <RefreshCw size={16} className={yukleniyor ? 'animate-spin' : ''} />
          Yenile
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
        <div className="card p-5">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#10B981]/15 text-[#10B981] flex items-center justify-center">
              <GitBranch size={20} />
            </div>
            <div>
              <div className="text-xs uppercase tracking-wide text-gray-500 font-semibold">Aktif branch</div>
              <div className="font-semibold text-gray-100">{veri.branch || '-'}</div>
            </div>
          </div>
        </div>
        <div className="card p-5">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#185FA5]/15 text-[#60A5FA] flex items-center justify-center">
              <Server size={20} />
            </div>
            <div>
              <div className="text-xs uppercase tracking-wide text-gray-500 font-semibold">Sunucuda çalışan</div>
              <div className="font-mono font-semibold text-gray-100">{veri.sunucuKisaHash || '-'}</div>
            </div>
          </div>
        </div>
        <div className="card p-5">
          <div className="flex items-center gap-3">
            <div className={`h-10 w-10 rounded-xl flex items-center justify-center ${
              githubDurum === 'guncel'
                ? 'bg-[#10B981]/15 text-[#10B981]'
                : githubDurum === 'geride'
                  ? 'bg-red-500/15 text-red-300'
                  : 'bg-amber-500/15 text-amber-300'
            }`}>
              {githubDurum === 'guncel' ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />}
            </div>
            <div>
              <div className="text-xs uppercase tracking-wide text-gray-500 font-semibold">GitHub durumu</div>
              <div className="font-semibold text-gray-100">{githubMetin}</div>
              {veri.github?.githubKisaHash && (
                <div className="text-xs text-gray-500 mt-0.5">GitHub: {veri.github.githubKisaHash}</div>
              )}
            </div>
          </div>
        </div>
      </div>

      {hata ? (
        <div className="card p-5 flex items-start gap-3 text-amber-200 bg-amber-500/10 border-amber-500/20">
          <AlertCircle size={20} className="shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">Git bilgisi okunamadı</div>
            <p className="text-sm mt-1">{hata}</p>
          </div>
        </div>
      ) : (
        <div className="card p-5">
          {yukleniyor ? (
            <div className="py-10 flex justify-center">
              <div className="w-8 h-8 border-4 border-[#185FA5] border-t-transparent rounded-full animate-spin" />
            </div>
          ) : veri.commits.length === 0 ? (
            <p className="text-sm text-gray-400 py-8 text-center">Henüz güncelleme kaydı yok</p>
          ) : (
            <div className="divide-y divide-white/10">
              {veri.commits.map((commit) => (
                <div key={commit.hash} className="py-4 flex items-start gap-3">
                  <div className="mt-1 h-9 w-9 rounded-xl bg-[#185FA5]/10 text-[#60A5FA] flex items-center justify-center shrink-0">
                    <GitCommit size={18} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-gray-100 break-words">{commit.mesaj}</span>
                      <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs font-mono text-gray-400">
                        {commit.kisaHash}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-gray-500">
                      {commit.yazar} · {goreceliZaman(commit.tarih)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
