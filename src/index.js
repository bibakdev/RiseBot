import { Telegraf } from 'telegraf';
import express from 'express';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { BOT_TOKEN } from './config/config.js';
import { connectDB } from './database/connection.js';
import { seedDefaultMessages } from './services/messageService.js';
import { setupAllHandlers } from './handlers/index.js';
import { initCronJobs } from './jobs/scheduler.js';

const RENDER_EXTERNAL_URL = process.env.RENDER_EXTERNAL_URL;
const isProduction = !!RENDER_EXTERNAL_URL;

let botConfig = {};

// اگر روی سرور نبودیم (لوکال بودیم)، از پراکسی استفاده کن
if (!isProduction) {
  // پورت فیلترشکن خود را اینجا ست کنید
  const PROXY_PORT = 20801;
  const proxyAgent = new HttpsProxyAgent(`http://127.0.0.1:${PROXY_PORT}`);
  botConfig = { telegram: { agent: proxyAgent } };
  console.log(`🛡️ Running locally with Proxy on port ${PROXY_PORT}`);
} else {
  console.log('🚀 Running in Production (No Proxy needed)');
}

const bot = new Telegraf(BOT_TOKEN, botConfig);

const app = express();
const PORT = process.env.PORT || 3000;

(async () => {
  await connectDB();
  await seedDefaultMessages();

  setupAllHandlers(bot);
  initCronJobs(bot);

  if (isProduction) {
    // منطق وب‌هوک (مخصوص سرور)
    const secretPath = `/telegraf/${bot.secretPathComponent()}`;
    await bot.telegram.setWebhook(`${RENDER_EXTERNAL_URL}${secretPath}`);
    app.use(bot.webhookCallback(secretPath));
    app.get('/', (req, res) => res.send('✅ Robot is running via Webhook!'));

    // نکته مهم: پورت اکسپرس باید حتما لیسن شود
    app.listen(PORT, () => console.log(`📡 Server on port ${PORT}`));
  } else {
    // منطق پولینگ (مخصوص لوکال)
    await bot.telegram.deleteWebhook();
    bot
      .launch()
      .then(() => console.log('🤖 Bot started locally with Long Polling!'));
  }
})();

// Graceful Shutdown
const stopBot = (signal) => {
  console.log(`🛑 Stopping bot (${signal})...`);
  if (!RENDER_EXTERNAL_URL) bot.stop(signal);
  process.exit(0);
};
process.once('SIGINT', () => stopBot('SIGINT'));
process.once('SIGTERM', () => stopBot('SIGTERM'));
