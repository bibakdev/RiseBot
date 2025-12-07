import cron from 'node-cron';
import { Markup } from 'telegraf';
import {
  GROUP_CHAT_ID,
  TOPIC_ID,
  TIMEZONE,
  CHALLENGE_START_HOUR,
  CHALLENGE_END_HOUR
} from './config.js';
import { getTodaysRanking } from './utils.js';

// متغیرهای حافظه (State) برای نگهداری آیدی پیام‌ها
let startMessageId = null;
let endMessageId = null;

export function initCronJobs(bot) {
  // --- 1. زمان‌بندی شروع چالش (مثلا 04:00) ---
  cron.schedule(
    CHALLENGE_START_HOUR,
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
    CHALLENGE_END_HOUR,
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

        // ++++++ بخش جدید: تولید و ارسال رتبه‌بندی ++++++
        const rankings = await getTodaysRanking();

        const dateHeader = new Intl.DateTimeFormat('fa-IR', {
          timeZone: TIMEZONE,
          weekday: 'long', // مثل: یکشنبه
          day: 'numeric', // مثل: ۱۷
          month: 'long' // مثل: آذر
        }).format(new Date());

        let rankingText = '';
        if (rankings.length === 0) {
          rankingText = `😔 امروز (${dateHeader}) هیچکس در چالش شرکت نکرد!`;
        } else {
          rankingText = `🏆 **رتبه‌بندی سحرخیزان امروز ${dateHeader}:**\n\n`;

          rankings.forEach((record, index) => {
            // استخراج ساعت از تاریخ فرمت شده (قسمت دوم رشته)
            // فرمت ذخیره شده شما: "۱۴۰۳/۰۹/۱۷, ۰۷:۳۰:۰۰"
            // ما قسمت بعد از ویرگول را می‌خواهیم
            let timeDisplay = record.formattedDate.split(',')[1] || 'نامشخص';

            // مدال‌ها برای نفرات اول تا سوم
            let medal = '▫️';
            if (index === 0) medal = '🥇';
            if (index === 1) medal = '🥈';
            if (index === 2) medal = '🥉';

            rankingText += `${medal} ${index + 1}. ${
              record.name
            } ⏰ ${timeDisplay.trim()}\n`;
          });
        }

        // ارسال لیست رتبه‌بندی
        await bot.telegram.sendMessage(GROUP_CHAT_ID, rankingText, {
          message_thread_id: TOPIC_ID,
          parse_mode: 'Markdown' // برای بولد شدن متن‌ها
        });
        // +++++++++++++++++++++++++++++++++++++++++++++++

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
