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
// 👇 تغییر مهم 1: ایمپورت کردن تابع تبدیل ساعت
import { getTodaysRanking, getSetting, cronToTimeDisplay } from './utils.js';
import { StateModel } from './db.js';

let startTask = null;
let endTask = null;

// --- توابع کمکی دیتابیس (بدون تغییر) ---
async function saveMsgId(key, msgId) {
  try {
    await StateModel.findOneAndUpdate(
      { key },
      { value: msgId },
      { upsert: true, new: true }
    );
  } catch (e) {
    console.error(e);
  }
}
async function getMsgId(key) {
  try {
    const r = await StateModel.findOne({ key });
    return r ? r.value : null;
  } catch (e) {
    return null;
  }
}
async function deleteMsgId(key) {
  try {
    await StateModel.deleteOne({ key });
  } catch (e) {
    console.error(e);
  }
}
// ----------------------------------------

export async function initCronJobs(bot) {
  await loadAndStartCron(bot);
}

export async function loadAndStartCron(bot) {
  console.log('🔄 در حال تنظیم مجدد زمان‌بندی‌ها...');

  if (startTask) {
    startTask.stop();
    startTask = null;
  }
  if (endTask) {
    endTask.stop();
    endTask = null;
  }

  const startCron = await getSetting('challenge_start', CHALLENGE_START_HOUR);
  const endCron = await getSetting('challenge_end', CHALLENGE_END_HOUR);

  console.log(`⏰ زمان شروع: ${startCron} | زمان پایان: ${endCron}`);

  // --- 1. زمان‌بندی شروع ---
  startTask = cron.schedule(
    startCron,
    async () => {
      try {
        console.log('🔄 نوبت شروع چالش رسید...');

        const endMessageId = await getMsgId('end_msg_id');
        if (endMessageId) {
          try {
            await bot.telegram.deleteMessage(GROUP_CHAT_ID, endMessageId);
            await deleteMsgId('end_msg_id');
          } catch (e) {}
        }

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

        await saveMsgId('start_msg_id', sentMessage.message_id);
        console.log(`✅ پیام شروع ارسال شد.`);
      } catch (error) {
        console.log('❌ خطا در شروع چالش:', error.message);
      }
    },
    { timezone: TIMEZONE }
  );

  // --- 2. زمان‌بندی پایان ---
  endTask = cron.schedule(
    endCron,
    async () => {
      try {
        console.log('🛑 نوبت پایان چالش رسید...');

        const startMessageId = await getMsgId('start_msg_id');
        if (startMessageId) {
          try {
            await bot.telegram.deleteMessage(GROUP_CHAT_ID, startMessageId);
            console.log('🗑️ پیام شروع پاک شد.');
            await deleteMsgId('start_msg_id');
          } catch (e) {}
        }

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
            let timeDisplay = record.formattedDate.split(',')[1] || '---';
            let medal =
              index === 0
                ? '🥇'
                : index === 1
                ? '🥈'
                : index === 2
                ? '🥉'
                : '▫️';
            rankingText += `${medal} ${index + 1}. ${
              record.name
            } ⏰ ${timeDisplay.trim()}\n`;
          });
        }

        await bot.telegram.sendMessage(GROUP_CHAT_ID, rankingText, {
          message_thread_id: TOPIC_ID,
          parse_mode: 'Markdown'
        });

        // 👇 تغییر مهم 2: تعریف متغیرهای نمایش ساعت قبل از استفاده
        const showStart = cronToTimeDisplay(startCron);
        const showEnd = cronToTimeDisplay(endCron);

        const sentMessage = await bot.telegram.sendMessage(
          GROUP_CHAT_ID,
          `⛔️ زمان چالش بیداری امروز تمام شد! (فردا از ساعت ${showStart} تا ${showEnd} صبح منتظرتیم ♥)`,
          { message_thread_id: TOPIC_ID }
        );

        await saveMsgId('end_msg_id', sentMessage.message_id);
        console.log(`✅ پیام پایان ارسال شد.`);
      } catch (error) {
        // اگر اینجا خطایی باشد، در کنسول چاپ می‌شود
        console.log('❌ خطا در پایان چالش:', error);
      }
    },
    { timezone: TIMEZONE }
  );

  console.log('✅ زمان‌بندی‌های جدید با موفقیت فعال شدند.');
}
