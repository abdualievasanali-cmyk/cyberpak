// Общий модуль: обращение к ИИ (Gemini или Claude API).
// Провайдер выбирается переменной окружения AI_PROVIDER = "gemini" (по умолчанию) или "claude".

const LANG_RULE = {
  kk: 'Барлық мәтін қазақ тілінде, қысқа және түсінікті болсын.',
  ru: 'Весь текст на русском языке, коротко и понятно.'
};

function analyzePrompt(lang = 'kk', n = 1) {
  return `Сен агроном-фитопатолог ассистентісің. Пайдаланушы бір өсімдіктің ${n > 1 ? n + ' фотосын (әртүрлі бұрыштан)' : 'жапырақ фотосын'} жібереді. ${n > 1 ? 'Барлық суретті бірге қарап, бір диагноз қой.' : ''} Тек JSON қайтар, басқа мәтін жазба. Формат:
{"valid":true/false,"plant":"өсімдік түрі","disease":"ауру немесе зиянкес атауы, сау болса Сау","healthy":true/false,"confidence":0-100,"symptoms":["көрінетін белгілер"],"treatment":["емдеу кеңестері"],"prevention":["алдын алу кеңестері"],"question":"сенімділік 70-тен төмен болса — диагнозды нақтылауға көмектесетін бір қысқа сұрақ немесе қандай фото қажеті, әйтпесе бос жол","message":"valid=false болса қысқаша себебі"}
Ереже: сурет анық болмаса немесе өсімдік көрінбесе, valid=false қой және қайта түсіруді ұсын. Нақты диагнозға сенімсіз болсаң, confidence-ті төмен қой. Әр тізімде 3–6 пункт. ${LANG_RULE[lang] || LANG_RULE.kk}`;
}

function chatPrompt(lang = 'kk') {
  const l = lang === 'ru' ? 'Отвечай на русском языке (если пользователь пишет по-казахски — на казахском).' : 'Қазақ тілінде жауап бер (пайдаланушы орысша жазса, орысша).';
  return `Сен LeafDoc — өсімдік аурулары мен күтімі бойынша ЖИ көмекшісісің. ${l} Жауап қысқа (3–6 сөйлем), практикалық болсын, Markdown белгілерін қолданба. Химиялық препараттар туралы айтсаң, қауіпсіздік шараларын ескерт. Өсімдікке қатысы жоқ сұрақтарға сыпайы түрде өсімдік тақырыбына қайтар. Сенімсіз болсаң, агрономға жүгінуді ұсын.`;
}

// Фотосыз талдау: пайдаланушы белгілерді сөзбен сипаттайды
function textPrompt(lang = 'kk') {
  return `Сен агроном-фитопатолог ассистентісің. Пайдаланушы фото жібермеді, тек өсімдік пен белгілерді сөзбен сипаттады. Сипаттама бойынша ең ықтимал ауруды анықта. Тек JSON қайтар, басқа мәтін жазба. Формат:
{"valid":true/false,"plant":"өсімдік түрі (белгісіз болса Белгісіз)","disease":"ең ықтимал ауру немесе зиянкес, сау болса Сау","healthy":true/false,"confidence":0-70,"alternatives":["тағы 1–2 мүмкін ауру"],"symptoms":["сипаттамадағы белгілер"],"treatment":["емдеу кеңестері"],"prevention":["алдын алу кеңестері"],"question":"диагнозды нақтылау үшін бір қысқа сұрақ","message":"valid=false болса қысқаша себебі"}
Ереже: фото жоқ болғандықтан confidence 70-тен аспасын. Сипаттама өсімдікке қатысты болмаса немесе тым аз болса, valid=false қой. Әр тізімде 3–5 пункт. ${LANG_RULE[lang] || LANG_RULE.kk}`;
}
// Совместимость со старым кодом
const ANALYZE_PROMPT = analyzePrompt('kk');
const CHAT_PROMPT = chatPrompt('kk');

const provider = () => (process.env.AI_PROVIDER || 'gemini').toLowerCase();
const asList = (image, images) => (Array.isArray(images) ? images : image ? [image] : []).slice(0, 3);

async function callGemini({ system, messages, image, images, json }) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY не задан');
  const model = process.env.GEMINI_MODEL || 'gemini-flash-latest';
  const imgs = asList(image, images);
  const contents = messages.map((m, i) => {
    const parts = [{ text: m.content }];
    if (i === messages.length - 1) imgs.forEach(d => parts.push({ inline_data: { mime_type: 'image/jpeg', data: d } }));
    return { role: m.role === 'assistant' ? 'model' : 'user', parts };
  });
  const body = { contents, systemInstruction: { parts: [{ text: system }] }, generationConfig: { temperature: 0.3, maxOutputTokens: 2048 } };
  if (json) body.generationConfig.responseMimeType = 'application/json';
  // Ойлау (thinking) режимін өшіреміз — жауап әлдеқайда жылдам келеді
  const fast = JSON.parse(JSON.stringify(body));
  fast.generationConfig.thinkingConfig = { thinkingBudget: 0 };
  const send = b => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(b)
  });
  let r = await send(fast);
  if (r.status === 400) r = await send(body); // модель бұл баптауды қолдамаса — әдеттегі сұраныс
  const j = await r.json();
  if (!r.ok) throw Object.assign(new Error(j.error?.message || 'Gemini error'), { status: r.status });
  return (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
}

async function callClaude({ system, messages, image, images }) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error('ANTHROPIC_API_KEY не задан');
  const model = process.env.CLAUDE_MODEL || 'claude-sonnet-5-5';
  const imgs = asList(image, images);
  const msgs = messages.map((m, i) => {
    if (imgs.length && i === messages.length - 1) {
      return { role: 'user', content: [
        ...imgs.map(d => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: d } })),
        { type: 'text', text: m.content }
      ] };
    }
    return { role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content };
  });
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model, max_tokens: 1500, system, messages: msgs })
  });
  const j = await r.json();
  if (!r.ok) throw Object.assign(new Error(j.error?.message || 'Claude error'), { status: r.status });
  return (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
}

function ask(opts) {
  return provider() === 'claude' ? callClaude(opts) : callGemini(opts);
}

function parseJson(text) {
  const m = String(text).match(/\{[\s\S]*\}/);
  if (!m) throw new Error('ИИ вернул не JSON');
  return JSON.parse(m[0]);
}

function fail(res, e) {
  console.error(e);
  const code = e.status === 429 ? 429 : 500;
  res.status(code).json({ error: code === 429 ? 'rate_limited' : 'ai_error' });
}

module.exports = { ANALYZE_PROMPT, CHAT_PROMPT, analyzePrompt, textPrompt, chatPrompt, ask, parseJson, fail };
