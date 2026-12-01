// Türkçe / Rusça metinler. Veritabanında kategori, önem ve durum Türkçe anahtarlarla saklanır; ekranda seçilen dile çevrilir.
export const KATEGORI = ["Betonarme / Beton", "Donatı", "Kalıp", "Duvar / Kladka", "İSG (iş güvenliği)", "Kalite / Tolerans", "Düzen / Temizlik", "Elektrik / Mekanik", "Cephe / İnce iş", "İzolasyon", "Proje uyumsuzluğu", "Diğer"];
export const KAT_RU = { "Betonarme / Beton": "Бетонные работы", "Donatı": "Армирование", "Kalıp": "Опалубка", "Duvar / Kladka": "Кладка", "İSG (iş güvenliği)": "Охрана труда и ТБ", "Kalite / Tolerans": "Качество / допуски", "Düzen / Temizlik": "Порядок и чистота на площадке", "Elektrik / Mekanik": "Электрика / инженерные системы", "Cephe / İnce iş": "Фасад / отделка", "İzolasyon": "Изоляция / гидроизоляция", "Proje uyumsuzluğu": "Несоответствие проекту", "Diğer": "Прочее" };
export const ONEM = ["Düşük", "Orta", "Yüksek", "Kritik"];
export const SEV_RU = { "Düşük": "Низкая", "Orta": "Средняя", "Yüksek": "Высокая", "Kritik": "Критическая" };
export const DURUMLAR = ["acik", "kontrol", "kapali"];
export const DUR = {
  tr: { acik: "Açık", kontrol: "Kontrol bekliyor", kapali: "Kapatıldı" },
  ru: { acik: "Открыто", kontrol: "На проверке", kapali: "Устранено" },
};
const ROL = { tr: { admin: "Admin", sef: "Şef / mühendis", taseron: "Taşeron" }, ru: { admin: "Администратор", sef: "Начальник / инженер", taseron: "Подрядчик" } };

const I = {
  tr: {
    appName: "Saha Uygunsuzluk", norm: "İhlal edilen normatif belge, madde", phNorm: "Listeden belge seç, sonra madde no ve konusunu yaz: п. 98 (ограждение на высоте)", normPick: "+ Belge ekle (madde no’yu sonra yaz)", onlem: "Yapılması gerekenler", phOnlem: "Örn. İskeleye korkuluk takılsın, çalışanlara emniyet kemeri verilsin", pushAsk: "Yeni uygunsuzluk ve onay bildirimleri telefonuna gelsin mi?", pushOnBtn: "Bildirimleri aç", later: "Sonra", pushTitle: "Bildirimler", pushOn: "Bildirimler açıldı", pushDenied: "Bildirim izni verilmedi. Telefon ayarlarından açabilirsin.", push_granted: "Açık. Yeni kayıt, kontrol, kapanış ve onay bildirimleri gelir (birkaç dakika gecikmeli).", push_prompt: "Kapalı. Açmak için aşağıdaki düğmeye bas.", push_denied: "İzin verilmemiş. Telefonun Ayarlar → Bildirimler bölümünden bu uygulamaya izin ver.", push_unsupported: "Bu cihazda desteklenmiyor. iPhone'da önce Safari → Paylaş → Ana Ekrana Ekle, sonra uygulamayı ana ekrandan aç (iOS 16.4 ve sonrası).", regTitle: "Kayıt ol", regText: "Görev türünü seç. Taşeron çalışanıysan firmanı da seç; onaydan sonra sadece kendi firmana açılan kayıtları görürsün.", regNoFirms: "Listede firma yok; admin henüz firma eklememiş.", regSend: "Başvuruyu gönder", regRole: "Görev türü", regRoleTas: "Taşeron firma çalışanı", regRoleSef: "Mühendis / şef (uygunsuzluk açar)", regRoleNote: "Başvurun admin onayından sonra açılır.", regSent: "Başvurun gönderildi", needName: "Ad soyad yaz", pendTitle: "Onay bekleniyor", pendText: "Başvurun admine iletildi. Onaylandığında bu ekran kendiliğinden açılır.", waitApprove: "onay bekliyor", approveNote: "Bu kişi kendisi kayıt oldu ve aşağıdaki firmayı seçti. Firmayı ve rolü kontrol et, doğruysa onayla.", approve2: "Onayla ve hesabı aç", approved: "Onaylandı", pdfTitleTas: "Tutanak (PDF)", pdfNoteTas: "Kaydın tutanağını al. Kapatılmışsa kapanış tarihi, notu ve düzeltme fotoğrafları da içinde olur.", iosHint: "iPhone'da uygulama gibi kullanmak için: alttaki Paylaş düğmesi (kare ve yukarı ok) → \"Ana Ekrana Ekle\".", autoTr: "Otomatik çeviri", origShown: "Orijinal metin", showOrig: "Orijinalini göster", showTr: "Çeviriyi göster", autoTrSetting: "Başlık ve açıklamaları seçili dile otomatik çevir (internet gerekir)", del2: "Sil", ownFirm: "Bizim firma?", ownFirmOn: "✓ Bizim firma", sureShort: "Emin misin? Tekrar bas", firmInUse: (o = {}) => `Bu firmaya bağlı ${o?.r ?? 0} kayıt ve ${o?.u ?? 0} kullanıcı var. Kayıtlarda firma adı kalır, ama bu firmanın taşeron kullanıcıları kayıtları göremez.`, signTitle: "Tutanak imzaları", signHint: "Parmağınla kutulara imza at. İmzalar PDF'teki imza satırlarına basılır; istersen imzasız da oluşturabilirsin.", signIss: "Düzenleyen", signRec: "Tebliğ alan (taşeron temsilcisi)", signRecShort: "Tebliğ alan", recName: "Ad soyad, görev", phRecName: "Örn. Петров И.И., прораб", clear: "Temizle", rememberSig: "İmzamı bu telefonda hatırla", pdfNoSign: "İmzasız PDF", pdfSign: "İmzala ve PDF oluştur", needSign: "En az bir imza at ya da imzasız PDF seç", signedAt: "İmzalandı:", hSign: "Tutanak imzalatıldı", tagline: "Şantiye kalite kontrolü", pdfNote: "Kaydı imzalı tutanak olarak taşerona vermek için: PDF'i oluştur, yazdır ya da WhatsApp/Telegram'dan gönder.", loading: "Yükleniyor…", offline: "İnternet yok — kayıtlar telefonda tutuluyor, bağlantı gelince gönderilecek.",
    cfgTitle: "Firebase ayarı eksik", cfgText: "src/firebase-config.js dosyasına Firebase bilgileri girilmemiş. Kurulum rehberindeki 2. adıma bak.",
    login: "Giriş", email: "E-posta", password: "Şifre", forgot: "Şifremi unuttum", firstSetup: "Kayıt ol (yeni hesap)",
    firstSetupNote: "Hesabını oluştur; sonraki adımda bağlı olduğun firmayı seçeceksin. Admin onaylayınca giriş yapabilirsin.",
    adSoyad: "Ad soyad", createAcc: "Hesap oluştur", haveAcc: "Hesabım var, giriş yap",
    setupTitle: "İlk kurulum", setupText: "Henüz admin yok. Bu hesap uygulamanın admini olacak.", setupBtn: "Beni admin yap", setupDone: "Admin hesabı hazır",
    gorev: "Görevi", phGorev: "Örn. Начальник участка",
    noAccessTitle: "Erişim yok", noAccessText: "Bu hesap için yetki tanımlanmamış. Adminden seni eklemesini iste.", inactiveText: "Hesabın pasif yapılmış. Adminle görüş.",
    logout: "Çıkış yap", profile: "Profil", adminPanel: "Admin paneli", excel: "Excel",
    st_acik: "Açık", st_kontrol: "Kontrol bekliyor", st_gec: "Termini geçmiş", st_kapali: "Kapatıldı",
    search: "Ara: no, yer, firma, açıklama…", allCat: "Tüm kategoriler", allFirm: "Tüm firmalar", newBtn: "+ Yeni uygunsuzluk",
    noMatch: "Bu filtreye uyan kayıt yok.", emptyStaff: "İlk uygunsuzluğu aşağıdaki kırmızı düğmeyle aç.", emptyTas: "Firmanıza açılmış uygunsuzluk yok.",
    noPhotoShort: "Foto yok", terminShort: "Termin", gecikti: "gecikti", pending: "gönderilmedi", noPending: "UY-…",
    pendingLong: "Bu kayıt henüz sunucuya gönderilmedi; internet gelince otomatik gidecek.",
    back: "← Geri", save: "Kaydet", saving: "Kaydediliyor…", cancel: "Vazgeç", edit: "Düzenle",
    newTitle: "Yeni uygunsuzluk", editTitle: "Düzenle", photos: "Fotoğraflar", addPhoto: "+ Fotoğraf",
    photoHeader: "Fotoğraf", camera: "Kamerayla çek", gallery: "Galeriden seç",
    fBaslik: "Kısa başlık", phBaslik: "Örn. Kolon paspayı yetersiz", blok: "Blok / Bölüm", phBlok: "Örn. Korpus 1", kat: "Kat", phKat: "Örn. 14", aks: "Aks / Yer", phAks: "Örn. B-4 / merdiven",
    cat: "Kategori", sev: "Önem", desc: "Açıklama", phDesc: "Ne gördün, neden uygunsuz, ne yapılmalı?", resp: "Sorumlu firma", chooseFirm: "— Firma seç —", termin: "Termin",
    noFirmsNote: "Henüz firma eklenmemiş. Admin panelinde Firmalar sekmesinden ekle.",
    needTitle: "Kısa başlık yaz", created: "Kayıt açıldı", updated: "Güncellendi", savedOffline: "Telefona kaydedildi, internet gelince gönderilecek", syncErr: "Sunucu kaydı reddetti",
    noPhoto: "Fotoğraf eklenmemiş", durum: "Durum", yer: "Yer", acan: "Açan", terminGecti: "termin geçti",
    fixNote: "Düzeltme açıklaması", closeNote: "Kapanış notu", fixPhotos: "Taşeronun düzeltme fotoğrafları", closePhotos: "Kapanış fotoğrafları", closeAktOld: "Kapanış aktı (LSR'ye verilen)", oldAktPdf: "Kapanış aktını PDF indir",
    iFixed: "Düzelttim — kontrole gönder", sendFix: "Kontrole gönder", phFix: "Ne yapıldı?", needFixInfo: "Açıklama yaz ya da fotoğraf ekle",
    changeStatus: "Durumu değiştir", approve: "Onayla ve kapat", reject: "Reddet, tekrar aç", closeSave: "Kapat ve kaydet",
    statusNote: "Not (isteğe bağlı)", phStatusNote: "Örn. paspayı hâlâ yetersiz", statusUpd: "Durum güncellendi",
    hOpen: "Açıldı", hFix: "Taşeron düzeltti, kontrole gönderdi", hClose: "Kapatıldı", hStatus: "Durum",
    pdfTitle: "Taşerona tutanak (PDF)", pdfRu: "Rusça (Акт)", pdfTr: "Türkçe", prep: "Hazırlanıyor…", pdfErr: "PDF oluşturulamadı",
    del: "Kaydı sil", delSure: "Emin misin? Silmek için tekrar bas", deleted: "Silindi",
    maxPhotos: "Fotoğraf sınırına ulaşıldı", photoErr: "Fotoğraf eklenemedi",
    rol: "Rol", firm: "Firma", profileNote: "Adın ve görevin tutanaklarda \"Düzenleyen / Выдал\" alanına yazılır.", changePass: "Şifre değiştirme e-postası gönder",
    tab_users: "Kullanıcılar", tab_firms: "Firmalar", tab_settings: "Tutanak", addUser: "+ Kullanıcı ekle", editUser: "Kullanıcıyı düzenle", passive: "pasif",
    tempPass: "Geçici şifre", tempPassNote: "Bu şifreyi kullanıcıya ilet. Kullanıcı girdikten sonra Profil'den şifresini değiştirebilir.",
    rolesNote: "Admin: her şey. Şef: kayıt açar, düzenler, kapatır, PDF alır. Taşeron: sadece kendi firmasına açılan kayıtları görür, düzeltme fotoğrafı gönderir.",
    activeUser: "Hesap aktif", sendReset: "Şifre sıfırlama e-postası gönder", resetSent: "Şifre sıfırlama e-postası gönderildi",
    needFirm: "Taşeron için firma seç", needOnline: "Bu işlem için internet gerekli", selfAdmin: "Kendi admin yetkini kaldıramazsın", userCreated: "Kullanıcı oluşturuldu",
    firmsNote: "Taşeron firmalar ve kendi firman. Kendi firmanı \"Bizim firma\" olarak işaretle: mühendisler kaydolurken otomatik ona bağlanır, taşeronların listesinde görünmez.",
    phFirm: "Örn. ООО «СтройМонолит»", add: "Ekle", activate: "Aktif et", deactivate: "Pasif yap", noFirms: "Henüz firma yok",
    settingsNote: "Her tutanağın başlığına yazılır.", setFirma: "Genel yüklenici (Генподрядчик)", setProje: "Obje (Объект)", setIsveren: "İşveren (Заказчик)", ayarEksik: "Tutanak başlığındaki obje / işveren / genel yüklenici boş. Admin paneli → Tutanak sekmesinden doldur.", saved: "Kaydedildi",
    lsrAktT: "ЛСР'ye устранение aktı", lsrAktBtn: "Акт об устранении (PDF) hazırla", lsrAktNote: "Taşeron düzeltip sen kapattığında LSR formatında akt hazırlanır. İstersen şimdi de hazırlayabilirsin.", lsrAktReady: "Kapatıldı. LSR'ye gönderilecek aktı hazırla.", lsrAktDone: (d) => `Akt hazırlandı: ${d}. Tekrar hazırlayabilirsin.`,
    lsrAktHint: ([n, d]) => `Предписание № ${n} от ${d}. Her madde için устранение tarihini ve gerekirse notu (ör. "Генподрядчик не согласен…") yaz. Akt Rusça, LSR'nin formatında çıkar.`,
    lsrAktDate: "Akt tarihi", lsrFixDate: "Устранено (tarih)", lsrNot: "Примечание", lsrNotPh: "boş bırakılabilir", lsrPhotos: (n) => `Akta eklenecek düzeltme/kapanış fotoğrafı: ${n}`, lsrBefore: "Fotoğraflarda önce / sonra: предписаниеdeki uygunsuzluk sayfaları solda, düzeltilmiş hâli sağda",
    lsrSigner: "Генподрядчик adına imzalayan", lsrBeforePick: "Solda (önce) basılacak uygunsuzluk fotoğraflarını işaretle; sırayla sağdaki düzeltme fotoğraflarıyla eşleşir:", lsrMer: "Мероприятие по устранению (предписаниеdeki)", lsrMerPh: "Предписаниеdeki мероприятие; aktta tabloya yazılır", lsrAddPh: "Düzeltme fotoğrafı ekle (akta ve kayda eklenir)", lsrWillClose: "Kayıt kapanmaz: akt oluşturulur ve kayıt \"Kontrol bekliyor\"a geçer. ЛСР kabul edince \"ЛСР kabul etti, kapat\" ile kapatırsın.", lsrCloseMake: "Akt oluştur, kontrole gönder", lsrDirect: "Düzeltildi: ЛСР aktı hazırla", lsrDirectNote: "Fotoğraf ekle, aktı oluştur; kayıt ЛСР kontrolüne geçer.", lsrWait: (d) => `ЛСР'ye akt verildi (${d}). ЛСР kabul edince kapat.`, lsrAccepted: "ЛСР kabul etti, kapat", lsrNoPhoto: "Düzeltme fotoğrafı yok. Yine de kapatıp akt oluşturulsun mu?", lsrSignPut: "İmzamı akta koy", lsrMake: "PDF oluştur",
    lsrSetT: "ЛСР aktı bilgileri", lsrSetNote: "Устранение aktının başlığında ve imza bölümünde kullanılır.", ls_lsrObj: "Объект", ls_lsrZak: "Заказчик", ls_lsrSk: "Строительный контроль", ls_lsrGp: "Генеральный подрядчик", ls_lsrSkFio: "СК mühendisi (ФИО)", ls_lsrSkGorev: "СК mühendisi görevi",
    closeDirect: "Taşeronu beklemeden kapat", closeDirectNote: "Düzeltmeyi kendi ekibin yaptıysa: fotoğraf ekle, not yaz, kapat.",
    delPhoto: "Fotoğrafı sil", aktList: "Hazırlanmış aktlar", aktMade: "hazırlandı:", aktOpen: "Aç / indir", aktSaveErr: "Akt PDF olarak indi ama kayda saklanamadı", aktLoadErr: "Akt açılamadı (internet?)", bina: "Bina", binaAll: "Tüm binalar", binaNone: "Bina belirsiz", ozetT: "Özet: taşeronlar ve bölgeler", ozOpen: "Açık", ozClosed: "Kapalı", ozZone: "Bölge / sorumlu", ozTasClosed: "Taşerona kapattırılan", ozNote: "Satıra dokununca liste o firmaya / bölgeye göre süzülür; tekrar dokununca kalkar. Açık = açık + kontrol bekleyen.", zoneNone: "Bölgesi belirsiz", zoneAuto: "Otomatik (blok / açıklamadan)", noFirm: "Firma yok", srcAll: "Tüm kaynaklar", srcLsr: "ЛСР предписания", srcIc: "Bizim açtıklarımız", kaynak: "Kaynak",
    lsrRef: ([n, d]) => `ЛСР предписание № ${n} · ${d}`,
    impTitle: "ЛСР предписания içe aktar", impNote: "Hazırlanan LSR_ice_aktar_*.json dosyalarını seç (hepsini birden seçebilirsin). Daha önce eklenenler atlanır; yarıda kalırsa tekrar seçmen yeterli. Bilgisayardan, internet varken yap.",
    impPick: "Dosyaları seç", impBad: "Bu dosya içe aktarma dosyası değil.", impFirmNew: (a) => `Yeni firma eklendi: ${a}`,
    impProg: ([a, s]) => `${a} kayıt eklendi${s ? `, ${s} zaten vardı` : ""}…`, impDone: ([a, s]) => `Bitti: ${a} kayıt eklendi${s ? `, ${s} zaten vardı` : ""}.`, impErr: "Hata, durdu. Dosyaları tekrar seçersen kaldığı yerden devam eder:",
    needEmail: "Önce e-postanı yaz", errLogin: "E-posta ya da şifre yanlış", errEmailUsed: "Bu e-posta zaten kayıtlı", errWeak: "Şifre en az 6 karakter olmalı",
    errEmail: "E-posta adresi geçersiz", errNet: "İnternet bağlantısı yok", errMany: "Çok fazla deneme, biraz bekle", errGeneric: "Bir hata oldu",
    readErr: "Kayıtlar okunamadı", katSuf: ". kat", yerYok: "Yer belirtilmedi",
    xl: ["No", "Başlık", "Blok", "Kat", "Aks", "Kategori", "Önem", "Durum", "Sorumlu firma", "Termin", "Açılış", "Açan", "Kapanış", "Açıklama", "Normatif belge, madde", "Yapılması gerekenler", "Düzeltme açıklaması", "Kapanış notu"],
  },
  ru: {
    appName: "Несоответствия", norm: "Нарушенный нормативный документ, пункт", phNorm: "Выберите документ из списка и допишите пункт и его суть: п. 98 (ограждение на высоте)", normPick: "+ Добавить документ (пункт допишите)", onlem: "Необходимые мероприятия", phOnlem: "Напр. установить ограждение лесов, выдать страховочные пояса", pushAsk: "Получать уведомления о новых несоответствиях и одобрениях?", pushOnBtn: "Включить уведомления", later: "Позже", pushTitle: "Уведомления", pushOn: "Уведомления включены", pushDenied: "Разрешение не дано. Его можно включить в настройках телефона.", push_granted: "Включены. Будут приходить уведомления о новых записях, проверке, закрытии и одобрении (с задержкой в несколько минут).", push_prompt: "Выключены. Нажмите кнопку ниже, чтобы включить.", push_denied: "Разрешение запрещено. Включите уведомления для приложения в Настройках телефона.", push_unsupported: "Не поддерживается на этом устройстве. На iPhone: Safari → Поделиться → На экран «Домой», затем откройте приложение с экрана (iOS 16.4+).", regTitle: "Регистрация", regText: "Выберите роль. Если вы сотрудник подрядчика — выберите и организацию; после одобрения вы увидите только её записи.", regNoFirms: "Список пуст: администратор ещё не добавил организации.", regSend: "Отправить заявку", regRole: "Роль", regRoleTas: "Сотрудник подрядчика", regRoleSef: "ИТР / инженер (открывает несоответствия)", regRoleNote: "Доступ откроется после одобрения администратором.", regSent: "Заявка отправлена", needName: "Введите ФИО", pendTitle: "Ожидает одобрения", pendText: "Заявка передана администратору. После одобрения этот экран откроется сам.", waitApprove: "ждёт одобрения", approveNote: "Пользователь зарегистрировался сам и выбрал организацию ниже. Проверьте организацию и роль и одобрите.", approve2: "Одобрить и открыть доступ", approved: "Одобрено", pdfTitleTas: "Акт (PDF)", pdfNoteTas: "Получите акт по записи. Если запись закрыта, в нём будут дата и примечание закрытия и фото устранения.", iosHint: "Чтобы пользоваться как приложением на iPhone: кнопка «Поделиться» внизу (квадрат со стрелкой) → «На экран «Домой»».", autoTr: "Автоперевод", origShown: "Оригинальный текст", showOrig: "Показать оригинал", showTr: "Показать перевод", autoTrSetting: "Автоматически переводить названия и описания на выбранный язык (нужен интернет)", del2: "Удалить", ownFirm: "Наша организация?", ownFirmOn: "✓ Наша организация", sureShort: "Точно? Нажмите ещё раз", firmInUse: (o = {}) => `К организации привязано записей: ${o?.r ?? 0}, пользователей: ${o?.u ?? 0}. В записях название сохранится, но её подрядчики перестанут видеть записи.`, signTitle: "Подписи в акте", signHint: "Распишитесь пальцем в полях. Подписи будут напечатаны в акте; можно сформировать акт и без подписей.", signIss: "Выдал", signRec: "Получил (представитель подрядчика)", signRecShort: "Получил", recName: "ФИО, должность", phRecName: "Напр. Петров И.И., прораб", clear: "Очистить", rememberSig: "Запомнить мою подпись на этом телефоне", pdfNoSign: "PDF без подписей", pdfSign: "Подписать и сформировать PDF", needSign: "Поставьте хотя бы одну подпись или выберите PDF без подписей", signedAt: "Подписано:", hSign: "Акт подписан подрядчиком", tagline: "Контроль качества на объекте", pdfNote: "Чтобы выдать подрядчику акт на подпись: сформируйте PDF, распечатайте или отправьте в WhatsApp/Telegram.", loading: "Загрузка…", offline: "Нет интернета — записи сохраняются на телефоне и отправятся при появлении связи.",
    cfgTitle: "Не настроен Firebase", cfgText: "В файл src/firebase-config.js не внесены данные Firebase. См. шаг 2 инструкции.",
    login: "Вход", email: "E-mail", password: "Пароль", forgot: "Забыли пароль?", firstSetup: "Регистрация (новый аккаунт)",
    firstSetupNote: "Создайте аккаунт; на следующем шаге выберите свою организацию. Вход откроется после одобрения администратором.",
    adSoyad: "ФИО", createAcc: "Создать аккаунт", haveAcc: "Уже есть аккаунт — войти",
    setupTitle: "Первичная настройка", setupText: "Администратора ещё нет. Этот аккаунт станет администратором.", setupBtn: "Сделать меня администратором", setupDone: "Аккаунт администратора создан",
    gorev: "Должность", phGorev: "Напр. Начальник участка",
    noAccessTitle: "Нет доступа", noAccessText: "Для этого аккаунта не назначены права. Попросите администратора добавить вас.", inactiveText: "Ваш аккаунт отключён. Обратитесь к администратору.",
    logout: "Выйти", profile: "Профиль", adminPanel: "Администрирование", excel: "Excel",
    st_acik: "Открыто", st_kontrol: "На проверке", st_gec: "Просрочено", st_kapali: "Устранено",
    search: "Поиск: №, место, организация, описание…", allCat: "Все категории", allFirm: "Все организации", newBtn: "+ Новое несоответствие",
    noMatch: "Нет записей по этому фильтру.", emptyStaff: "Откройте первое несоответствие красной кнопкой внизу.", emptyTas: "Для вашей организации несоответствий нет.",
    noPhotoShort: "Нет фото", terminShort: "Срок", gecikti: "просрочено", pending: "не отправлено", noPending: "UY-…",
    pendingLong: "Запись ещё не отправлена на сервер; отправится автоматически при появлении интернета.",
    back: "← Назад", save: "Сохранить", saving: "Сохранение…", cancel: "Отмена", edit: "Изменить",
    newTitle: "Новое несоответствие", editTitle: "Изменить", photos: "Фотографии", addPhoto: "+ Фото",
    photoHeader: "Фото", camera: "Снять камерой", gallery: "Выбрать из галереи",
    fBaslik: "Краткое название", phBaslik: "Напр. Недостаточный защитный слой", blok: "Корпус / секция", phBlok: "Напр. Корпус 1", kat: "Этаж", phKat: "Напр. 14", aks: "Оси / место", phAks: "Напр. Б-4 / лестница",
    cat: "Категория", sev: "Значимость", desc: "Описание", phDesc: "Что обнаружено, в чём нарушение, что нужно сделать?", resp: "Ответственная организация", chooseFirm: "— Выберите организацию —", termin: "Срок устранения",
    noFirmsNote: "Организации ещё не добавлены. Добавьте их в разделе «Администрирование → Организации».",
    needTitle: "Введите краткое название", created: "Запись создана", updated: "Обновлено", savedOffline: "Сохранено на телефоне, отправится при появлении интернета", syncErr: "Сервер отклонил запись",
    noPhoto: "Фото не добавлены", durum: "Статус", yer: "Место", acan: "Выявил", terminGecti: "срок истёк",
    fixNote: "Описание устранения", closeNote: "Примечание при закрытии", fixPhotos: "Фото устранения от подрядчика", closePhotos: "Фото при закрытии", closeAktOld: "Акт об устранении (переданный в ЛСР)", oldAktPdf: "Скачать акт об устранении (PDF)",
    iFixed: "Устранено — отправить на проверку", sendFix: "Отправить на проверку", phFix: "Что сделано?", needFixInfo: "Добавьте описание или фото",
    changeStatus: "Изменить статус", approve: "Принять и закрыть", reject: "Отклонить, открыть снова", closeSave: "Закрыть и сохранить",
    statusNote: "Примечание (необязательно)", phStatusNote: "Напр. защитный слой всё ещё недостаточен", statusUpd: "Статус обновлён",
    hOpen: "Открыто", hFix: "Подрядчик устранил, отправил на проверку", hClose: "Закрыто", hStatus: "Статус",
    pdfTitle: "Акт для подрядчика (PDF)", pdfRu: "На русском (Акт)", pdfTr: "На турецком", prep: "Подготовка…", pdfErr: "Не удалось создать PDF",
    del: "Удалить запись", delSure: "Точно? Нажмите ещё раз для удаления", deleted: "Удалено",
    maxPhotos: "Достигнут лимит фото", photoErr: "Не удалось добавить фото",
    rol: "Роль", firm: "Организация", profileNote: "ФИО и должность печатаются в акте в поле «Выдал».", changePass: "Отправить письмо для смены пароля",
    tab_users: "Пользователи", tab_firms: "Организации", tab_settings: "Акт", addUser: "+ Добавить пользователя", editUser: "Изменить пользователя", passive: "отключён",
    tempPass: "Временный пароль", tempPassNote: "Передайте пароль пользователю. После входа он сможет сменить его в профиле.",
    rolesNote: "Администратор: всё. Начальник/инженер: создаёт, изменяет, закрывает записи, формирует акты. Подрядчик: видит только записи своей организации и отправляет фото устранения.",
    activeUser: "Аккаунт активен", sendReset: "Отправить письмо для сброса пароля", resetSent: "Письмо для сброса пароля отправлено",
    needFirm: "Выберите организацию для подрядчика", needOnline: "Для этого нужен интернет", selfAdmin: "Нельзя снять права администратора с себя", userCreated: "Пользователь создан",
    firmsNote: "Субподрядчики и собственные бригады. Выбираются в записи как «Ответственная организация»; пользователи-подрядчики привязываются к организации.",
    phFirm: "Напр. ООО «СтройМонолит»", add: "Добавить", activate: "Включить", deactivate: "Отключить", noFirms: "Организаций пока нет",
    settingsNote: "Печатается в шапке каждого акта.", setFirma: "Генподрядчик", setProje: "Объект", setIsveren: "Заказчик", ayarEksik: "В шапке акта не заполнены объект / заказчик / генподрядчик. Заполните: Администрирование → Акт.", saved: "Сохранено",
    lsrAktT: "Акт об устранении для ЛСР", lsrAktBtn: "Сформировать акт об устранении (PDF)", lsrAktNote: "Когда подрядчик устранит, а вы закроете запись, формируется акт в формате ЛСР. Можно сформировать и сейчас.", lsrAktReady: "Закрыто. Сформируйте акт для ЛСР.", lsrAktDone: (d) => `Акт сформирован: ${d}. Можно сформировать заново.`,
    lsrAktHint: ([n, d]) => `Предписание № ${n} от ${d}. Укажите дату устранения по каждому пункту и при необходимости примечание.`,
    lsrAktDate: "Дата акта", lsrFixDate: "Дата устранения", lsrNot: "Примечание", lsrNotPh: "можно оставить пустым", lsrPhotos: (n) => `Фото устранения в акте: ${n}`, lsrBefore: "Фото «до / после»: слева страницы предписания, справа после устранения",
    lsrSigner: "Подписывает от генподрядчика", lsrBeforePick: "Отметьте фото нарушения для левой колонки («до»); по порядку они сопоставляются с фото «после»:", lsrMer: "Мероприятие по устранению (из предписания)", lsrMerPh: "Мероприятие из предписания; печатается в акте", lsrAddPh: "Добавить фото устранения (в акт и в запись)", lsrWillClose: "Запись не закрывается: формируется акт, статус — «На проверке». После приёмки ЛСР нажмите «ЛСР принял, закрыть».", lsrCloseMake: "Сформировать акт, на проверку", lsrDirect: "Устранено: сформировать акт для ЛСР", lsrDirectNote: "Добавьте фото, сформируйте акт; запись перейдёт на проверку ЛСР.", lsrWait: (d) => `Акт передан в ЛСР (${d}). После приёмки закройте.`, lsrAccepted: "ЛСР принял, закрыть", lsrNoPhoto: "Нет фото устранения. Всё равно закрыть и сформировать акт?", lsrSignPut: "Поставить мою подпись", lsrMake: "Сформировать PDF",
    lsrSetT: "Данные акта ЛСР", lsrSetNote: "Используются в шапке и подписях акта об устранении.", ls_lsrObj: "Объект", ls_lsrZak: "Заказчик", ls_lsrSk: "Строительный контроль", ls_lsrGp: "Генеральный подрядчик", ls_lsrSkFio: "Инженер СК (ФИО)", ls_lsrSkGorev: "Должность инженера СК",
    closeDirect: "Закрыть без подрядчика", closeDirectNote: "Если устранили своими силами: добавьте фото, примечание и закройте.",
    delPhoto: "Удалить фото", aktList: "Сформированные акты", aktMade: "сформирован:", aktOpen: "Открыть / скачать", aktSaveErr: "Акт скачан, но не сохранён в записи", aktLoadErr: "Не удалось открыть акт (интернет?)", bina: "Корпус", binaAll: "Все корпуса", binaNone: "Корпус не определён", ozetT: "Сводка: подрядчики и участки", ozOpen: "Открыто", ozClosed: "Закрыто", ozZone: "Участок / ответственный", ozTasClosed: "Закрыто подрядчиками", ozNote: "Нажмите на строку, чтобы отфильтровать список; повторное нажатие снимает фильтр. Открыто = открыто + на проверке.", zoneNone: "Участок не определён", zoneAuto: "Автоматически (по корпусу / описанию)", noFirm: "Без организации", srcAll: "Все источники", srcLsr: "Предписания ЛСР", srcIc: "Наши записи", kaynak: "Источник",
    lsrRef: ([n, d]) => `Предписание ЛСР № ${n} · ${d}`,
    impTitle: "Импорт предписаний ЛСР", impNote: "Выберите подготовленные файлы LSR_ice_aktar_*.json (можно все сразу). Уже добавленные пропускаются; если импорт прервался, выберите файлы ещё раз. Делайте с компьютера при наличии интернета.",
    impPick: "Выбрать файлы", impBad: "Это не файл импорта.", impFirmNew: (a) => `Добавлена организация: ${a}`,
    impProg: ([a, s]) => `Добавлено ${a}${s ? `, уже было ${s}` : ""}…`, impDone: ([a, s]) => `Готово: добавлено ${a}${s ? `, уже было ${s}` : ""}.`, impErr: "Ошибка, остановлено. Выберите файлы ещё раз, импорт продолжится:",
    needEmail: "Сначала введите e-mail", errLogin: "Неверный e-mail или пароль", errEmailUsed: "Этот e-mail уже зарегистрирован", errWeak: "Пароль — не менее 6 символов",
    errEmail: "Неверный e-mail", errNet: "Нет подключения к интернету", errMany: "Слишком много попыток, подождите", errGeneric: "Произошла ошибка",
    readErr: "Не удалось прочитать записи", katSuf: " этаж", yerYok: "Место не указано",
    xl: ["№", "Название", "Корпус", "Этаж", "Оси", "Категория", "Значимость", "Статус", "Ответственная организация", "Срок", "Открыто", "Выявил", "Закрыто", "Описание", "Нарушенные требования (документ, пункт)", "Необходимые мероприятия", "Описание устранения", "Примечание при закрытии"],
  },
};

let lang = "tr";
try { lang = localStorage.getItem("uy-lang") || ((navigator.language || "").startsWith("ru") ? "ru" : "tr"); } catch {}
if (!I[lang]) lang = "tr";

export const getLang = () => lang;
export function setLang(l) { if (!I[l]) return; lang = l; document.documentElement.lang = l; try { localStorage.setItem("uy-lang", l); } catch {} }
document.documentElement.lang = lang;

export function t(key, arg, lg = lang) { const v = I[lg][key] ?? I.tr[key] ?? key; return typeof v === "function" ? v(arg) : v; }
export const catN = (c) => (lang === "ru" ? KAT_RU[c] || c : c);
export const sevN = (o) => (lang === "ru" ? SEV_RU[o] || o : o);
export const durN = (d) => DUR[lang][d] || "";
export const rolN = (r) => ROL[lang][r] || r || "";
