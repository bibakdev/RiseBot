// src/index.js
import { Telegraf } from 'telegraf';
import express from 'express';
import { BOT_TOKEN } from './config.js';
import { initCronJobs } from './scheduler.js';
import { setupHandlers } from './handlers.js';
import { connectDB } from './db.js';
import { seedDefaultMessages } from './utils.js'; // ✅ ایمپورت تابع سید

// راه‌اندازی ربات و سرور
const bot = new Telegraf(BOT_TOKEN);
const app = express();

// این متغیرها را Render خودش مقداردهی می‌کند
const PORT = process.env.PORT || 3000;
const RENDER_EXTERNAL_URL = process.env.RENDER_EXTERNAL_URL;

(async () => {
  // 1. اتصال به دیتابیس
  await connectDB();

  // ✅ 2. افزودن جملات پیش‌فرض (اگر دیتابیس خالی باشد)
  // حتما باید await داشته باشد تا قبل از روشن شدن ربات انجام شود
  await seedDefaultMessages();

  // 3. تنظیم هندلرها و کرون جاب‌ها
  setupHandlers(bot);
  initCronJobs(bot);

  // 4. انتخاب روش اجرا بر اساس محیط (Render یا سیستم شخصی)
  if (RENDER_EXTERNAL_URL) {
    // ==========================================
    // 🌍 حالت Webhook (مخصوص Render)
    // ==========================================
    console.log('🚀 Starting in Webhook Mode (Render)...');

    // استفاده از توکن به عنوان مسیر مخفی برای امنیت بیشتر
    const secretPath = `/telegraf/${bot.secretPathComponent()}`;
    const webhookUrl = `${RENDER_EXTERNAL_URL}${secretPath}`;

    // تنظیم وب‌هوک در تلگرام
    await bot.telegram.setWebhook(webhookUrl);
    console.log(`🔗 Webhook set to: ${webhookUrl}`);

    // هدایت درخواست‌های تلگرام به ربات از طریق اکسپرس
    app.use(bot.webhookCallback(secretPath));

    // روت اصلی برای چک کردن زنده بودن سرور (Health Check)
    app.get('/', (req, res) => {
      res.send('✅ Robot is running via Webhook! Database is connected.');
    });

    // روشن کردن سرور اکسپرس
    app.listen(PORT, () => {
      console.log(`📡 Server listening on port ${PORT}`);
    });
  } else {
    // ==========================================
    // 💻 حالت Polling (مخصوص تست روی سیستم خودتان)
    // ==========================================
    console.log('💻 Starting in Polling Mode (Localhost)...');

    // حذف وب‌هوک قبلی برای کارکرد صحیح Polling
    await bot.telegram.deleteWebhook();

    bot.launch().then(() => console.log('🤖 Bot started locally!'));
  }
})();

// مدیریت بسته شدن امن برنامه (Graceful Shutdown)
const stopBot = (signal) => {
  console.log(`🛑 Stopping bot (${signal})...`);
  if (!RENDER_EXTERNAL_URL) {
    bot.stop(signal);
  }
  process.exit(0);
};

process.once('SIGINT', () => stopBot('SIGINT'));
process.once('SIGTERM', () => stopBot('SIGTERM'));
