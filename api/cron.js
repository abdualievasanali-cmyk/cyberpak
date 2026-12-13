// Vercel Cron: күн сайын 03:00 UTC (Қазақстанда таңғы 08:00) — Telegram еске салғыштары.
// CRON_SECRET қойылса, Vercel өзі «Authorization: Bearer <CRON_SECRET>» жібереді.
const { cmd, enabled, cityWeek, CITIES, COORDS } = require('./_redis');
const { tg } = require('./_tg');

const DAY = 864e5;
const dayKey = (ms, tz) => Math.floor((ms + tz * 60000) / DAY);
const T = {
  kk: { today: n => `🌿 Бүгін «${n}» үшін:`, late: 'Кешіккен істер:', end: n => `✅ «${n}» емдеу жоспары аяқталды. Жаңа фото түсіріп, сайтта қайта тексеріңіз: https://cyberpak.vercel.app`, foot: 'Белгілеу — сайттағы «Менің бағым» бөлімінде. Тоқтату: /stop' },
  ru: { today: n => `🌿 Сегодня для «${n}»:`, late: 'Просроченные дела:', end: n => `✅ План лечения «${n}» завершён. Сделайте новое фото и проверьте снова: https://cyberpak.vercel.app`, foot: 'Отмечать — в разделе «Мой сад» на сайте. Остановить: /stop' }
};


// Қала бойынша ескерту: аптадағы аурулар + 3 күндік ауа райы (сайттағы ережелермен бірдей)
function weatherRisks(d) {
  const t = (d.tmax + d.tmin) / 2, h = d.rh, out = [];
  if (d.tmin <= 0) out.push(['frost']);
  if (h >= 80 && t >= 10 && t <= 25) out.push(['phyto']);
  if (h >= 85 && t >= 12 && t <= 22) out.push(['grey']);
  if (h >= 60 && t >= 20 && t <= 28) out.push(['mildew']);
  if (d.tmax >= 28 && h < 45) out.push(['mite']);
  return out.map(x => x[0]);
}
const RISK = {
  kk: { frost: 'үсік қаупі — көшеттерді жабыңыз', phyto: 'ылғал әрі салқын — фитофтороз қаупі жоғары', grey: 'сұр шірік қаупі — желдетіңіз', mildew: 'ұнтақ тәрізді көгеру қаупі', mite: 'ыстық әрі құрғақ — өрмекші кене қаупі' },
  ru: { frost: 'риск заморозков — укройте рассаду', phyto: 'влажно и прохладно — высокий риск фитофтороза', grey: 'риск серой гнили — проветривайте', mildew: 'риск мучнистой росы', mite: 'жарко и сухо — риск паутинного клеща' }
};
const AL = {
  kk: (c, a, r) => `⚠️ ${c}: ескерту\n` + (a.length ? `\nОсы аптада сайт пайдаланушылары тапқан аурулар:\n` + a.slice(0, 3).map(x => `• ${x.name} — ${x.count}`).join('\n') : '') + (r.length ? `\n\nАуа райы (3 күн):\n` + r.map(x => '• ' + RISK.kk[x]).join('\n') : '') + '\n\nӨсімдіктеріңізді тексеріңіз: https://cyberpak.vercel.app\nТоқтату: /unsub',
  ru: (c, a, r) => `⚠️ ${c}: предупреждение\n` + (a.length ? `\nБолезни, найденные пользователями за неделю:\n` + a.slice(0, 3).map(x => `• ${x.name} — ${x.count}`).join('\n') : '') + (r.length ? `\n\nПогода (3 дня):\n` + r.map(x => '• ' + RISK.ru[x]).join('\n') : '') + '\n\nПроверьте растения: https://cyberpak.vercel.app\nОтписаться: /unsub'
};
async function cityAlerts() {
  let sent = 0;
  for (const city of CITIES) {
    const subs = await cmd('SMEMBERS', `cyberpak:subs:${city}`) || [];
    if (!subs.length || await cmd('GET', `cyberpak:alert:${city}`)) continue;
    const week = (await cityWeek(city)).filter(x => x.count >= 2);
    let risks = [];
    try {
      const [la, lo] = COORDS[city];
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&daily=temperature_2m_max,temperature_2m_min,relative_humidity_2m_mean&timezone=auto&forecast_days=3`);
      const dd = (await r.json()).daily;
      dd.time.forEach((_, i) => weatherRisks({ tmax: dd.temperature_2m_max[i], tmin: dd.temperature_2m_min[i], rh: dd.relative_humidity_2m_mean[i] }).forEach(x => { if (!risks.includes(x)) risks.push(x); }));
    } catch (e) { console.error('wx', city, e.message); }
    if (!week.length && !risks.length) continue;
    for (const chat of subs) {
      let lang = 'kk';
      try { lang = JSON.parse(await cmd('GET', `cyberpak:sub:${chat}`) || '{}').lang === 'ru' ? 'ru' : 'kk'; } catch (e) {}
      await tg('sendMessage', { chat_id: chat, text: AL[lang](city, week, risks).slice(0, 4000) }).catch(() => {});
      sent++;
    }
    await cmd('SET', `cyberpak:alert:${city}`, '1', 'EX', 60 * 60 * 24 * 3);
  }
  return sent;
}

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
  let alerts = 0;
  try { alerts = await cityAlerts(); } catch (e) { console.error('alerts', e.message); }
  res.status(200).json({ ok: true, active: ids.length, sent, alerts });
};
