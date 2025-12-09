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
import { getTodaysRanking, getSetting } from './utils.js'; // getSetting اضافه شد
import { StateModel } from './db.js';

// متغیرهای سراسری برای نگهداری Taskهای فعال
// (تا بتوانیم موقع تغییر تنظیمات، قبلی‌ها را متوقف کنیم)
let startTask = null;
let endTask = null;

// --- توابع کمکی برای مدیریت وضعیت در دیتابیس (بدون تغییر) ---

async function saveMsgId(key, msgId) {
  try {
    await StateModel.findOneAndUpdate(
      { key: key },
      { value: msgId },
      { upsert: true, new: true }
    );
  } catch (error) {
    console.error(`❌ خطا در ذخیره وضعیت (${key}):`, error);
  }
}

async function getMsgId(key) {
  try {
    const record = await StateModel.findOne({ key: key });
    return record ? record.value : null;
  } catch (error) {
    console.error(`❌ خطا در خواندن وضعیت (${key}):`, error);
    return null;
  }
}

async function deleteMsgId(key) {
  try {
    await StateModel.deleteOne({ key: key });
  } catch (error) {
    console.error(`❌ خطا در حذف وضعیت (${key}):`, error);
  }
}

// --------------------------------------------------

// تابع اصلی که در index.js صدا زده می‌شود
export async function initCronJobs(bot) {
  // فقط تابع لودر را صدا می‌زنیم
  await loadAndStartCron(bot);
}

/**
 * این تابع وظیفه دارد تسک‌های قبلی را متوقف کند،
 * ساعت‌های جدید را از دیتابیس بخواند
 * و تسک‌های جدید را استارت بزند.
 * (این تابع را در دستور settings هم ایمپورت و استفاده کنید)
 */
export async function loadAndStartCron(bot) {
  console.log('🔄 در حال تنظیم مجدد زمان‌بندی‌ها...');

  // 1. توقف تسک‌های قبلی (اگر وجود داشته باشند)
  if (startTask) {
    startTask.stop();
    startTask = null;
  }
  if (endTask) {
    endTask.stop();
    endTask = null;
  }

  // 2. دریافت ساعت‌ها از دیتابیس (اگر نبود، پیش‌فرض کانفیگ را استفاده کن)
  // کلیدها در دیتابیس: 'challenge_start' و 'challenge_end'
  const startCron = await getSetting('challenge_start', CHALLENGE_START_HOUR);
  const endCron = await getSetting('challenge_end', CHALLENGE_END_HOUR);

  console.log(`⏰ زمان شروع تنظیم شد روی: ${startCron}`);
  console.log(`⏰ زمان پایان تنظیم شد روی: ${endCron}`);

  // --- 3. زمان‌بندی شروع چالش ---
  startTask = cron.schedule(
    startCron,
    async () => {
      try {
        console.log('🔄 نوبت شروع چالش رسید...');

        // الف) پاک کردن پیام پایان قبلی
        const endMessageId = await getMsgId('end_msg_id');
        if (endMessageId) {
          try {
            await bot.telegram.deleteMessage(GROUP_CHAT_ID, endMessageId);
            console.log('🗑️ پیام "پایان چالش" قبلی پاک شد.');
            await deleteMsgId('end_msg_id');
          } catch (e) {
            console.log('⚠️ حذف پیام پایان ناموفق بود.');
          }
        }

        // ب) ارسال پیام شروع
        const sentMessage = await bot.telegram.sendMessage(
          GROUP_CHAT_ID,
          '☀️ صبح بخیر! چالش بیداری شروع شد.\nروی دکمه زیر بزن:',
          {
            message_thread_id: TOPIC_ID,
            ...Markup.inlineKeyboard([
              Markup.button.callback('✅ من بیدارم', 'im_awake')
            ])
          }
        );

        // ج) ذخیره آیدی پیام
        await saveMsgId('start_msg_id', sentMessage.message_id);
        console.log(`✅ پیام شروع ارسال شد. ID: ${sentMessage.message_id}`);
      } catch (error) {
        console.log('❌ خطا در شروع چالش:', error.message);
      }
    },
    { timezone: TIMEZONE }
  );

  // --- 4. زمان‌بندی پایان چالش ---
  endTask = cron.schedule(
    endCron,
    async () => {
      try {
        console.log('🛑 نوبت پایان چالش رسید...');

        // الف) پاک کردن پیام شروع
        const startMessageId = await getMsgId('start_msg_id');
        if (startMessageId) {
          try {
            await bot.telegram.deleteMessage(GROUP_CHAT_ID, startMessageId);
            console.log('🗑️ پیام "شروع چالش" پاک شد.');
            await deleteMsgId('start_msg_id');
          } catch (e) {
            console.log('⚠️ حذف پیام شروع ناموفق بود.');
          }
        }

        // ب) رتبه‌بندی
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

        // ج) ارسال پیام پایان
        const sentMessage = await bot.telegram.sendMessage(
          GROUP_CHAT_ID,
          `⛔️ زمان چالش بیداری امروز تمام شد! (فردا از ساعت ${showStart} تا ${showEnd} صبح منتظرتیم ♥)`,
          { message_thread_id: TOPIC_ID }
        );

        // د) ذخیره آیدی پیام
        await saveMsgId('end_msg_id', sentMessage.message_id);
        console.log(`✅ پیام پایان ارسال شد. ID: ${sentMessage.message_id}`);
      } catch (error) {
        console.log('❌ خطا در پایان چالش:', error.message);
      }
    },
    { timezone: TIMEZONE }
  );

  console.log('✅ زمان‌بندی‌های جدید با موفقیت فعال شدند.');
}
