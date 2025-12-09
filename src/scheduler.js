// scheduler.js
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
import { StateModel } from './db.js'; // مدل ذخیره وضعیت در دیتابیس

// --- توابع کمکی برای مدیریت وضعیت در دیتابیس ---

// 1. ذخیره یا آپدیت آیدی پیام
async function saveMsgId(key, msgId) {
  try {
    await StateModel.findOneAndUpdate(
      { key: key },
      { value: msgId },
      { upsert: true, new: true } // اگر نبود بساز، اگر بود آپدیت کن
    );
  } catch (error) {
    console.error(`❌ خطا در ذخیره وضعیت (${key}):`, error);
  }
}

// 2. دریافت آیدی پیام
async function getMsgId(key) {
  try {
    const record = await StateModel.findOne({ key: key });
    return record ? record.value : null;
  } catch (error) {
    console.error(`❌ خطا در خواندن وضعیت (${key}):`, error);
    return null;
  }
}

// 3. حذف آیدی پیام از دیتابیس (بعد از پاک کردن پیام از تلگرام)
async function deleteMsgId(key) {
  try {
    await StateModel.deleteOne({ key: key });
  } catch (error) {
    console.error(`❌ خطا در حذف وضعیت (${key}):`, error);
  }
}

// --------------------------------------------------

export function initCronJobs(bot) {
  // --- 1. زمان‌بندی شروع چالش ---
  cron.schedule(
    CHALLENGE_START_HOUR,
    async () => {
      try {
        console.log('🔄 نوبت شروع چالش رسید...');

        // الف) تلاش برای پاک کردن پیام "پایان چالش" قبلی
        // ابتدا آیدی را از دیتابیس می‌خوانیم
        const endMessageId = await getMsgId('end_msg_id');

        if (endMessageId) {
          try {
            await bot.telegram.deleteMessage(GROUP_CHAT_ID, endMessageId);
            console.log('🗑️ پیام "پایان چالش" قبلی پاک شد.');
            // اگر موفق بود، از دیتابیس هم پاک می‌کنیم
            await deleteMsgId('end_msg_id');
          } catch (e) {
            console.log('⚠️ حذف پیام پایان ناموفق بود (شاید دستی پاک شده).');
          }
        }

        // ب) ارسال پیام جدید "شروع چالش"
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

        // ج) ذخیره آیدی پیام جدید در دیتابیس (برای پاک کردن در آینده)
        await saveMsgId('start_msg_id', sentMessage.message_id);

        console.log(`✅ پیام شروع ارسال شد. ID: ${sentMessage.message_id}`);
      } catch (error) {
        console.log('❌ خطا در شروع چالش:', error.message);
      }
    },
    { timezone: TIMEZONE }
  );

  // --- 2. زمان‌بندی پایان چالش ---
  cron.schedule(
    CHALLENGE_END_HOUR,
    async () => {
      try {
        console.log('🛑 نوبت پایان چالش رسید...');

        // الف) تلاش برای پاک کردن پیام "شروع چالش"
        // خواندن آیدی از دیتابیس
        const startMessageId = await getMsgId('start_msg_id');

        if (startMessageId) {
          try {
            await bot.telegram.deleteMessage(GROUP_CHAT_ID, startMessageId);
            console.log('🗑️ پیام "شروع چالش" پاک شد.');
            // حذف از دیتابیس
            await deleteMsgId('start_msg_id');
          } catch (e) {
            console.log('⚠️ حذف پیام شروع ناموفق بود.');
          }
        }

        // ب) تولید و ارسال رتبه‌بندی
        const rankings = await getTodaysRanking();

        const dateHeader = new Intl.DateTimeFormat('fa-IR', {
          timeZone: TIMEZONE,
          weekday: 'long',
          day: 'numeric',
          month: 'long'
        }).format(new Date());

        let rankingText = '';
        if (rankings.length === 0) {
          rankingText = `😔 امروز (${dateHeader}) هیچکس در چالش شرکت نکرد!`;
        } else {
          rankingText = `🏆 **رتبه‌بندی سحرخیزان امروز ${dateHeader}:**\n\n`;

          rankings.forEach((record, index) => {
            let timeDisplay = record.formattedDate.split(',')[1] || 'نامشخص';
            let medal = '▫️';
            if (index === 0) medal = '🥇';
            if (index === 1) medal = '🥈';
            if (index === 2) medal = '🥉';

            rankingText += `${medal} ${index + 1}. ${
              record.name
            } ⏰ ${timeDisplay.trim()}\n`;
          });
        }

        await bot.telegram.sendMessage(GROUP_CHAT_ID, rankingText, {
          message_thread_id: TOPIC_ID,
          parse_mode: 'Markdown'
        });

        // ج) ارسال پیام جدید "پایان چالش"
        const sentMessage = await bot.telegram.sendMessage(
          GROUP_CHAT_ID,
          '⛔️ زمان چالش بیداری امروز تمام شد! (4 صبح چالش شروع میشه منتظر باش ♥)',
          { message_thread_id: TOPIC_ID }
        );

        // د) ذخیره آیدی پیام پایان در دیتابیس
        await saveMsgId('end_msg_id', sentMessage.message_id);

        console.log(`✅ پیام پایان ارسال شد. ID: ${sentMessage.message_id}`);
      } catch (error) {
        console.log('❌ خطا در پایان چالش:', error.message);
      }
    },
    { timezone: TIMEZONE }
  );
}
