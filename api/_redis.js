// Upstash Redis через REST (без библиотек). Если переменных нет — функции тихо ничего не делают.
const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const enabled = () => !!(URL_ && TOKEN);

// Карта үшін рұқсат етілген қалалар (сайттағы тізіммен бірдей)
// Координаттар — ауа райы қаупі үшін
const COORDS = { 'Алматы': [43.24, 76.89], 'Астана': [51.17, 71.45], 'Шымкент': [42.32, 69.59], 'Қарағанды': [49.81, 73.09], 'Ақтөбе': [50.28, 57.17], 'Тараз': [42.9, 71.37], 'Павлодар': [52.29, 76.97], 'Өскемен': [49.95, 82.61], 'Семей': [50.41, 80.23], 'Атырау': [47.1, 51.92], 'Қостанай': [53.21, 63.62], 'Қызылорда': [44.85, 65.51], 'Орал': [51.23, 51.37], 'Петропавл': [54.87, 69.15], 'Түркістан': [43.3, 68.25], 'Талдықорған': [45.02, 78.37], 'Көкшетау': [53.28, 69.39], 'Ақтау': [43.65, 51.2], 'Жезқазған': [47.8, 67.71] };
const CITIES = ['Алматы', 'Астана', 'Шымкент', 'Қарағанды', 'Ақтөбе', 'Тараз', 'Павлодар', 'Өскемен', 'Семей', 'Атырау', 'Қостанай', 'Қызылорда', 'Орал', 'Петропавл', 'Түркістан', 'Талдықорған', 'Көкшетау', 'Ақтау', 'Жезқазған'];

async function cmd(...args) {
  if (!enabled()) return null;
  const r = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args)
  });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error || 'redis');
  return j.result;
}

// Записать результат анализа в статистику (ошибки не ломают анализ)
async function recordAnalysis(d, source = 'web', city = '') {
  if (!enabled()) return;
  try {
    await cmd('INCR', 'cyberpak:total');
    await cmd('INCR', `cyberpak:src:${source}`);
    if (d && d.valid !== false) {
      const name = String(d.healthy ? 'Сау' : (d.disease || 'Белгісіз')).slice(0, 60).trim();
      await cmd('ZINCRBY', 'cyberpak:diseases', 1, name);
      if (CITIES.includes(city)) {
        await cmd('ZINCRBY', 'cyberpak:cities', 1, city);
        await cmd('ZINCRBY', `cyberpak:city:${city}`, 1, name);
        const day = `cyberpak:cityday:${city}:${new Date().toISOString().slice(0, 10)}`;
        await cmd('ZINCRBY', day, 1, name);
        await cmd('EXPIRE', day, 60 * 60 * 24 * 9);
      }
    }
  } catch (e) { console.error('stats', e.message); }
}

// Соңғы 7 күндегі қала бойынша аурулар: [{name, count}] (Сау қосылмайды)
async function cityWeek(city) {
  const sum = {};
  for (let i = 0; i < 7; i++) {
    const d = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10);
    const z = await cmd('ZRANGE', `cyberpak:cityday:${city}:${d}`, 0, -1, 'WITHSCORES') || [];
    for (let k = 0; k < z.length; k += 2) if (z[k] !== 'Сау' && z[k] !== 'Белгісіз') sum[z[k]] = (sum[z[k]] || 0) + (+z[k + 1] || 0);
  }
  return Object.entries(sum).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
}

module.exports = { cmd, enabled, recordAnalysis, cityWeek, CITIES, COORDS };
