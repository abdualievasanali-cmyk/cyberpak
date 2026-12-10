// POST /api/analyze  { images: ["<base64 jpeg>", ...до 3], lang: "kk"|"ru" }  ->  JSON диагноза
// (старый формат { image: "<base64>" } тоже работает)
const { analyzePrompt, ask, parseJson, fail } = require('./_ai');
const { recordAnalysis } = require('./_redis');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const b = req.body || {};
  let images = Array.isArray(b.images) ? b.images : (b.image ? [b.image] : []);
  images = images.filter(x => typeof x === 'string' && x.length > 100).slice(0, 3);
  const total = images.reduce((a, x) => a + x.length, 0);
  if (!images.length || total > 4_200_000) return res.status(400).json({ error: 'bad_image' });
  const lang = b.lang === 'ru' ? 'ru' : 'kk';
  try {
    const text = await ask({
      system: analyzePrompt(lang, images.length),
      messages: [{ role: 'user', content: lang === 'ru' ? 'Проанализируй и верни только JSON.' : 'Талда және тек JSON қайтар.' }],
      images,
      json: true
    });
    const d = parseJson(text);
    await recordAnalysis(d, 'web');
    res.status(200).json(d);
  } catch (e) { fail(res, e); }
};
