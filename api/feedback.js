// GET  /api/feedback          -> { ok, bad }
// POST /api/feedback { v: "ok" | "bad" } -> { ok, bad }
// Хранение: Upstash Redis (бесплатно), переменные UPSTASH_REDIS_REST_URL и UPSTASH_REDIS_REST_TOKEN.
// Если их нет — статистика просто не сохраняется (сайт работает и без неё).

const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

async function redis(cmd) {
  const r = await fetch(`${URL_}/${cmd}`, { headers: { Authorization: `Bearer ${TOKEN}` } });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || 'redis');
  return j.result;
}

module.exports = async (req, res) => {
  if (!URL_ || !TOKEN) {
    if (req.method === 'POST') return res.status(503).json({ error: 'no_storage' });
    return res.status(200).json({ ok: 0, bad: 0 });
  }
  try {
    if (req.method === 'POST') {
      const v = req.body && req.body.v;
      if (v !== 'ok' && v !== 'bad') return res.status(400).json({ error: 'bad_vote' });
      await redis(`incr/cyberpak:${v}`);
    }
    const [ok, bad] = await redis('mget/cyberpak:ok/cyberpak:bad');
    res.status(200).json({ ok: +ok || 0, bad: +bad || 0 });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'storage_error' });
  }
};
