// GET  /api/feedback -> { ok, bad, agree, dis, samples }
// POST /api/feedback
//   { v: "ok" | "bad" }                       — ЖИ дұрыс/қате бағасы
//   { v: "agree" | "dis" }                    — ЖИ мен CNN нәтижесі сәйкес/сәйкес емес
//   { v: "fix", correct, predicted, img? }    — «Қате» + дұрыс жауап (модельді қайта үйретуге)
// Хранение: Upstash Redis. Если его нет — сайт работает, просто ничего не сохраняется.
const { cmd, enabled } = require('./_redis');

async function counts() {
  const [ok, bad, agree, dis, n] = await cmd('MGET', 'cyberpak:ok', 'cyberpak:bad', 'cyberpak:agree', 'cyberpak:dis', 'cyberpak:fix');
  return { ok: +ok || 0, bad: +bad || 0, agree: +agree || 0, dis: +dis || 0, samples: +n || 0 };
}

module.exports = async (req, res) => {
  if (!enabled()) {
    if (req.method === 'POST') return res.status(503).json({ error: 'no_storage' });
    return res.status(200).json({ ok: 0, bad: 0, agree: 0, dis: 0, samples: 0 });
  }
  try {
    if (req.method === 'POST') {
      const b = req.body || {};
      if (['ok', 'bad', 'agree', 'dis'].includes(b.v)) await cmd('INCR', `cyberpak:${b.v}`);
      else if (b.v === 'fix') {
        const correct = String(b.correct || '').trim().slice(0, 80);
        if (!correct) return res.status(400).json({ error: 'no_answer' });
        let img = typeof b.img === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(b.img) && b.img.length < 90000 ? b.img : '';
        const item = { t: Date.now(), correct, predicted: String(b.predicted || '').slice(0, 80), img };
        await cmd('LPUSH', 'cyberpak:samples', JSON.stringify(item));
        await cmd('LTRIM', 'cyberpak:samples', 0, 299);
        await cmd('INCR', 'cyberpak:fix');
      } else return res.status(400).json({ error: 'bad_vote' });
    }
    res.status(200).json(await counts());
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'storage_error' });
  }
};
