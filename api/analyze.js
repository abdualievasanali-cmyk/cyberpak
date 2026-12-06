// POST /api/analyze  { image: "<base64 jpeg>" }  ->  JSON диагноза
const { ANALYZE_PROMPT, ask, parseJson, fail } = require('./_ai');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const image = req.body && req.body.image;
  if (typeof image !== 'string' || image.length < 100 || image.length > 4_000_000) {
    return res.status(400).json({ error: 'bad_image' });
  }
  try {
    const text = await ask({
      system: ANALYZE_PROMPT,
      messages: [{ role: 'user', content: 'Осы жапырақты талда және тек JSON қайтар.' }],
      image,
      json: true
    });
    res.status(200).json(parseJson(text));
  } catch (e) { fail(res, e); }
};
