<p align="center">
  <img src="docs/gorseller/via-devir.svg" alt="ED Sistem, Via'ya devredildi" width="720">
</p>

# ED Sistem — devredildi

Bu sistem Elektronik Harp yarışması sürecinde ekibimizin ortak çalışma
merkeziydi. Görevini tamamladı.

Yerini yeni nesil sistem **Via** aldı.

Via özel bir projedir. Erişim için repo sahibiyle iletişime geçin:
GitHub — tarikskilic

> Yeni bir yarışmaya hazırlanıyoruz. Bu sefer işin içinde silisyum var. 🔲

---

## ED Sistem neydi?

Teknik bir yarışma ekibinin üyelerini role göre yetiştirmek, işleri koordine
etmek ve ilerlemeyi görünür kılmak için yazılmış bir ekip yönetim platformu.

### Özellikler

- **Rol bazlı eğitim yol haritası:** SDR/RF, Embedded/HW, AI/UI/Backend
  rollerine göre fazlara bölünmüş müfredat; konu bazında ilerleme takibi
- **Ortak eğitim ve ekip ilerlemesi:** Herkesin ortak konuları, ekip geneli
  tamamlanma panosu
- **Görevler:** Son tarihli, çoklu kişiye atanabilen görevler ve yorumlar
- **Gruplar:** Alt ekipler, grup lideri paneli, grup içi görev ve duyuru
- **Yardım talepleri:** Takılan üye talep açar, başka bir üye üstlenir
- **Pano:** Renkli notlar, emoji tepkileri, sabitleme, okunma takibi
- **Kaynaklar:** Link ve dosya paylaşımı (imzalı, süreli bağlantılarla korunan)
- **Duyurular ve bildirimler:** Genel ve grup bazlı duyurular, kişisel bildirimler
- **Forum arşivi:** Yarışma e-posta grubunun aranabilir arşivi
- **Profil:** Avatar, isim efektleri, rozetler, aktivite akışı
- **Başvuru akışı:** Giriş yapmadan başvuru, admin onayı
- **Admin paneli:** Üye, rol, grup, başvuru yönetimi ve sistem durumu

### Teknik yapı

| Katman | Teknoloji |
|--------|-----------|
| Arayüz | React, React Router, Tailwind CSS (PWA) |
| Sunucu | Node.js, Express 5 |
| Veritabanı | SQLite (better-sqlite3) |
| Kimlik doğrulama | JWT + bcrypt |
| Test | node:test (134 test), Playwright (E2E) |

### Kurulum

```bash
cd server && npm install && cp .env.example .env   # JWT_SECRET ve SEED_ADMIN_PASSWORD doldurulmalı
npm run dev                                        # http://localhost:5000
cd ../client && npm install && npm start           # http://localhost:3000
```
