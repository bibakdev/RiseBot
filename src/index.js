import { Telegraf } from 'telegraf';
import express from 'express'; // اضافه شد
import { BOT_TOKEN } from './config.js';
import { initCronJobs } from './scheduler.js';
import { setupHandlers } from './handlers.js';
import { connectDB } from './db.js';

// --- بخش جدید برای Render ---
const app = express();
const PORT = process.env.PORT || 3000;

app.get('/', (req, res) => {
  res.send('ربات بیدار است!');
});

app.listen(PORT, () => {
  console.log(`سرور روی پورت ${PORT} روشن شد.`);
});
// ---------------------------

const bot = new Telegraf(BOT_TOKEN);
(async () => {
  // الف) اتصال به دیتابیس
  await connectDB();

  // ب) راه‌اندازی ربات
  setupHandlers(bot);
  initCronJobs(bot);

  bot.launch().then(() => console.log('🚀 ربات متصل شد'));
})();

// هندل کردن بستن برنامه
process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
