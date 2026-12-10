// GET /api/stats -> { enabled, total, web, telegram, ok, bad, top:[{name,count}] }
const { cmd, enabled } = require('./_redis');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60');
  const bot = (process.env.TELEGRAM_BOT_USERNAME || '').replace(/^@/, '').replace(/[^A-Za-z0-9_]/g, '');
  if (!enabled()) return res.status(200).json({ enabled: false, bot });
  try {
    const [total, web, tg, ok, bad] = await cmd('MGET', 'cyberpak:total', 'cyberpak:src:web', 'cyberpak:src:telegram', 'cyberpak:ok', 'cyberpak:bad');
    const z = await cmd('ZREVRANGE', 'cyberpak:diseases', 0, 5, 'WITHSCORES') || [];
    const top = [];
    for (let i = 0; i < z.length; i += 2) top.push({ name: z[i], count: +z[i + 1] || 0 });
    res.status(200).json({ enabled: true, bot, total: +total || 0, web: +web || 0, telegram: +tg || 0, ok: +ok || 0, bad: +bad || 0, top });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'storage_error' });
  }
};
