# CyberPak (LeafDoc): сайт, бот и своя нейросеть

Сайт: https://cyberpak.vercel.app · Разработчик: Абдуәли Асанәли · РПЗС 25-3

## Файлы проекта

```
index.html            ← сайт: проверка, мой сад, энциклопедия, календарь + погода, чат, о проекте
ru.js                 ← русский перевод (кнопка РУС/ҚАЗ)
manifest.webmanifest  ← установка на телефон (PWA)
sw.js                 ← офлайн-работа (PWA)
icon-192.png, icon-512.png
vercel.json           ← даёт функциям до 60 секунд (анализ нескольких фото, бот)
api/_ai.js            ← общий код ИИ (Gemini или Claude API), промпты, языки
api/_redis.js         ← подключение к базе статистики (Upstash)
api/analyze.js        ← анализ 1–3 фото
api/chat.js           ← чат
api/feedback.js       ← оценки «Дұрыс / Қате»
api/stats.js          ← статистика для вкладки «Жоба туралы»
api/telegram.js       ← Telegram-бот
train_cnn.ipynb       ← блокнот Google Colab: обучение своей CNN (MobileNetV2 + PlantVillage)
model/                ← (появится после обучения) своя модель для режима «Өз CNN моделіміз»
```

Ключи хранятся только в Vercel → Settings → Environment Variables. В файлы их не вставлять.

## Переменные окружения (Vercel → Settings → Environment Variables)

| Name | Для чего | Обязательно |
|---|---|---|
| `GEMINI_API_KEY` | ИИ (Gemini) | да, если не Claude |
| `AI_PROVIDER` = `claude` + `ANTHROPIC_API_KEY` | ИИ (Claude API) | вместо Gemini |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | статистика и оценки (Upstash добавит сам) | нет |
| `TELEGRAM_BOT_TOKEN` | Telegram-бот | для бота |
| `TELEGRAM_SECRET` | защита бота (любая строка из латинских букв и цифр) | для бота |
| `TELEGRAM_BOT_USERNAME` | имя бота без @, чтобы на сайте появилась кнопка | для бота |

После добавления или изменения переменных: **Deployments → ⋯ → Redeploy**.

## 1. Статистика (Upstash, бесплатно, 5 минут)
1. Vercel → проект → **Storage** → **Create Database** (или Marketplace) → **Upstash for Redis** → Free → Create.
2. **Connect Project** → `cyberpak`. Переменные `KV_REST_API_URL` и `KV_REST_API_TOKEN` добавятся сами.
3. **Redeploy**. На вкладке «Жоба туралы» появится статистика: число анализов, частые болезни, точность ИИ.

## 2. Telegram-бот (10 минут)
1. В Telegram найдите **@BotFather** → `/newbot` → придумайте имя, например `CyberPak`, и username, заканчивающийся на `bot` (например `cyberpak_kz_bot`). BotFather пришлёт **токен** вида `123456:ABC...`.
2. В Vercel добавьте переменные: `TELEGRAM_BOT_TOKEN` = токен, `TELEGRAM_SECRET` = любое слово (например `cyberpak2026secret`), `TELEGRAM_BOT_USERNAME` = username бота без @. Нажмите **Redeploy**.
3. Подключите webhook. Откройте в браузере эту ссылку, подставив свой токен и секрет:
   ```
   https://api.telegram.org/bot<ТОКЕН>/setWebhook?url=https://cyberpak.vercel.app/api/telegram&secret_token=<СЕКРЕТ>
   ```
   В ответ должно прийти `"ok":true`.
4. Напишите боту `/start` и отправьте фото листа.

Токен никому не показывайте. Если он попал в чужие руки, в @BotFather выполните `/revoke` и повторите шаги 2–3.

## 3. Своя нейросеть (Google Colab, 30–60 минут)
1. Откройте https://colab.research.google.com → **File → Upload notebook** → `train_cnn.ipynb`.
2. **Runtime → Change runtime type → T4 GPU**.
3. Запускайте ячейки по очереди. В конце скачается `cyberpak_model.zip`, а в ячейке 5 будет **точность на тесте**: её можно вписать в презентацию.
4. На GitHub: **Add file → Create new file** → `model/readme.txt` → Commit. Затем откройте папку `model` → **Upload files** → все файлы из архива → Commit.
5. На сайте появится переключатель «ЖИ (онлайн) / Өз CNN моделіміз». CNN работает прямо на телефоне, без интернета.

## Проверка
- Открыть сайт, нажать Ctrl+F5.
- Проверка фото, в том числе 2–3 фото сразу. Если ИИ не уверен, он задаёт уточняющий вопрос.
- Календарь → «Ауа райы бойынша ауру қаупі» → выбрать город.
- Кнопка **РУС / ҚАЗ** в шапке переключает язык.
- Ошибки смотреть в Vercel → Deployments → Logs.

## Обновление: новые функции (декабрь 2026)

Новые файлы в `api/`: `dataset.js`, `remind.js`, `cron.js`, `_tg.js`. Изменены: `_ai.js`, `_redis.js`, `analyze.js`, `feedback.js`, `stats.js`, `telegram.js`, `vercel.json`, `index.html`, `ru.js`, `sw.js`.

Новые переменные в Vercel (Settings → Environment Variables), обе необязательные:
- `CRON_SECRET` — любая длинная строка. Защищает ежедневную рассылку напоминаний (`/api/cron`), чтобы её не мог вызвать кто угодно.
- `DATASET_KEY` — придумайте пароль. Тогда по адресу `https://cyberpak.vercel.app/api/dataset?key=ВАШ_ПАРОЛЬ` можно скачать примеры, которые пользователи исправили через «Қате» (для дообучения CNN). Без этой переменной адрес закрыт.

Напоминания в Telegram отправляются раз в день в 03:00 UTC (08:00 по Казахстану) — это настроено в `vercel.json` (`crons`). На бесплатном тарифе Vercel разрешена одна рассылка в день.

## Обновление 2: уникальные функции

- **Живой сканер** — камера + CNN в реальном времени (кнопка «Тірі сканер» появляется, если загружена модель в `model/`).
- **Площадь поражения, %** — компьютерное зрение (HSV + flood fill), считается в браузере.
- **Проверка качества фото** — темно / пересвет / размыто / лист мелкий.
- **Тревоги по городу в боте** — команда `/city` в боте, отписка `/unsub`. Рассылка идёт в той же ежедневной задаче `/api/cron` (08:00 по Казахстану).
- **Калькулятор раствора** и **игра «Сен vs ЖИ»** — в разделе «Энциклопедия».
- **«Біздің CNN моделі»** в «Жоба туралы» — параметры модели. Графики обучения и таблица ошибок появятся, если в папке `model/` лежит `metrics.json`. Его создаёт новая версия `train_cnn.ipynb` (нужно заново обучить модель в Colab, ~40–60 мин).
