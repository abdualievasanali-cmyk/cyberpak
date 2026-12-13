// Vercel Cron: күн сайын 03:00 UTC (Қазақстанда таңғы 08:00) — Telegram еске салғыштары.
// CRON_SECRET қойылса, Vercel өзі «Authorization: Bearer <CRON_SECRET>» жібереді.
const { cmd, enabled } = require('./_redis');
const { tg } = require('./_tg');

const DAY = 864e5;
const dayKey = (ms, tz) => Math.floor((ms + tz * 60000) / DAY);
const T = {
  kk: { today: n => `🌿 Бүгін «${n}» үшін:`, late: 'Кешіккен істер:', end: n => `✅ «${n}» емдеу жоспары аяқталды. Жаңа фото түсіріп, сайтта қайта тексеріңіз: https://cyberpak.vercel.app`, foot: 'Белгілеу — сайттағы «Менің бағым» бөлімінде. Тоқтату: /stop' },
  ru: { today: n => `🌿 Сегодня для «${n}»:`, late: 'Просроченные дела:', end: n => `✅ План лечения «${n}» завершён. Сделайте новое фото и проверьте снова: https://cyberpak.vercel.app`, foot: 'Отмечать — в разделе «Мой сад» на сайте. Остановить: /stop' }
};

module.exports = async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization !== `Bearer ${secret}`) return res.status(401).end();
  if (!enabled() || !process.env.TELEGRAM_BOT_TOKEN) return res.status(200).json({ ok: true, skipped: true });
  const ids = await cmd('SMEMBERS', 'cyberpak:rem:active') || [];
  let sent = 0;
  for (const id of ids) {
    try {
      const raw = await cmd('GET', `cyberpak:rem:${id}`);
      if (!raw) { await cmd('SREM', 'cyberpak:rem:active', id); continue; }
      const r = JSON.parse(raw);
      if (!r.chat) continue;
      const t = T[r.lang] || T.kk, now = dayKey(Date.now(), r.tz);
      const open = r.plan.filter(x => !x.done);
      const today = open.filter(x => dayKey(x.due, r.tz) === now);
      const late = open.filter(x => dayKey(x.due, r.tz) < now);
      const lastDay = Math.max(...r.plan.map(x => dayKey(x.due, r.tz)));
      if (today.length || (late.length && now - lastDay < 3)) {
        let text = t.today(r.name) + '\n' + today.map(x => '• ' + x.txt).join('\n');
        if (late.length) text += `\n\n${t.late}\n` + late.slice(0, 5).map(x => '• ' + x.txt).join('\n');
        await tg('sendMessage', { chat_id: r.chat, text: (text + '\n\n' + t.foot).slice(0, 4000) });
        sent++;
      }
      if (now > lastDay) {
        await tg('sendMessage', { chat_id: r.chat, text: t.end(r.name) });
        await cmd('SREM', 'cyberpak:rem:active', id);
      }
    } catch (e) { console.error('cron', id, e.message); }
  }
  res.status(200).json({ ok: true, active: ids.length, sent });
};
