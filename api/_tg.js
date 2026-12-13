// Telegram Bot API шақыру (бот пен cron үшін ортақ)
const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
async function tg(method, body) {
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return r.json();
}
module.exports = { tg };
