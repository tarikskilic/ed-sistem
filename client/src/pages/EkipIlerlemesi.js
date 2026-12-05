import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import Avatar from '../components/Avatar';
import StyledName from '../components/StyledName';
import { FileDown } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

function pdfMetin(deger) {
  return String(deger ?? '-')
    .replace(/ğ/g, 'g').replace(/Ğ/g, 'G')
    .replace(/ü/g, 'u').replace(/Ü/g, 'U')
    .replace(/ş/g, 's').replace(/Ş/g, 'S')
    .replace(/ı/g, 'i').replace(/İ/g, 'I')
    .replace(/ö/g, 'o').replace(/Ö/g, 'O')
    .replace(/ç/g, 'c').replace(/Ç/g, 'C');
}

function durumMetni(durum) {
  const map = {
    acik: 'Yardim bekliyor',
    yardim_ediliyor: 'Yardim ediliyor',
    kapandi: 'Cozuldu',
    bekliyor: 'Yapilacak',
    devam: 'Devam ediyor',
    test: 'Testte',
    tamamlandi: 'Tamamlandi',
  };
  return map[durum] || durum || '-';
}

function kisaTarih(tarih) {
  return tarih ? new Date(tarih).toLocaleDateString('tr-TR') : '-';
}

function dosyaOzeti(kaynak) {
  if (Array.isArray(kaynak.dosyalar) && kaynak.dosyalar.length > 0) {
    return kaynak.dosyalar.map((d) => d.dosya_adi || d.url || 'Dosya').join(', ');
  }
  return kaynak.url || '-';
}

function raporOzeti(ekip, detaylar) {
  const toplamUye = ekip.length;
  const toplamTamamlanan = ekip.reduce((sum, u) => sum + (Number(u.tamamlanan_konu) || 0), 0);
  const toplamKonu = ekip.reduce((sum, u) => sum + (Number(u.toplam_konu) || 0), 0);
  const ortalama = toplamKonu > 0 ? Math.round((toplamTamamlanan / toplamKonu) * 100) : 0;
  const enIyi = ekip.reduce((best, u) => (Number(u.yuzde) || 0) > (Number(best?.yuzde) || 0) ? u : best, null);
  return {
    toplamUye,
    ortalama,
    toplamTamamlanan,
    enIyi: enIyi?.isim || 'Yok',
    yardimSayisi: detaylar.yardimlar.length,
    kaynakSayisi: detaylar.kaynaklar.length,
    gorevSayisi: detaylar.gorevler.length,
  };
}

function bolumBasligi(doc, baslik, y) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(17, 24, 39);
  doc.text(pdfMetin(baslik), 14, y);
  return y + 4;
}

function ekibinGenelNotu(ekip) {
  if (ekip.length === 0) return 'Raporda aktif uye bulunmuyor.';
  const toplamTamamlanan = ekip.reduce((sum, u) => sum + (Number(u.tamamlanan_konu) || 0), 0);
  const toplamKonu = ekip.reduce((sum, u) => sum + (Number(u.toplam_konu) || 0), 0);
  const ortalama = toplamKonu > 0 ? Math.round((toplamTamamlanan / toplamKonu) * 100) : 0;
  const baslayan = ekip.filter((u) => Number(u.tamamlanan_konu) > 0).length;
  return `Ekip genel ilerleme orani %${ortalama}. ${baslayan} uye en az bir konu tamamlamis durumda.`;
}

function exportPDF(ekip, detaylar) {
  const doc = new jsPDF();
  const ozet = raporOzeti(ekip, detaylar);

  doc.setFillColor(8, 10, 15);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('ED Sistem - Ekip Ilerleme Raporu', 14, 16);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(190, 198, 210);
  doc.text(`Olusturma tarihi: ${new Date().toLocaleDateString('tr-TR')}`, 14, 24);

  const kartlar = [
    ['Toplam Uye', ozet.toplamUye],
    ['Ortalama', `%${ozet.ortalama}`],
    ['Tamamlanan', ozet.toplamTamamlanan],
    ['Aktif Gorev', ozet.gorevSayisi],
  ];
  kartlar.forEach(([label, value], index) => {
    const x = 14 + index * 47;
    doc.setFillColor(245, 247, 250);
    doc.roundedRect(x, 42, 42, 18, 2, 2, 'F');
    doc.setFontSize(8);
    doc.setTextColor(107, 114, 128);
    doc.text(pdfMetin(label), x + 4, 49);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(17, 24, 39);
    doc.text(pdfMetin(value), x + 4, 56);
    doc.setFont('helvetica', 'normal');
  });

  autoTable(doc, {
    startY: 70,
    head: [['Isim', 'Rol', 'Tamamlanan', 'Toplam', 'Ilerleme']],
    body: ekip.map((u) => [
      pdfMetin(u.isim || 'Gizli Uye'),
      pdfMetin(u.rol_isim || '-'),
      u.tamamlanan_konu,
      u.toplam_konu,
      `%${u.yuzde}`,
    ]),
    styles: { fontSize: 9, cellPadding: 3 },
    headStyles: { fillColor: [16, 185, 129], textColor: [3, 19, 13] },
    alternateRowStyles: { fillColor: [247, 249, 252] },
  });

  let y = doc.lastAutoTable.finalY + 10;
  doc.setFontSize(9);
  doc.setTextColor(75, 85, 99);
  doc.text(pdfMetin(ekibinGenelNotu(ekip)), 14, y, { maxWidth: 180 });
  y += 12;

  y = bolumBasligi(doc, 'Yardim Talepleri', y);
  autoTable(doc, {
    startY: y,
    head: [['Isteyen', 'Yardim eden', 'Konu', 'Durum']],
    body: detaylar.yardimlar.length ? detaylar.yardimlar.map((t) => [
      pdfMetin(t.isteyen_isim || 'Gizli Uye'),
      pdfMetin(t.yardimci_isim || 'Henuz yok'),
      pdfMetin(t.konu_baslik || '-'),
      pdfMetin(durumMetni(t.durum)),
    ]) : [['Kayit yok', '-', '-', '-']],
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [31, 41, 55] },
  });

  y = doc.lastAutoTable.finalY + 10;
  y = bolumBasligi(doc, 'Kaynak Paylasimlari', y);
  autoTable(doc, {
    startY: y,
    head: [['Paylasan', 'Baslik', 'Icerik', 'Kategori']],
    body: detaylar.kaynaklar.length ? detaylar.kaynaklar.map((k) => [
      pdfMetin(k.ekleyen_isim || 'Gizli Uye'),
      pdfMetin(k.baslik || '-'),
      pdfMetin(dosyaOzeti(k)),
      pdfMetin(k.kategori || '-'),
    ]) : [['Kayit yok', '-', '-', '-']],
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [31, 41, 55] },
  });

  y = doc.lastAutoTable.finalY + 10;
  y = bolumBasligi(doc, 'Atanan Gorevler', y);
  autoTable(doc, {
    startY: y,
    head: [['Gorev', 'Atayan', 'Atanan', 'Durum', 'Son tarih']],
    body: detaylar.gorevler.length ? detaylar.gorevler.map((g) => [
      pdfMetin(g.baslik || '-'),
      pdfMetin(g.atayan_isim || '-'),
      pdfMetin(g.atanan_isim || '-'),
      pdfMetin(durumMetni(g.durum)),
      pdfMetin(kisaTarih(g.son_tarih)),
    ]) : [['Kayit yok', '-', '-', '-', '-']],
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [31, 41, 55] },
  });

  doc.save(`ekip-ilerleme-${new Date().toISOString().slice(0, 10)}.pdf`);
}

function exportExcel(ekip, detaylar) {
  const veri = ekip.map((u) => ({
    Isim: u.isim || 'Gizli Uye',
    Rol: u.rol_isim || '-',
    'Tamamlanan Konu': u.tamamlanan_konu,
    'Toplam Konu': u.toplam_konu,
    'Ilerleme (%)': u.yuzde,
    'Ortak Egitim Tamamlanan': u.ortak_tamamlanan ?? '-',
    'Ortak Egitim Toplam': u.ortak_toplam ?? '-',
  }));
  const ws = XLSX.utils.json_to_sheet(veri);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Ilerleme');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
    detaylar.yardimlar.length ? detaylar.yardimlar.map((t) => ({
      Isteyen: t.isteyen_isim || 'Gizli Uye',
      'Yardim Eden': t.yardimci_isim || 'Henuz yok',
      Konu: t.konu_baslik || '-',
      Aciklama: t.aciklama || '-',
      Durum: durumMetni(t.durum),
      Tarih: kisaTarih(t.olusturma_tarihi),
    })) : [{ Durum: 'Kayit yok' }]
  ), 'Yardim');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
    detaylar.kaynaklar.length ? detaylar.kaynaklar.map((k) => ({
      Paylasan: k.ekleyen_isim || 'Gizli Uye',
      Baslik: k.baslik || '-',
      Icerik: dosyaOzeti(k),
      Kategori: k.kategori || '-',
      Aciklama: k.aciklama || '-',
      Tarih: kisaTarih(k.olusturma_tarihi),
    })) : [{ Durum: 'Kayit yok' }]
  ), 'Kaynaklar');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
    detaylar.gorevler.length ? detaylar.gorevler.map((g) => ({
      Gorev: g.baslik || '-',
      Atayan: g.atayan_isim || '-',
      Atanan: g.atanan_isim || '-',
      Durum: durumMetni(g.durum),
      'Son Tarih': kisaTarih(g.son_tarih),
      Aciklama: g.aciklama || '-',
    })) : [{ Durum: 'Kayit yok' }]
  ), 'Gorevler');
  XLSX.writeFile(wb, `ekip-ilerleme-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export default function EkipIlerlemesi() {
  const { kullanici } = useAuth();
  const [ekip, setEkip] = useState([]);
  const [raporDetaylari, setRaporDetaylari] = useState({ yardimlar: [], kaynaklar: [], gorevler: [] });
  const [gruplar, setGruplar] = useState([]);
  const [seciliGrup, setSeciliGrup] = useState('');
  const [yukleniyor, setYukleniyor] = useState(true);

  useEffect(() => {
    api.get('/gruplar').then((res) => setGruplar(res.data)).catch(() => setGruplar([]));
  }, []);

  useEffect(() => {
    let aktif = true;
    setYukleniyor(true);
    const url = seciliGrup ? `/harita/ilerleme/ekip?grup_id=${seciliGrup}` : '/harita/ilerleme/ekip';
    const gorevUrl = seciliGrup ? `/gorevler?grup_id=${seciliGrup}` : '/gorevler';
    Promise.all([
      api.get(url),
      api.get('/yardim').catch(() => ({ data: [] })),
      api.get('/kaynaklar').catch(() => ({ data: [] })),
      api.get(gorevUrl).catch(() => ({ data: [] })),
    ])
      .then(([ilerleme, yardim, kaynak, gorev]) => {
        if (!aktif) return;
        setEkip(ilerleme.data);
        setRaporDetaylari({
          yardimlar: yardim.data || [],
          kaynaklar: kaynak.data || [],
          gorevler: gorev.data || [],
        });
      })
      .catch((err) => { if (aktif) toast.error(err.response?.data?.hata || 'Ekip yüklenemedi'); })
      .finally(() => { if (aktif) setYukleniyor(false); });
    return () => { aktif = false; };
  }, [seciliGrup]);

  if (yukleniyor && ekip.length === 0) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="w-8 h-8 border-4 border-[#10B981] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-100">Ekip İlerlemesi</h1>
          <p className="text-gray-400 text-sm mt-1">{ekip.length} aktif üye</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {kullanici?.admin && ekip.length > 0 && (
            <>
              <button
                onClick={() => exportPDF(ekip, raporDetaylari)}
                className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-gray-300 transition hover:bg-white/10 hover:text-white"
              >
                <FileDown size={14} />
                PDF
              </button>
              <button
                onClick={() => exportExcel(ekip, raporDetaylari)}
                className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-gray-300 transition hover:bg-white/10 hover:text-white"
              >
                <FileDown size={14} />
                Excel
              </button>
            </>
          )}
        </div>
        {(kullanici?.admin || gruplar.length > 1) && (
          <div className="min-w-[200px]">
            <label className="form-label">Ekip filtresi</label>
            <select
              className="form-input"
              value={seciliGrup}
              onChange={(e) => setSeciliGrup(e.target.value)}
            >
              <option value="">Tüm ekip</option>
              {gruplar.map((g) => (
                <option key={g.id} value={g.id}>{g.isim}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="space-y-3">
        {ekip.map((uye) => {
          const gosterilecekIsim = uye.isim || 'Gizli Üye';
          const isimStili = {
            isim: gosterilecekIsim,
            isim_renk: uye.isim ? uye.isim_renk : '#6B7280',
            isim_efekt: uye.isim ? uye.isim_efekt : 'duz',
          };
          const avatarKullanici = {
            ...uye,
            isim: gosterilecekIsim,
            profil_foto: uye.isim ? uye.profil_foto : null,
            isim_renk: isimStili.isim_renk,
            isim_efekt: isimStili.isim_efekt,
          };

          return (
            <Link
              key={uye.id}
              to={`/profil/${uye.id}`}
              className="card p-5 block transition hover:border-[#10B981]/50 hover:bg-white/[0.05]"
            >
              <div className="flex items-center gap-4">
                <Avatar kullanici={avatarKullanici} size={44} className="shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-0.5">
                    <div>
                      <StyledName kullanici={isimStili} className="font-medium" />
                      <span
                        className="ml-2 badge text-xs"
                        style={{ backgroundColor: (uye.rol_renk || '#185FA5') + '20', color: uye.rol_renk || '#185FA5' }}
                      >
                        {uye.rol_isim}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-sm text-gray-500">{uye.tamamlanan_konu}/{uye.toplam_konu}</span>
                      {uye.ortak_toplam > 0 && (
                        <span className="text-xs text-gray-500" title="Ortak eğitim">
                          · ortak {uye.ortak_tamamlanan}/{uye.ortak_toplam}
                        </span>
                      )}
                      <span className="text-sm font-bold" style={{ color: uye.rol_renk || '#185FA5' }}>
                        %{uye.yuzde}
                      </span>
                    </div>
                  </div>
                  <div className="h-2 bg-white/10 rounded-full overflow-hidden mt-2">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${uye.yuzde}%`, backgroundColor: uye.rol_renk || '#185FA5' }}
                    />
                  </div>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
