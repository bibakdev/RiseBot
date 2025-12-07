import { Telegraf } from 'telegraf';
import { BOT_TOKEN } from './config.js';
import { initCronJobs } from './scheduler.js';
import { setupHandlers } from './handlers.js';

// 1. ساخت ربات
const bot = new Telegraf(BOT_TOKEN);

// 2. راه‌اندازی هندلرها (دکمه و دستورات)
setupHandlers(bot);

// 3. راه‌اندازی کرون‌جاب‌ها (زمان‌بندی)
initCronJobs(bot);

// 4. روشن کردن ربات
bot
  .launch()
  .then(() => {
    console.log('🚀 ربات ماژولار روشن شد و آماده به کار است!');
  })
  .catch((err) => {
    console.error('❌ خطا در اتصال ربات:', err);
  });

// مدیریت بسته شدن برنامه
process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
