// GET /api/stats -> { enabled, bot, total, web, telegram, ok, bad, agree, dis, samples, top:[{name,count}], cities:[{name,count,top}] }
const { cmd, enabled } = require('./_redis');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60');
  const bot = (process.env.TELEGRAM_BOT_USERNAME || '').replace(/^@/, '').replace(/[^A-Za-z0-9_]/g, '');
  if (!enabled()) return res.status(200).json({ enabled: false, bot });
  try {
    const [total, web, tg, ok, bad, agree, dis, samples] = await cmd('MGET', 'cyberpak:total', 'cyberpak:src:web', 'cyberpak:src:telegram', 'cyberpak:ok', 'cyberpak:bad', 'cyberpak:agree', 'cyberpak:dis', 'cyberpak:fix');
    const pairs = z => { const o = []; for (let i = 0; i < (z || []).length; i += 2) o.push({ name: z[i], count: +z[i + 1] || 0 }); return o; };
    const top = pairs(await cmd('ZREVRANGE', 'cyberpak:diseases', 0, 5, 'WITHSCORES'));
    const cities = pairs(await cmd('ZREVRANGE', 'cyberpak:cities', 0, 18, 'WITHSCORES'));
    for (const c of cities) {
      const z = await cmd('ZREVRANGE', `cyberpak:city:${c.name}`, 0, 0, 'WITHSCORES');
      c.top = z && z[0] ? z[0] : '';
    }
    res.status(200).json({ enabled: true, bot, total: +total || 0, web: +web || 0, telegram: +tg || 0, ok: +ok || 0, bad: +bad || 0, agree: +agree || 0, dis: +dis || 0, samples: +samples || 0, top, cities });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'storage_error' });
  }
};
