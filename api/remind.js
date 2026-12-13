// POST /api/remind { id, name, disease, plan:[{due, txt, done}], tz, lang } -> { ok, linked }
// Сайт емдеу жоспарын сақтайды; пайдаланушы ботқа /start r_<id> арқылы қосылады,
// содан кейін /api/cron күн сайын таңертең сол күнгі істерді Telegram-ға жібереді.
const { cmd, enabled } = require('./_redis');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  if (!enabled()) return res.status(503).json({ error: 'no_storage' });
  const b = req.body || {};
  const id = String(b.id || '');
  if (!/^[a-f0-9]{16,32}$/.test(id)) return res.status(400).json({ error: 'bad_id' });
  const plan = (Array.isArray(b.plan) ? b.plan : []).slice(0, 40)
    .map(x => ({ due: +x.due || 0, txt: String(x.txt || '').slice(0, 200), done: !!x.done }))
    .filter(x => x.due > 0 && x.txt);
  if (!plan.length) return res.status(400).json({ error: 'no_plan' });
  try {
    const key = `cyberpak:rem:${id}`;
    const old = await cmd('GET', key);
    const prev = old ? JSON.parse(old) : {};
    const rec = {
      name: String(b.name || 'Өсімдік').slice(0, 40), disease: String(b.disease || '').slice(0, 80),
      plan, tz: Math.max(-720, Math.min(840, +b.tz || 0)), lang: b.lang === 'ru' ? 'ru' : 'kk', chat: prev.chat || null
    };
    await cmd('SET', key, JSON.stringify(rec), 'EX', 60 * 60 * 24 * 60);
    res.status(200).json({ ok: true, linked: !!rec.chat });
  } catch (e) { console.error(e); res.status(500).json({ error: 'storage_error' }); }
};
