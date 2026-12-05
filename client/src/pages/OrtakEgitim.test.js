import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

jest.mock('../api/client', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
}));
jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: { error: jest.fn(), success: jest.fn() },
}));

import api from '../api/client';
import OrtakEgitim from './OrtakEgitim';

function veriOlustur() {
  return {
    baslik: 'Ortak Eğitim',
    aciklama: 'Tüm ekip üyeleri için ortak konular',
    toplam: 1,
    tamamlanan: 0,
    yuzde: 0,
    konular: [
      {
        id: 'ok1',
        baslik: 'Elektronik Harp Temelleri',
        sure: '1-2 gün',
        aciklama: 'EW temel kavramları.',
        durum: 'bekliyor',
        kaynaklar: [
          { baslik: 'Giriş kaynağı', url: 'https://a.test', tur: 'makale', seviye: 'baslangic' },
          { baslik: 'İleri kaynak', url: 'https://b.test', tur: 'kitap', seviye: 'ileri' },
        ],
      },
    ],
  };
}

beforeEach(() => {
  localStorage.clear();
  api.get.mockResolvedValue({ data: veriOlustur() });
  api.post.mockResolvedValue({ data: { mesaj: 'ok' } });
});

test('konu başlığı ve kaynak sayısı rozetini gösterir', async () => {
  render(<OrtakEgitim />);
  expect(await screen.findByText('Elektronik Harp Temelleri')).toBeInTheDocument();
  expect(screen.getByText('2 kaynak')).toBeInTheDocument();
});

test('konu açılınca seviye filtre çiplerini ve incelendi sayacını gösterir', async () => {
  render(<OrtakEgitim />);
  await userEvent.click(await screen.findByText('Elektronik Harp Temelleri'));

  expect(screen.getByText('0/2 incelendi')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Başlangıç (1)' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'İleri (1)' })).toBeInTheDocument();
  expect(screen.getByText('Giriş kaynağı')).toBeInTheDocument();
  expect(screen.getByText('İleri kaynak')).toBeInTheDocument();
});

test('seviye filtresi yalnızca seçilen seviyeyi gösterir', async () => {
  render(<OrtakEgitim />);
  await userEvent.click(await screen.findByText('Elektronik Harp Temelleri'));

  await userEvent.click(screen.getByRole('button', { name: 'İleri (1)' }));
  expect(screen.getByText('İleri kaynak')).toBeInTheDocument();
  expect(screen.queryByText('Giriş kaynağı')).not.toBeInTheDocument();
});

test('kaynak incelendi işaretlenince sayaç artar ve localStorage yazılır', async () => {
  render(<OrtakEgitim />);
  await userEvent.click(await screen.findByText('Elektronik Harp Temelleri'));

  const isaretle = screen.getAllByTitle('İncelendi olarak işaretle');
  await userEvent.click(isaretle[0]);

  expect(screen.getByText('1/2 incelendi')).toBeInTheDocument();
  const kayit = JSON.parse(localStorage.getItem('ortak_kaynak_okundu'));
  expect(Object.keys(kayit)).toHaveLength(1);
});

test('tüm kaynaklar incelenince tamamlama önerisi çıkar', async () => {
  render(<OrtakEgitim />);
  await userEvent.click(await screen.findByText('Elektronik Harp Temelleri'));

  expect(screen.queryByText(/Tüm kaynakları incelediniz/)).not.toBeInTheDocument();

  await userEvent.click(screen.getAllByTitle('İncelendi olarak işaretle')[0]);
  await userEvent.click(screen.getAllByTitle('İncelendi olarak işaretle')[0]);

  expect(screen.getByText('2/2 incelendi')).toBeInTheDocument();
  expect(screen.getByText(/Tüm kaynakları incelediniz/)).toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'Tamamla' }));
  expect(api.post).toHaveBeenCalledWith('/ortak-egitim/konu/ok1/tamamla', { tamamlandi: true });
});
