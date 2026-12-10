// POST /api/chat  { messages: [{role, content}], context?: "<JSON диагноза>" }  ->  { text }
const { chatPrompt, ask, fail } = require('./_ai');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const b = req.body || {};
  let messages = Array.isArray(b.messages) ? b.messages : [];
  messages = messages
    .filter(m => m && typeof m.content === 'string' && m.content.trim())
    .map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content.slice(0, 1500) }))
    .slice(-11);
  while (messages.length && messages[0].role !== 'user') messages.shift();
  if (!messages.length || messages[messages.length - 1].role !== 'user') {
    return res.status(400).json({ error: 'bad_messages' });
  }
  const context = typeof b.context === 'string' ? b.context.slice(0, 3000) : '';
  const lang = b.lang === 'ru' ? 'ru' : 'kk';
  const system = chatPrompt(lang) + (context ? '\nКонтекст (JSON): ' + context : '');
  try {
    const text = await ask({ system, messages });
    res.status(200).json({ text: text.trim() });
  } catch (e) { fail(res, e); }
};
