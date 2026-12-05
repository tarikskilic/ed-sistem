const express = require('express');
const { execFile } = require('child_process');
const path = require('path');
const { authMiddleware, adminMiddleware } = require('../middleware/auth');

const router = express.Router();
const repoPath = path.join(__dirname, '..', '..');

// --- GitHub API: çok-repo güncelleme akışı --------------------------------
// Depolar `GITHUB_DEPOLAR` env'i ile override edilir: "sahip/repo:Etiket,sahip/repo:Etiket".
// Tanımlı değilse aşağıdaki varsayılanlar kullanılır.
const VARSAYILAN_DEPOLAR = 'tarikskilic/yonetim-sistem:Yönetim Sistemi';

function depolariCozumle() {
  const ham = (process.env.GITHUB_DEPOLAR || VARSAYILAN_DEPOLAR).trim();
  return ham
    .split(',')
    .map((parca) => parca.trim())
    .filter(Boolean)
    .map((parca) => {
      const [tamAd, ...etiketParca] = parca.split(':');
      const temizTamAd = tamAd.trim();
      const ad = etiketParca.join(':').trim() || temizTamAd.split('/').pop();
      const id = temizTamAd.split('/').pop();
      return { id, ad, tamAd: temizTamAd };
    })
    .filter((d) => d.tamAd.includes('/'));
}

const DEPOLAR = depolariCozumle();
const GITHUB_TOKEN = () => process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';

// Basit bellek içi önbellek (TTL) — GitHub API limitini ve gecikmeyi azaltır.
const onbellek = new Map();
const ONBELLEK_TTL_MS = 60 * 1000;

function depoBul(id) {
  return DEPOLAR.find((d) => d.id === id || d.tamAd === id);
}

class GitHubHata extends Error {
  constructor(durum, mesaj) {
    super(mesaj);
    this.durum = durum;
  }
}

async function githubIstek(yol) {
  const onbellekli = onbellek.get(yol);
  if (onbellekli && Date.now() - onbellekli.zaman < ONBELLEK_TTL_MS) {
    return onbellekli.veri;
  }

  const token = GITHUB_TOKEN();
  const baslik = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'yonetim-sistemi',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) baslik.Authorization = `Bearer ${token}`;

  const kontrol = new AbortController();
  const zamanlayici = setTimeout(() => kontrol.abort(), 8000);
  let yanit;
  try {
    yanit = await fetch(`https://api.github.com${yol}`, { headers: baslik, signal: kontrol.signal });
  } catch {
    throw new GitHubHata(503, 'GitHub API\'sine ulaşılamadı');
  } finally {
    clearTimeout(zamanlayici);
  }

  if (!yanit.ok) {
    if (yanit.status === 401) throw new GitHubHata(502, 'GitHub token geçersiz (GITHUB_TOKEN kontrol edin)');
    if (yanit.status === 404) throw new GitHubHata(404, 'Depo bulunamadı veya token bu depoya erişemiyor');
    if (yanit.status === 403) {
      const kalan = yanit.headers.get('x-ratelimit-remaining');
      if (kalan === '0') throw new GitHubHata(429, 'GitHub API istek limiti doldu, biraz sonra deneyin');
      throw new GitHubHata(403, 'GitHub erişimi reddetti (token yetkisi yetersiz olabilir)');
    }
    throw new GitHubHata(502, `GitHub API hatası (${yanit.status})`);
  }

  const veri = await yanit.json();
  onbellek.set(yol, { veri, zaman: Date.now() });
  return veri;
}

function githubHataYanit(res, err) {
  if (err instanceof GitHubHata) {
    return res.status(err.durum).json({ hata: err.message });
  }
  return res.status(502).json({ hata: 'GitHub güncellemeleri alınamadı' });
}

// Yapılandırılmış depoların listesi + token'ın tanımlı olup olmadığı.
router.get('/depolar', authMiddleware, adminMiddleware, (req, res) => {
  res.json({
    tokenVar: Boolean(GITHUB_TOKEN()),
    depolar: DEPOLAR.map((d) => ({
      id: d.id,
      ad: d.ad,
      tamAd: d.tamAd,
      url: `https://github.com/${d.tamAd}`,
    })),
  });
});

// Bir deponun branch'leri + varsayılan branch.
router.get('/branchler', authMiddleware, adminMiddleware, async (req, res) => {
  const depo = depoBul(req.query.depo);
  if (!depo) return res.status(400).json({ hata: 'Geçersiz depo' });

  try {
    const [bilgi, branchler] = await Promise.all([
      githubIstek(`/repos/${depo.tamAd}`),
      githubIstek(`/repos/${depo.tamAd}/branches?per_page=100`),
    ]);
    const varsayilan = bilgi.default_branch;
    res.json({
      varsayilan,
      branchler: branchler
        .map((b) => ({
          ad: b.name,
          kisaHash: (b.commit?.sha || '').slice(0, 7),
          varsayilanMi: b.name === varsayilan,
        }))
        .sort((a, b) => (b.varsayilanMi - a.varsayilanMi) || a.ad.localeCompare(b.ad)),
    });
  } catch (err) {
    githubHataYanit(res, err);
  }
});

// Bir depo + branch için son commit'ler (kim, ne zaman, hangi mesaj).
router.get('/commitler', authMiddleware, adminMiddleware, async (req, res) => {
  const depo = depoBul(req.query.depo);
  if (!depo) return res.status(400).json({ hata: 'Geçersiz depo' });

  const branch = (req.query.branch || '').trim();
  const adet = Math.min(Math.max(parseInt(req.query.adet, 10) || 30, 1), 50);
  const sorgu = new URLSearchParams({ per_page: String(adet) });
  if (branch) sorgu.set('sha', branch);

  try {
    const ham = await githubIstek(`/repos/${depo.tamAd}/commits?${sorgu.toString()}`);
    const commitler = (Array.isArray(ham) ? ham : []).map((c) => {
      const yazarAd = c.commit?.author?.name || c.author?.login || 'Bilinmiyor';
      const commitleyenAd = c.commit?.committer?.name;
      return {
        hash: c.sha,
        kisaHash: (c.sha || '').slice(0, 7),
        mesaj: (c.commit?.message || '').split('\n')[0],
        yazar: yazarAd,
        yazarKullanici: c.author?.login || null,
        yazarAvatar: c.author?.avatar_url || null,
        tarih: c.commit?.author?.date || c.commit?.committer?.date || null,
        // Yazar ile commit'i atan farklıysa göster (ör. başkası adına push).
        commitleyen: commitleyenAd && commitleyenAd !== yazarAd ? commitleyenAd : null,
        url: c.html_url,
      };
    });
    res.json({ depo: depo.id, branch: branch || null, commitler });
  } catch (err) {
    githubHataYanit(res, err);
  }
});

function git(args) {
  return new Promise((resolve, reject) => {
    execFile('git', args, { cwd: repoPath, timeout: 5000 }, (error, stdout, stderr) => {
      if (error) {
        error.detay = stderr;
        reject(error);
        return;
      }
      resolve(stdout.trim());
    });
  });
}

async function okuGitHubDurumu(branch, mevcutHash) {
  try {
    const remote = await git(['config', '--get', 'remote.origin.url']);
    const remoteRef = await git(['ls-remote', 'origin', `refs/heads/${branch}`]);
    const githubHash = remoteRef.split(/\s+/)[0];
    if (!githubHash) return { remote, durum: 'bilinmiyor' };

    let geride = null;
    try {
      const sayi = await git(['rev-list', '--count', `${mevcutHash}..${githubHash}`]);
      geride = Number(sayi);
    } catch {
      geride = githubHash === mevcutHash ? 0 : null;
    }

    return {
      remote,
      durum: githubHash === mevcutHash ? 'guncel' : 'geride',
      githubHash,
      githubKisaHash: githubHash.slice(0, 7),
      geride,
    };
  } catch {
    return {
      durum: 'bilinmiyor',
      aciklama: 'GitHub ile baglanti kurulamadi veya origin okunamadi.',
    };
  }
}

router.get('/', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const [branch, mevcutHash, commitsRaw] = await Promise.all([
      git(['rev-parse', '--abbrev-ref', 'HEAD']),
      git(['rev-parse', 'HEAD']),
      git(['log', '-20', '--date=iso-strict', '--pretty=format:%H%x1f%h%x1f%an%x1f%ad%x1f%s']),
    ]);

    const commits = commitsRaw
      ? commitsRaw.split('\n').map((line) => {
        const [hash, kisaHash, yazar, tarih, mesaj] = line.split('\x1f');
        return { hash, kisaHash, yazar, tarih, mesaj };
      })
      : [];

    const github = await okuGitHubDurumu(branch, mevcutHash);

    res.json({
      branch,
      sunucuHash: mevcutHash,
      sunucuKisaHash: mevcutHash.slice(0, 7),
      github,
      commits,
    });
  } catch {
    res.status(503).json({
      hata: 'Git güncellemeleri okunamadı',
      aciklama: 'Sunucuda .git klasörü veya git komutu bulunamayabilir.',
    });
  }
});

module.exports = router;
