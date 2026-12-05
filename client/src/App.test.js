import { render, screen } from '@testing-library/react';
import KorunanRota from './components/KorunanRota';

jest.mock('./context/AuthContext', () => ({
  useAuth: () => ({
    kullanici: { id: 1, admin: false, ilk_giris: false },
    yukleniyor: false,
  }),
}));

jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  Navigate: ({ to }) => <div data-testid="navigate">{to}</div>,
  useLocation: () => ({ pathname: '/panel' }),
}));

test('korunan rota yuklenince children render eder', () => {
  render(
    <KorunanRota>
      <div>Panel icerigi</div>
    </KorunanRota>
  );
  expect(screen.getByText('Panel icerigi')).toBeInTheDocument();
});
