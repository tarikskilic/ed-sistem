import { Fragment, useMemo } from 'react';

function satirIcFormat(metin, keyPrefix = 'i') {
  const parcalar = [];
  const re = /(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\)|https?:\/\/[^\s)]+)/g;
  let son = 0;
  let m;
  let idx = 0;
  const kaynak = String(metin);
  // eslint-disable-next-line no-cond-assign
  while ((m = re.exec(kaynak)) !== null) {
    if (m.index > son) {
      parcalar.push(<Fragment key={`${keyPrefix}-t-${idx++}`}>{kaynak.slice(son, m.index)}</Fragment>);
    }
    const parca = m[0];
    if (parca.startsWith('**')) {
      parcalar.push(
        <strong key={`${keyPrefix}-b-${idx++}`} className="font-semibold text-gray-100">
          {parca.slice(2, -2)}
        </strong>,
      );
    } else if (parca.startsWith('[')) {
      const link = parca.match(/\[([^\]]+)\]\(([^)]+)\)/);
      if (link) {
        parcalar.push(
          <a
            key={`${keyPrefix}-a-${idx++}`}
            href={link[2]}
            target="_blank"
            rel="noreferrer"
            className="text-[#8EF0C7] hover:underline"
          >
            {link[1]}
          </a>,
        );
      }
    } else {
      parcalar.push(
        <a
          key={`${keyPrefix}-u-${idx++}`}
          href={parca}
          target="_blank"
          rel="noreferrer"
          className="text-[#8EF0C7] hover:underline break-all"
        >
          {parca}
        </a>,
      );
    }
    son = m.index + parca.length;
  }
  if (son < kaynak.length) {
    parcalar.push(<Fragment key={`${keyPrefix}-t-${idx}`}>{kaynak.slice(son)}</Fragment>);
  }
  return parcalar.length ? parcalar : kaynak;
}

function tabloSatir(satir) {
  return satir
    .split('|')
    .map((h) => h.trim())
    .filter((_, i, arr) => !(i === 0 && arr[0] === '') && !(i === arr.length - 1 && arr[arr.length - 1] === ''));
}

function bloklariUret(kaynak) {
  const satirlar = String(kaynak || '').split('\n');
  const bloklar = [];
  let i = 0;

  while (i < satirlar.length) {
    const satir = satirlar[i];
    const trim = satir.trim();

    if (!trim) {
      i += 1;
      continue;
    }

    if (/^---+$/.test(trim)) {
      bloklar.push({ tur: 'hr', key: i });
      i += 1;
      continue;
    }

    if (trim.startsWith('### ')) {
      bloklar.push({ tur: 'h3', key: i, metin: trim.slice(4) });
      i += 1;
      continue;
    }
    if (trim.startsWith('## ')) {
      bloklar.push({ tur: 'h2', key: i, metin: trim.slice(3) });
      i += 1;
      continue;
    }
    if (trim.startsWith('# ')) {
      bloklar.push({ tur: 'h1', key: i, metin: trim.slice(2) });
      i += 1;
      continue;
    }

    if (trim.startsWith('|') && trim.endsWith('|')) {
      const satirlarTablo = [];
      while (i < satirlar.length && satirlar[i].trim().startsWith('|')) {
        satirlarTablo.push(satirlar[i]);
        i += 1;
      }
      const hucreler = satirlarTablo
        .filter((s) => !/^\|[\s\-:|]+\|$/.test(s.trim()))
        .map(tabloSatir);
      if (hucreler.length) bloklar.push({ tur: 'table', key: i, hucreler });
      continue;
    }

    if (/^[-*]\s+/.test(trim)) {
      const maddeler = [];
      while (i < satirlar.length && /^[-*]\s+/.test(satirlar[i].trim())) {
        maddeler.push(satirlar[i].trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      bloklar.push({ tur: 'ul', key: i, maddeler });
      continue;
    }

    if (/^\d+\.\s+/.test(trim)) {
      const maddeler = [];
      while (i < satirlar.length && /^\d+\.\s+/.test(satirlar[i].trim())) {
        maddeler.push(satirlar[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      bloklar.push({ tur: 'ol', key: i, maddeler });
      continue;
    }

    const paragraf = [];
    while (i < satirlar.length && satirlar[i].trim() && !satirlar[i].trim().startsWith('|')) {
      const t = satirlar[i].trim();
      if (/^#{1,3}\s/.test(t) || /^---+$/.test(t) || /^[-*]\s+/.test(t) || /^\d+\.\s+/.test(t)) break;
      paragraf.push(satirlar[i]);
      i += 1;
    }
    if (paragraf.length) bloklar.push({ tur: 'p', key: i, satirlar: paragraf });
  }

  return bloklar;
}

export default function ForumMarkdown({ source, className = '' }) {
  const bloklar = useMemo(() => bloklariUret(source), [source]);

  return (
    <div className={`forum-markdown space-y-4 text-sm text-gray-300 ${className}`.trim()}>
      {bloklar.map((b) => {
        if (b.tur === 'hr') return <hr key={b.key} className="border-white/10" />;
        if (b.tur === 'h1') {
          return (
            <h1 key={b.key} className="text-xl font-bold text-gray-100">
              {satirIcFormat(b.metin, `h1-${b.key}`)}
            </h1>
          );
        }
        if (b.tur === 'h2') {
          return (
            <h2 key={b.key} className="text-lg font-semibold text-[#8EF0C7]">
              {satirIcFormat(b.metin, `h2-${b.key}`)}
            </h2>
          );
        }
        if (b.tur === 'h3') {
          return (
            <h3 key={b.key} className="text-base font-semibold text-gray-100">
              {satirIcFormat(b.metin, `h3-${b.key}`)}
            </h3>
          );
        }
        if (b.tur === 'ul') {
          return (
            <ul key={b.key} className="list-disc space-y-1 pl-5">
              {b.maddeler.map((m, j) => (
                <li key={j}>{satirIcFormat(m, `ul-${b.key}-${j}`)}</li>
              ))}
            </ul>
          );
        }
        if (b.tur === 'ol') {
          return (
            <ol key={b.key} className="list-decimal space-y-1 pl-5">
              {b.maddeler.map((m, j) => (
                <li key={j}>{satirIcFormat(m, `ol-${b.key}-${j}`)}</li>
              ))}
            </ol>
          );
        }
        if (b.tur === 'table') {
          const [baslik, ...govde] = b.hucreler;
          return (
            <div key={b.key} className="overflow-x-auto rounded-lg border border-white/10">
              <table className="min-w-full text-left text-xs">
                {baslik && (
                  <thead className="bg-white/[0.06] text-gray-200">
                    <tr>
                      {baslik.map((h, j) => (
                        <th key={j} className="px-3 py-2 font-medium">{satirIcFormat(h, `th-${b.key}-${j}`)}</th>
                      ))}
                    </tr>
                  </thead>
                )}
                <tbody className="divide-y divide-white/10">
                  {govde.map((satir, ri) => (
                    <tr key={ri} className="hover:bg-white/[0.03]">
                      {satir.map((hucre, ci) => (
                        <td key={ci} className="px-3 py-2 text-gray-400">{satirIcFormat(hucre, `td-${b.key}-${ri}-${ci}`)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        return (
          <p key={b.key} className="leading-relaxed">
            {b.satirlar.map((s, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                {satirIcFormat(s, `p-${b.key}-${j}`)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
