import axios from 'axios';

const api = axios.create({
  baseURL: process.env.REACT_APP_API_URL || '/api',
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  const aktifSistem = localStorage.getItem('aktif_sistem') || 'teknofest';
  config.headers['X-Aktif-Sistem'] = aktifSistem;
  return config;
});

api.interceptors.response.use(
  (res) => {
    const body = res.data;
    if (body && typeof body === 'object' && body.success === true && Object.prototype.hasOwnProperty.call(body, 'data')) {
      res.data = body.data;
    }
    return res;
  },
  (err) => {
    const body = err.response?.data;
    if (body && typeof body === 'object' && body.success === false) {
      if (!body.hata && body.error?.message) {
        err.response.data = { ...body, hata: body.error.message };
      }
    }
    if (err.response?.status === 401) {
      const istekUrl = err.config?.url || '';
      const girisIstegi = istekUrl.includes('/auth/giris');
      if (!girisIstegi) {
        localStorage.removeItem('token');
        window.location.href = '/login';
      }
    }
    return Promise.reject(err);
  }
);

export default api;
