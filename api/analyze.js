// POST /api/analyze
//   { images: ["<base64 jpeg>", ...до 3], lang, city }  -> диагноз по фото
//   { text: "описание симптомов", lang, city }          -> диагноз без фото (по описанию)
const { analyzePrompt, textPrompt, ask, parseJson, fail } = require('./_ai');
const { recordAnalysis } = require('./_redis');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const b = req.body || {};
  const lang = b.lang === 'ru' ? 'ru' : 'kk';
  const city = typeof b.city === 'string' ? b.city.slice(0, 40) : '';
  let images = Array.isArray(b.images) ? b.images : (b.image ? [b.image] : []);
  images = images.filter(x => typeof x === 'string' && x.length > 100).slice(0, 3);
  const text = typeof b.text === 'string' ? b.text.trim().slice(0, 800) : '';
  try {
    let d;
    if (images.length) {
      const total = images.reduce((a, x) => a + x.length, 0);
      if (total > 4_200_000) return res.status(400).json({ error: 'bad_image' });
      d = parseJson(await ask({
        system: analyzePrompt(lang, images.length),
        messages: [{ role: 'user', content: lang === 'ru' ? 'Проанализируй и верни только JSON.' : 'Талда және тек JSON қайтар.' }],
        images, json: true
      }));
      d.mode = 'photo';
    } else if (text.length >= 8) {
      d = parseJson(await ask({ system: textPrompt(lang), messages: [{ role: 'user', content: text }], json: true }));
      d.mode = 'text';
      d.confidence = Math.min(70, Math.round(+d.confidence || 0));
    } else return res.status(400).json({ error: 'bad_input' });
    await recordAnalysis(d, 'web', city);
    res.status(200).json(d);
  } catch (e) { fail(res, e); }
};
