// Site ilk açılışta Rusça gelir; sağ üstteki düğme Türkçeye çevirir ve seçim o tarayıcıda kalır.
// Anahtar Türkçe metnin kendisidir, {0} {1} yerine değer girer.
const RU = {
  'Kapı pencere kontrol': 'Двери и окна', 'Binalar': 'Здания', 'Menü': 'Меню',
  'Deneme modu: işaretler ve PDF\'ler yalnızca bu tarayıcıda durur, başkası görmez.': 'Тестовый режим: отметки и PDF хранятся только в этом браузере, другие их не видят.',
  'Takılı': 'Установлено', 'Takılı değil': 'Не установлено', 'Bilgi yok': 'Нет данных',
  'Kapı': 'Дверь', 'Büyük kapı': 'Ворота', 'Pencere': 'Окно', 'Severstal': 'Северсталь',
  // durum
  '{0} işaret bekliyor': 'Не отправлено: {0}', 'Yükleniyor': 'Загрузка', 'Çevrimdışı': 'Нет связи', 'Hata': 'Ошибка', 'Kayıtlı': 'Сохранено',
  'Bağlantı yok': 'Нет связи', 'Bağlantı yok.': 'Нет связи.', 'Gönderiliyor…': 'Отправка…', 'Her şey kaydedildi.': 'Всё сохранено.',
  'Bazı işaretler gönderilemedi: {0}': 'Некоторые отметки не отправлены: {0}',
  '{0} zaten takılı, son işaretin kaydedilmedi. Değişiklik için yöneticiye söyle.': '{0}: уже установлено, ваша последняя отметка не сохранена. Для изменения обратитесь к администратору.',
  'İlk açılışta biraz sürebilir.': 'Первый запуск может занять немного времени.', 'Kapılar yükleniyor…': 'Загрузка списка…',
  'Bağlantı kesildi': 'Связь прервана', '{0}, yeniden deneniyor.': '{0}, повторяем попытку.',
  'Vazgeç': 'Отмена', 'Kapat': 'Закрыть', 'Yükleniyor…': 'Загрузка…',
  // giriş
  'Kaydol': 'Зарегистрироваться', 'E-posta ile giriş': 'Вход по e-mail', 'E-posta ile kayıt': 'Регистрация по e-mail', 'Giriş yap': 'Войти', 'Kayıt ol': 'Зарегистрироваться',
  'Kayıt': 'Регистрация', 'Ad soyad': 'Имя и фамилия', 'Adını ve firmanı yaz. Yönetici sana yetki verince binalar açılır.': 'Укажите имя и компанию. Здания откроются, когда администратор даст вам доступ.',
  'Çalıştığın firma': 'Ваша компания', 'Başka': 'Другая', 'Firma adı': 'Название компании', 'E-posta': 'E-mail', 'Şifre': 'Пароль',
  'E-posta hesabım var': 'У меня есть вход по e-mail', 'E-postasız kaydol': 'Регистрация без e-mail', 'E-posta ile kayıt ol': 'Регистрация по e-mail',
  'Ad soyad ve firma gerekli.': 'Укажите имя и компанию.', 'E-postana gelen onay bağlantısına bas, sonra giriş yap.': 'Перейдите по ссылке из письма, затем войдите.',
  'E-posta veya şifre yanlış.': 'Неверный e-mail или пароль.', 'Bu e-posta zaten kayıtlı.': 'Этот e-mail уже зарегистрирован.',
  'E-postasız kayıt henüz açılmadı. Yöneticiye haber ver.': 'Регистрация без e-mail ещё не включена. Сообщите администратору.',
  'Çok fazla deneme oldu. Biraz sonra tekrar dene.': 'Слишком много попыток. Повторите немного позже.', 'Bağlantı kurulamadı. Tekrar dene.': 'Нет соединения. Попробуйте ещё раз.',
  'Bağlantı zayıf': 'Слабая связь', 'Kaydın duruyor. Kendiliğinden yeniden deneniyor.': 'Ваша регистрация сохранена. Повторяем попытку автоматически.', 'Açılamadı: {0}': 'Не удалось открыть: {0}', 'Tekrar dene': 'Повторить',
  'Kaydın alındı': 'Вы зарегистрированы', '{0}, şimdi yetki bekliyorsun. Yönetici yetki verince binalar burada kendiliğinden açılır.': '{0}, теперь нужно дождаться доступа. Когда администратор его даст, здания откроются здесь автоматически.', 'Tekrar bak': 'Проверить снова',
  // menü
  'Yönetici': 'Администратор', 'Saha': 'Сотрудник объекта', 'Onay bekliyor': 'Ожидает доступа', 'Kullanıcılar': 'Пользователи', 'Excel indir': 'Скачать Excel', 'Çıkış yap': 'Выйти',
  'Çıkarsan bu kayıt kapanır. Yeniden kaydolman ve yöneticinin yeniden yetki vermesi gerekir.': 'При выходе эта регистрация закроется. Нужно будет зарегистрироваться и получить доступ заново.',
  'Gönderilmemiş {0} işaret de kaybolur.': 'Неотправленные отметки ({0}) будут потеряны.', 'Yine de çık': 'Всё равно выйти',
  '{0} işaret henüz gönderilmedi. Aynı hesapla bu telefondan tekrar girince gönderilir.': 'Ещё не отправлено отметок: {0}. Они отправятся, когда вы снова войдёте с этого телефона под тем же именем.',
  // binalar
  '{0} takılı, {1} takılı değil, {2} bilgi yok': 'установлено {0}, не установлено {1}, нет данных {2}', '{0} / {1} takılı': 'Установлено {0} / {1}',
  '{0} kişi yetki bekliyor': 'Ожидают доступа: {0}', 'PDF yükle': 'Загрузить PDF', 'Kapı eklenmemiş': 'Позиции не добавлены', '{0} bilgi yok': 'нет данных {0}',
  'Başlamak için kontrol PDF\'lerini yükle.': 'Для начала загрузите PDF для контроля.', 'Henüz PDF yüklenmemiş.': 'PDF ещё не загружены.',
  // PDF yükleme
  'Kontrol PDF\'lerindeki kapı etiketleri kendiliğinden bulunur. Etiketsiz çizimde kapıları planın üstüne dokunarak eklersin.': 'Метки в PDF для контроля распознаются автоматически. На чертеже без меток позиции добавляются касанием плана.',
  'PDF dosyaları': 'Файлы PDF', 'PDF\'teki ✓ ve ✕ işaretlerini de al': 'Перенести отметки ✓ и ✕ из PDF', 'Yükle': 'Загрузить', 'Bina': 'Здание', 'Okunuyor…': 'Чтение…', 'Okunuyor: {0}/{1}': 'Чтение: {0}/{1}',
  'Dosya 50 MB sınırını aşıyor': 'Файл больше 50 МБ', '{0} sayfa': 'страниц: {0}', 'etiket bulunamadı, kapıları elle ekleyeceksin': 'метки не найдены, позиции нужно добавить вручную', 'Okunamadı: {0}': 'Не удалось прочитать: {0}',
  'Yüklendi · {0}': 'Загружено · {0}', 'Bağlantı koptu, tekrar dene.': 'Связь прервалась, повторите.', 'Yüklenemedi: {0}': 'Не загружено: {0}', 'PDF yüklendi.': 'PDF загружены.', 'PDF alınamadı': 'Не удалось получить PDF', 'PDF bu tarayıcıda bulunamadı': 'PDF не найден в этом браузере',
  // bina
  '{0} binası': 'Здание {0}', 'Hepsi': 'Все', 'Kapı ve büyük kapı': 'Двери и ворота', 'Kat veya cephe': 'Этаж или фасад', 'Plan': 'План', 'Liste': 'Список', 'Gösterilecekler': 'Показывать', 'Bina işlemleri': 'Действия со зданием',
  'Yakınlaştır': 'Приблизить', 'Uzaklaştır': 'Отдалить', 'Sığdır': 'По размеру', 'Sayfalar': 'Страницы', 'Önceki sayfa': 'Предыдущая страница', 'Sonraki sayfa': 'Следующая страница',
  'Bu binada PDF yok.': 'Для этого здания нет PDF.', 'Plan açılıyor…': 'План открывается…', 'Plan iniyor…': 'Загрузка плана…', '{0} MB': '{0} МБ',
  'Bu sayfada pencere yok.': 'На этой странице нет окон.', 'Bu sayfada kapı yok.': 'На этой странице нет дверей.',
  'Bu internet bağlantısı planı indirmiyor. Kapıları Liste bölümünden işaretleyebilirsin.': 'По этому подключению план не загружается. Отмечать можно в разделе «Список».',
  'Bu plan telefonda kayıtlı değil. Bağlantı gelince açılır.': 'Этот план не сохранён на телефоне. Он откроется, когда появится связь.', 'Plan açılamadı: {0}': 'Не удалось открыть план: {0}',
  'Numara ara': 'Поиск по номеру', 'Duruma göre süz': 'Фильтр по статусу', 'bekliyor': 'не отправлено', 'Eşleşen kapı yok.': 'Ничего не найдено.',
  // işaretleme
  'Tedarik: {0}': 'Поставка: {0}', '{0} mm': '{0} мм', 'Durum': 'Статус', 'Montajı yapan, ad soyad': 'Кто установил, имя и фамилия', 'Montaj tarihi': 'Дата монтажа', 'Çalıştığı firma': 'Компания', 'Not': 'Примечание',
  'Son işaret: {0}, {1}': 'Последняя отметка: {0}, {1}', '(gönderilmeyi bekliyor)': '(ожидает отправки)', 'Uygulamada henüz işaretlenmedi. Görünen durum PDF\'ten geliyor.': 'В приложении ещё не отмечено. Показан статус из PDF.',
  'Takılı kapıyı yalnızca yönetici değiştirebilir.': 'Установленную позицию может изменить только администратор.', 'Takılı olarak kaydettikten sonra yalnızca yönetici değiştirebilir.': 'После сохранения как «Установлено» изменить сможет только администратор.',
  'Kaydet': 'Сохранить', 'Geçmiş ve yerler': 'История и расположение', 'Kapıyı sil': 'Удалить позицию', 'Ad soyad ve firma boş olamaz.': 'Имя и компания обязательны.', 'Kaydedilemedi: {0}': 'Не сохранено: {0}',
  'Montaj: {0}': 'Монтаж: {0}', 'Kayıt yok.': 'Записей нет.', 'Geçmiş için bağlantı gerekli.': 'Для истории нужна связь.', '{0} ve işaret geçmişi silinsin mi?': 'Удалить {0} и историю отметок?', 'Sil': 'Удалить', 'Silindi.': 'Удалено.', 'Silinemedi: {0}': 'Не удалено: {0}',
  // yorumlar
  'Montaj Esta': 'Монтаж Esta', 'yorum var': 'есть комментарий', 'Yorumlar': 'Комментарии', 'Yorum yaz': 'Написать комментарий', 'Yorumu gönder': 'Отправить комментарий', 'Henüz yorum yok.': 'Комментариев пока нет.',
  'Yorumları görmek için bağlantı gerekli.': 'Для просмотра комментариев нужна связь.', 'Yorum kaydedildi.': 'Комментарий сохранён.', 'tamamlandı': 'выполнено', 'Tamamlandı': 'Выполнено', 'Bekleyen yorum yok.': 'Нет открытых комментариев.', 'Tamamlananlar': 'Выполненные',
  // yönetici
  'Kapı ekle': 'Добавить позицию', 'Numara': 'Номер', 'Bu numara binada varsa yeni kapı açılmaz, bu yer ona eklenir.': 'Если такой номер в здании уже есть, новая позиция не создаётся, а это место добавляется к ней.', 'Tip': 'Тип', 'Ölçü, mm': 'Размер, мм', 'Tedarik': 'Поставка', 'Belirsiz': 'Не указано', 'Ekle': 'Добавить',
  '{0} eklendi.': '{0}: добавлено.', 'Kapı eklemek için bağlantı gerekli.': 'Для добавления нужна связь.', 'Kapı eklemeyi bitir': 'Закончить добавление', 'Planda kapı ekle': 'Добавить позицию на плане', 'Bu binanın Excel\'ini indir': 'Скачать Excel по зданию', 'PDF\'i sil: {0}': 'Удалить PDF: {0}',
  'Kapının yerine dokun. Bitince ⋯ menüsünden kapat.': 'Коснитесь места на плане. Закончить можно в меню ⋯.', 'Kapı ekleme kapandı.': 'Добавление завершено.', '{0} silinsin mi? Sahada işaretlenmemiş kapıları da silinir, işaretlenenler listede kalır.': 'Удалить {0}? Неотмеченные позиции тоже удалятся, отмеченные останутся в списке.', 'PDF silindi.': 'PDF удалён.',
  'Kayıt olan kişi, sen yetki seçene kadar hiçbir şey göremez.': 'Зарегистрированный пользователь ничего не видит, пока вы не выберете доступ.', 'kayıt {0}': 'регистрация {0}', 'Aynı adla yetkili bir kayıt daha var. Kişi telefon değiştirdiyse eskisini kapat.': 'Уже есть пользователь с таким именем и доступом. Если человек сменил телефон, закройте старую запись.',
  'Yönetici (sen)': 'Администратор (вы)', 'Yetki': 'Доступ', 'Yetki yok': 'Нет доступа', 'Görüntüleme': 'Просмотр', 'Görüntüleme: yalnızca bakar': 'Просмотр: только смотрит', 'Yalnızca görüntüleme yetkin var.': 'У вас доступ только для просмотра.', 'Saha: işaretler': 'Сотрудник объекта: ставит отметки', 'Yönetici: her şey': 'Администратор: всё', 'Yetki kaydedildi.': 'Доступ сохранён.',
  // Excel
  'Excel bileşeni açılamadı': 'Модуль Excel не открылся', 'Toplam': 'Всего', 'Firma belirsiz': 'Компания не указана', 'Montajı yapan': 'Кто установил', 'Firma': 'Компания', 'İşaretleyen': 'Кто отметил', 'İşaret zamanı': 'Время отметки', 'Özet': 'Сводка', 'Excel hazırlanamadı: {0}': 'Не удалось создать Excel: {0}',
  // sunucudan gelen
  'Yetkiniz yok': 'Нет доступа', 'Takılı için ad, montaj tarihi ve firma gerekli': 'Для статуса «Установлено» нужны имя, дата монтажа и компания', 'Montaj tarihi ileri bir gün olamaz': 'Дата монтажа не может быть в будущем',
};
let secili = 'ru';
try { if (localStorage.getItem('dil') === 'tr') secili = 'tr'; } catch {}
export const dil = secili;
export const dilDegis = () => { try { localStorage.setItem('dil', dil === 'ru' ? 'tr' : 'ru'); } catch {} location.reload(); };
export const t = (m, ...d) => (dil === 'ru' && RU[m] || String(m)).replace(/\{(\d)\}/g, (_, i) => d[i] ?? '');
// PDF'ten okunan Türkçe sayfa başlıkları
export const sayfaBasligi = b => dil !== 'ru' ? b : b
  .replace(/^Kapı, pencere, büyük kapı kontrolü$/, 'Контроль дверей, окон, ворот').replace(/^Büyük kapı kontrolü$/, 'Контроль ворот')
  .replace(/^Kat /, 'Отм. ').replace(/^Cephe /, 'Фасад ').replace(/^İç duvarlar /, 'Внутренние стены ').replace(/ (\S+) aksı/, ' ось $1').replace(/ ve /g, ' и ');
