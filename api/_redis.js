// Upstash Redis через REST (без библиотек). Если переменных нет — функции тихо ничего не делают.
const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const enabled = () => !!(URL_ && TOKEN);

// Карта үшін рұқсат етілген қалалар (сайттағы тізіммен бірдей)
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
      }
    }
  } catch (e) { console.error('stats', e.message); }
}

module.exports = { cmd, enabled, recordAnalysis, CITIES };
