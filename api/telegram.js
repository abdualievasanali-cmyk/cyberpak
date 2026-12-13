// Telegram-бот CyberPak. Webhook: POST /api/telegram
// Переменные: TELEGRAM_BOT_TOKEN (от @BotFather), TELEGRAM_SECRET (любая строка, для защиты webhook)
const { analyzePrompt, chatPrompt, ask, parseJson } = require('./_ai');
const { recordAnalysis, cmd, enabled } = require('./_redis');

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const API = `https://api.telegram.org/bot${TOKEN}`;

async function tg(method, body) {
  const r = await fetch(`${API}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return r.json();
}
const send = (chat_id, text) => tg('sendMessage', { chat_id, text: String(text).slice(0, 4000), disable_web_page_preview: true });

const T = {
  kk: {
    start: 'Сәлем! Мен CyberPak — өсімдік дәрігерімін 🌿\n\nАуру жапырақтың фотосын жіберіңіз — ауруды, сенімділік пайызын және емдеу жолын айтамын.\nНемесе өсімдік туралы сұрақ жазыңыз.\n\nСайт: https://cyberpak.vercel.app',
    wait: 'Фотоны талдап жатырмын… 🔍',
    bad: 'Сурет анық емес',
    retry: 'Жапырақты жақыннан, жақсы жарықта қайта түсіріп жіберіңіз.',
    conf: 'Сенімділік', plant: 'Өсімдік', sym: 'Белгілері', tr: 'Емдеу', pr: 'Алдын алу', q: 'Нақтылау үшін',
    low: '⚠️ Сенімділік төмен — басқа бұрыштан тағы фото жіберіңіз немесе маманға көрсетіңіз.',
    note: 'Нәтиже — ЖИ болжамы, маман кеңесін алмастырмайды.',
    err: 'Кешіріңіз, қазір жауап бере алмадым. Біраз уақыттан соң қайталаңыз.',
    remOk: (n, list) => `✅ «${n}» үшін еске салғыш қосылды.\nӘр күні таңғы 8:00-де сол күнгі істі жіберемін.\n\nЖоспар:\n${list}\n\nТоқтату: /stop`,
    remBad: 'Еске салғыш табылмады. Сайттағы «Менің бағым» бөлімінен қайта қосып көріңіз.',
    stop: n => n ? `Еске салғыштар тоқтатылды (${n}).` : 'Белсенді еске салғыш жоқ.'
  },
  ru: {
    start: 'Привет! Я CyberPak — доктор для растений 🌿\n\nОтправьте фото больного листа — я определю болезнь, уверенность и способ лечения.\nИли задайте вопрос о растениях.\n\nСайт: https://cyberpak.vercel.app',
    wait: 'Анализирую фото… 🔍',
    bad: 'Фото нечёткое',
    retry: 'Сфотографируйте лист крупнее и при хорошем освещении.',
    conf: 'Уверенность', plant: 'Растение', sym: 'Симптомы', tr: 'Лечение', pr: 'Профилактика', q: 'Чтобы уточнить',
    low: '⚠️ Уверенность низкая — пришлите ещё фото с другого ракурса или покажите специалисту.',
    note: 'Результат — прогноз ИИ, не заменяет консультацию специалиста.',
    err: 'Извините, сейчас не получилось ответить. Попробуйте чуть позже.',
    remOk: (n, list) => `✅ Напоминания для «${n}» включены.\nКаждый день в 8:00 пришлю дела на этот день.\n\nПлан:\n${list}\n\nОстановить: /stop`,
    remBad: 'Напоминание не найдено. Включите его заново в разделе «Мой сад» на сайте.',
    stop: n => n ? `Напоминания остановлены (${n}).` : 'Активных напоминаний нет.'
  }
};

function format(d, t) {
  if (!d || d.valid === false) return `${t.bad}. ${d && d.message ? d.message + '\n' : ''}${t.retry}`;
  const c = Math.max(0, Math.min(100, Math.round(+d.confidence || 0)));
  const L = (title, a) => Array.isArray(a) && a.length ? `\n\n${title}:\n` + a.map(x => '• ' + x).join('\n') : '';
  return `${d.healthy ? '✅' : '🍂'} ${d.disease}\n${t.plant}: ${d.plant || '—'}\n${t.conf}: ${c}%`
    + L(t.sym, d.symptoms) + L(t.tr, d.treatment) + L(t.pr, d.prevention)
    + (c < 60 ? `\n\n${t.low}` : '') + (d.question ? `\n\n❓ ${t.q}: ${d.question}` : '')
    + `\n\n${t.note}`;
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(200).send('CyberPak bot is running');
  if (!TOKEN) return res.status(200).json({ ok: false, error: 'no_token' });
  const secret = process.env.TELEGRAM_SECRET;
  if (secret && req.headers['x-telegram-bot-api-secret-token'] !== secret) return res.status(401).end();

  const msg = req.body && (req.body.message || req.body.edited_message);
  if (!msg || !msg.chat) return res.status(200).json({ ok: true });
  const chat = msg.chat.id;
  const lang = String(msg.from && msg.from.language_code || '').startsWith('ru') ? 'ru' : 'kk';
  const t = T[lang];

  try {
    const photo = msg.photo && msg.photo[msg.photo.length - 1];
    const doc = msg.document && /^image\//.test(msg.document.mime_type || '') ? msg.document : null;
    if (photo || doc) {
      await send(chat, t.wait);
      tg('sendChatAction', { chat_id: chat, action: 'typing' });
      const f = await tg('getFile', { file_id: (photo || doc).file_id });
      if (!f.ok) throw new Error('getFile');
      const img = await fetch(`https://api.telegram.org/file/bot${TOKEN}/${f.result.file_path}`);
      const b64 = Buffer.from(await img.arrayBuffer()).toString('base64');
      const text = await ask({ system: analyzePrompt(lang, 1), messages: [{ role: 'user', content: msg.caption || (lang === 'ru' ? 'Проанализируй, верни только JSON.' : 'Талда, тек JSON қайтар.') }], images: [b64], json: true });
      const d = parseJson(text);
      await recordAnalysis(d, 'telegram');
      await send(chat, format(d, t));
    } else if (msg.text) {
      const m = msg.text.match(/^\/start r_([a-f0-9]{16,32})/);
      if (m && enabled()) {
        const key = `cyberpak:rem:${m[1]}`, raw = await cmd('GET', key);
        if (!raw) await send(chat, t.remBad);
        else {
          const r = JSON.parse(raw); r.chat = chat;
          await cmd('SET', key, JSON.stringify(r), 'KEEPTTL');
          await cmd('SADD', 'cyberpak:rem:active', m[1]);
          const fmt = ms => new Date(ms + (r.tz || 0) * 60000).toISOString().slice(5, 10).split('-').reverse().join('.');
          const list = r.plan.filter(x => !x.done).slice(0, 8).map(x => `• ${fmt(x.due)} — ${x.txt}`).join('\n');
          await send(chat, t.remOk(r.name, list));
        }
      } else if (msg.text.startsWith('/stop') && enabled()) {
        const ids = await cmd('SMEMBERS', 'cyberpak:rem:active') || [];
        let n = 0;
        for (const id of ids) {
          const raw = await cmd('GET', `cyberpak:rem:${id}`);
          if (!raw) continue;
          if (JSON.parse(raw).chat === chat) { await cmd('SREM', 'cyberpak:rem:active', id); n++; }
        }
        await send(chat, t.stop(n));
      } else if (msg.text.startsWith('/start') || msg.text.startsWith('/help')) await send(chat, t.start);
      else {
        tg('sendChatAction', { chat_id: chat, action: 'typing' });
        const answer = await ask({ system: chatPrompt(lang), messages: [{ role: 'user', content: msg.text.slice(0, 1500) }] });
        await send(chat, answer.trim());
      }
    }
  } catch (e) {
    console.error(e);
    await send(chat, t.err).catch(() => {});
  }
  res.status(200).json({ ok: true });
};
