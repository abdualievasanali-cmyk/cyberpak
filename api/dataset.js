// GET /api/dataset?key=<DATASET_KEY> -> пайдаланушылар түзеткен мысалдар (CNN-ді қайта үйрету үшін)
// DATASET_KEY — Vercel-де өзіңіз ойлап тапқан құпия сөз. Онсыз бұл адрес жабық.
const { cmd, enabled } = require('./_redis');

module.exports = async (req, res) => {
  const key = process.env.DATASET_KEY;
  if (!key || req.query.key !== key) return res.status(401).json({ error: 'unauthorized' });
  if (!enabled()) return res.status(200).json({ samples: [] });
  try {
    const list = await cmd('LRANGE', 'cyberpak:samples', 0, 299) || [];
    const samples = list.map(x => { try { return JSON.parse(x) } catch (e) { return null } }).filter(Boolean);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ count: samples.length, samples });
  } catch (e) { res.status(500).json({ error: 'storage_error' }); }
};
