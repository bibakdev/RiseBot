import { Telegraf } from 'telegraf';
import express from 'express';
import { BOT_TOKEN } from './config/config.js';
import { connectDB } from './database/connection.js';
import { seedDefaultMessages } from './services/messageService.js';
import { setupAllHandlers } from './handlers/index.js';
import { initCronJobs } from './jobs/scheduler.js';

const bot = new Telegraf(BOT_TOKEN);
const app = express();
const PORT = process.env.PORT || 3000;
const RENDER_EXTERNAL_URL = process.env.RENDER_EXTERNAL_URL;

(async () => {
  await connectDB();
  await seedDefaultMessages();

  setupAllHandlers(bot);
  initCronJobs(bot);

  if (RENDER_EXTERNAL_URL) {
    // Webhook Logic
    const secretPath = `/telegraf/${bot.secretPathComponent()}`;
    await bot.telegram.setWebhook(`${RENDER_EXTERNAL_URL}${secretPath}`);
    app.use(bot.webhookCallback(secretPath));
    app.get('/', (req, res) => res.send('✅ Robot is running via Webhook!'));
    app.listen(PORT, () => console.log(`📡 Server on port ${PORT}`));
  } else {
    // Polling Logic
    await bot.telegram.deleteWebhook();
    bot.launch().then(() => console.log('🤖 Bot started locally!'));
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
