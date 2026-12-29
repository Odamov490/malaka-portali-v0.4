# Malaka tekshiruvi portali

MT provayderi uchun veb-portal: ariza, namuna, natija, ISO 13528:2022 bo‘yicha baholash va hisobot. Node.js 22.13 yoki yangiroq kerak, boshqa kutubxona o‘rnatilmaydi.

## Papkalar

| Papka | Ichida |
|---|---|
| `frontend` | Brauzerda ochiladigan qism: sahifalar, ko‘rinish, grafiklar |
| `backend` | Server, ma’lumotlar bazasi, ruxsatlar, ISO 13528 hisoblari, testlar |
| `deploy` | Serverda ishga tushirish, tunnelga ulash, yangilash va tiklash buyruqlari |
| `demo` | Serversiz ko‘rsatiladigan namuna |

Ikkalasi birga ishlaydi: `backend/server.js` frontend fayllarini o‘zi beradi va hisob formulalarini (`backend/core`) brauzerga ham uzatadi. Shuning uchun `frontend` papkasini yolg‘iz joylashtirib bo‘lmaydi.

## Ishga tushirish

Buyruqlar `backend` papkasi ichida beriladi.

| Maqsad | Buyruq |
|---|---|
| Namuna ma’lumotlar bilan ko‘rish | `node server.js --demo` |
| Haqiqiy ish, bo‘sh baza | `node server.js` |
| Testlar | `node --test` |
| Zaxira nusxa | `node backup.js` |

Portal http://127.0.0.1:8080 da ochiladi. Haqiqiy ishga birinchi tushirishda administrator emaili va vaqtinchalik paroli konsolda **bir marta** chiqadi. Namuna rejimida barcha hisoblar paroli `namuna-2026`: `koordinator@`, `texnik@`, `sifat@`, `direktor@`, `lab3@namuna.uz`. Namuna rejimini internetga ochmang.

Sozlamalar: `PORT`, `HOST`, `DB_FILE`, `ADMIN_EMAIL`, `COOKIE_SECURE=1` (HTTPS ortida albatta), `TRUST_PROXY=1` (faqat o‘z proksingiz ortida).

## Serverga qo‘yish

Portal Docker Compose loyihasi sifatida ishlaydi va internetga Cloudflare Tunnel orqali chiqadi. Server portni tashqariga ochmaydi.

| Ish | Buyruq (repozitoriy ildizidan) |
|---|---|
| Ishga tushirish va avtomatik yangilanishni yoqish | `bash portal/deploy/ornat.sh siz@misol.uz` |
| Tunnelga qo‘shish | `bash portal/deploy/tunnel.sh ppk.misol.uz` |
| Gitdan yangilash (cron har 2 daqiqada chaqiradi) | `bash portal/deploy/yangila.sh` |
| Zaxira nusxalar ro‘yxati, tiklash | `bash portal/deploy/tiklash.sh [nusxa nomi]` |
| Jurnal | `cd portal && docker compose logs --tail 50 portal` |

Sozlamalar `portal/.env` faylida (`ADMIN_EMAIL`, `PORTAL_PORT`), u gitga tushmaydi. Baza va zaxira nusxalar `malaka-portali_data` va `malaka-portali_backups` Docker disklarida turadi. Kod yangilanishi ularga tegmaydi. **`docker compose down -v` bermang**, u bazani ham, nusxalarni ham o‘chiradi.

## Tailwind

Yangi ko‘rinishlar Tailwind klasslari bilan yozilishi mumkin (`tw:` bilan boshlanadi). Tayyor fayl `frontend/tailwind.css` gitda turadi, shuning uchun serverga hech narsa o‘rnatilmaydi. Klass qo‘shsangiz, uni qayta yig‘ing: `cd tailwind && npm install && npm run build`.

## Rollar

| Rol | Vazifasi |
|---|---|
| Laboratoriya | Ariza, namunani qabul qilish, natija, hisobot, natijalar tarixi, shikoyat |
| Mehmon (kirmagan) | Yangiliklar, raundlar jadvali, dasturlar, qo‘llanma, kalkulyator, savol yuborish |
| Koordinator / statistik | Dastur, raund, arizalar, namunalar, hisoblash, yangiliklar, saytdan kelgan savollar |
| Texnik rahbar | Hisobni tekshirib, hisobotni tasdiqlaydi. Laboratoriya nomlarini ko‘rmaydi |
| Sifat menejeri | Shikoyatlar va amallar jurnali |
| Direktor / administrator | Foydalanuvchilar, provayder ma’lumotlari, raundni bekor qilish |
| Super administrator | Direktorning hamma vazifasi, “Kim sifatida ko‘rasiz” va namuna yuklash. Bitta bo‘ladi: `ADMIN_EMAIL` egasi, topilmasa birinchi direktor. Uning parolini va hisobini boshqa administrator o‘zgartira olmaydi |

Super administrator sahifa tepasidagi “Kim sifatida ko‘rasiz” ro‘yxatidan mehmon, xodim roli yoki aniq laboratoriyani tanlab, portalni uning ko‘zi bilan ko‘radi. Bu rejim faqat o‘qish uchun: server har qanday o‘zgartirishni rad etadi. Laboratoriyaning qoralamasi va baholash bosqichigacha topshirgan natijasi yashirin qoladi.

## Taqdimot uchun namuna

Super administrator “Provayder” sahifasining pastida namuna ma’lumotlarni yuklaydi va olib tashlaydi. Olib tashlashda faqat namuna va unga ulangan yozuvlar o‘chadi. Namuna hisoblariga tayyor parol berilmaydi: kerak bo‘lsa, “Foydalanuvchilar” sahifasida “Parolni tiklash” orqali vaqtinchalik parol oling.

## Standart bandlari

| Talab | Portalda |
|---|---|
| 4.2.5 kod egasi sir | Nomni faqat koordinator va direktor ko‘radi, hisobotda faqat kod |
| 7.1.2 dastur haqida ma’lumot | Ochiq dastur sahifasi |
| 7.2.1.3 reja, a–u | Dastur ichida 21 band, to‘ldirilmagani ogohlantiradi |
| 7.3.2 birjinslilik, barqarorlik | Har ko‘rsatkich uchun hisob |
| 7.3.5 yo‘riqnoma | Usiz natija qabul qilish ochilmaydi |
| 7.4.1 chetlashgan natijalar | Robast usul, chiqarish faqat sababi bilan |
| 7.4.3 hisobot | Raqamlangan versiya, almashtirilgan hisobot va sabab |
| 7.5.1.3 o‘zgarishlar izi | Natija versiyalari va amallar jurnali |
| 7.6, 7.7 shikoyat, apellyatsiya | 3 va 15 ish kuni, qarorni ishda qatnashmagan shaxs chiqaradi |

## Ochiq sahifalar

Yangiliklar “Yangiliklar”, tashkilot matni “Provayder” bo‘limida tahrirlanadi. Savol-javob va qo‘llanma matni `frontend/public.js` da. Saytda yakunlangan raund bo‘yicha faqat laboratoriyalar soni va qoniqarli natijalar foizi chiqadi, 5 tadan kam ishtirokchili raundda foiz ko‘rsatilmaydi.

## Hisoblar tekshiruvi (SMK-F-14V uchun asos)

`test/stats.test.js` da birjinslilik hisobi `ISO 13528_2022_B.2B.3_homogeneity` fayli qiymatlari bilan, A algoritmi `AlgA_demo_1.1` bilan solishtiriladi. Tasdiqlashdan oldin o‘zingiz ham mustaqil misolda tekshirib, SMK-F-14V ni to‘ldiring.

Qn haqida: `C.5.2_QN_1.1.xlsm` da h = [p/2], portalda h = [p/2] + 1 (Croux va Rousseeuw ta’rifi, faylning o‘z tuzatish koeffitsiyentlari ham shunga mos). Simulyatsiyada Excel varianti haqiqiy standart og‘ishni p = 10 da taxminan 34 %, p = 16 da 23 % kam ko‘rsatdi. ISO 13528:2022 matnining C.5.2 bandi bilan solishtiring.

## Hali yo‘q

Email yoki SMS xabarnoma (xabarlar portal ichida), E-IMZO, onlayn to‘lov, sifat va tartib shkalali natijalar, rus tili, SMK ning qolgan jurnallari (audit, xavf, kadrlar). Bayram kunlari ish kuni hisobida ajratilmaydi.
