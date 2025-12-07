import cron from 'node-cron';
import { Markup } from 'telegraf';
import { GROUP_CHAT_ID, TOPIC_ID, TIMEZONE } from './config.js';

// متغیرهای حافظه (State) برای نگهداری آیدی پیام‌ها
let startMessageId = null;
let endMessageId = null;

export function initCronJobs(bot) {
  // --- 1. زمان‌بندی شروع چالش (مثلا 04:00) ---
  cron.schedule(
    '33 20 * * *',
    async () => {
      try {
        console.log('🔄 نوبت شروع چالش رسید...');

        // حذف پیام پایان قبلی
        if (endMessageId) {
          try {
            await bot.telegram.deleteMessage(GROUP_CHAT_ID, endMessageId);
            console.log('🗑️ پیام "پایان چالش" قبلی پاک شد.');
          } catch (e) {
            console.log('⚠️ حذف پیام پایان ناموفق بود.');
          }
          endMessageId = null;
        }

        // ارسال پیام شروع
        const sentMessage = await bot.telegram.sendMessage(
          GROUP_CHAT_ID,
          '☀️ صبح بخیر! چالش بیداری شروع شد.\n(زمان شروع و پایان چالش از 4 صبح تا 8 صبح)\nروی دکمه زیر بزن:',
          {
            message_thread_id: TOPIC_ID,
            ...Markup.inlineKeyboard([
              Markup.button.callback('✅ من بیدارم', 'im_awake')
            ])
          }
        );

        startMessageId = sentMessage.message_id;
        console.log(`✅ پیام شروع ارسال شد. ID: ${startMessageId}`);
      } catch (error) {
        console.log('❌ خطا در شروع چالش:', error.message);
      }
    },
    { timezone: TIMEZONE }
  );

  // --- 2. زمان‌بندی پایان چالش (مثلا 08:00) ---
  cron.schedule(
    '34 20 * * *',
    async () => {
      try {
        console.log('🛑 نوبت پایان چالش رسید...');

        // حذف پیام شروع
        if (startMessageId) {
          try {
            await bot.telegram.deleteMessage(GROUP_CHAT_ID, startMessageId);
            console.log('🗑️ پیام "شروع چالش" پاک شد.');
          } catch (e) {
            console.log('⚠️ حذف پیام شروع ناموفق بود.');
          }
          startMessageId = null;
        }

        // ارسال پیام پایان
        const sentMessage = await bot.telegram.sendMessage(
          GROUP_CHAT_ID,
          '⛔️ زمان چالش بیداری امروز تمام شد! (4 صبح چالش شروع میشه منتظر باش ♥)',
          { message_thread_id: TOPIC_ID }
        );

        endMessageId = sentMessage.message_id;
        console.log(`✅ پیام پایان ارسال شد. ID: ${endMessageId}`);
      } catch (error) {
        console.log('❌ خطا در پایان چالش:', error.message);
      }
    },
    { timezone: TIMEZONE }
  );
}
