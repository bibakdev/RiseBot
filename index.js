const { Telegraf, Markup } = require('telegraf');
const fs = require('fs'); // برای ذخیره اطلاعات در فایل
const cron = require('node-cron');
require('dotenv').config();

// توکن ربات خود را اینجا وارد کنید
const bot = new Telegraf(process.env.KEY);

// نام فایل برای ذخیره لاگ‌ها
const LOG_FILE = 'wake_up_log.json';

// bot.on('message', (ctx) => {
//   console.log('--------------------------------------------------');
//   console.log('🔻 پیام جدید دریافت شد!');
//   console.log(`📌 نام گروه: ${ctx.chat.title}`);
//   console.log(`🆔 آیدی گروه (GROUP_CHAT_ID): ${ctx.chat.id}`);

//   // بررسی اینکه آیا پیام داخل تاپیک است یا خیر
//   if (ctx.message.message_thread_id) {
//     console.log(`🔢 آیدی تاپیک (Topic ID): ${ctx.message.message_thread_id}`);
//   } else {
//     console.log('❌ این پیام در تاپیک خاصی نیست (یا تاپیک General است).');
//   }
//   console.log('--------------------------------------------------');
// });
// شناسه گروهی که می‌خواهید پیام در آن ارسال شود (عدد منفی برای گروه‌ها)
const GROUP_CHAT_ID = -1003469425296;
const TOPIC_ID = 77;

// ========================================================
// 💾 متغیرهای حافظه (برای نگهداری آیدی پیام‌ها)
// ========================================================
let startMessageId = null; // آیدی پیام دکمه‌دار (شروع)
let endMessageId = null; // آیدی پیام متن خالی (پایان)

// ========================================================
// 1️⃣ زمان‌بندی شروع چالش (مثلاً 04:00 صبح)
// وظیفه: پاک کردن پیام پایان قبلی + ارسال پیام شروع جدید
// ========================================================
cron.schedule(
  '33 19 * * *',
  async () => {
    try {
      console.log('🔄 نوبت شروع چالش رسید...');

      // الف) اگر پیام "پایان چالش" از قبل مانده، پاکش کن
      if (endMessageId) {
        try {
          await bot.telegram.deleteMessage(GROUP_CHAT_ID, endMessageId);
          console.log('🗑️ پیام "پایان چالش" قبلی پاک شد.');
        } catch (e) {
          console.log(
            '⚠️ نتوانستم پیام پایان قبلی را پاک کنم (شاید دستی پاک شده).'
          );
        }
        endMessageId = null; // صفر کردن متغیر
      }

      // ب) ارسال پیام "شروع چالش"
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

      // ج) ذخیره آیدی پیام شروع
      startMessageId = sentMessage.message_id;
      console.log(`✅ پیام شروع ارسال شد. ID: ${startMessageId}`);
    } catch (error) {
      console.log('❌ خطا در پروسه شروع چالش:', error.message);
    }
  },
  { timezone: 'Asia/Tehran' }
);

// ========================================================
// 2️⃣ زمان‌بندی پایان چالش (مثلاً 08:00 صبح)
// وظیفه: پاک کردن پیام شروع + ارسال پیام پایان جدید
// ========================================================
cron.schedule(
  '34 19 * * *',
  async () => {
    try {
      console.log('🛑 نوبت پایان چالش رسید...');

      // الف) اگر پیام "شروع چالش" وجود دارد، پاکش کن
      if (startMessageId) {
        try {
          await bot.telegram.deleteMessage(GROUP_CHAT_ID, startMessageId);
          console.log('🗑️ پیام "شروع چالش" پاک شد.');
        } catch (e) {
          console.log('⚠️ نتوانستم پیام شروع را پاک کنم.');
        }
        startMessageId = null; // صفر کردن متغیر
      }

      // ب) ارسال پیام "پایان چالش"
      const sentMessage = await bot.telegram.sendMessage(
        GROUP_CHAT_ID,
        '⛔️ زمان چالش بیداری تمام شد! (4 صبح چالش شروع میشه منتظر باش ♥)',
        { message_thread_id: TOPIC_ID }
      );

      // ج) ذخیره آیدی پیام پایان (تا فردا صبح پاکش کنیم)
      endMessageId = sentMessage.message_id;
      console.log(`✅ پیام پایان ارسال شد. ID: ${endMessageId}`);
    } catch (error) {
      console.log('❌ خطا در پروسه پایان چالش:', error.message);
    }
  },
  { timezone: 'Asia/Tehran' }
);

// --- دستور دستی (تست) ---
// نکته: دستور دستی فقط پیام شروع را می‌فرستد و اگر پیام پایانی باشد پاکش نمی‌کند
// مگر اینکه دستی کدش را اضافه کنید. اینجا ساده نگهش داشتم.
bot.command('start_challenge', async (ctx) => {
  try {
    const msg = await bot.telegram.sendMessage(
      GROUP_CHAT_ID,
      '☀️ چالش بیداری (دستی)!\n\nاگر بیداری همین الان روی دکمه زیر کلیک کن:',
      {
        message_thread_id: TOPIC_ID,
        ...Markup.inlineKeyboard([
          Markup.button.callback('✅ من بیدارم', 'im_awake')
        ])
      }
    );
    startMessageId = msg.message_id;
    console.log('پیام دستی ارسال و ذخیره شد.');
  } catch (e) {
    console.log(e);
  }
});

// هندل کردن کلیک روی دکمه
bot.action('im_awake', async (ctx) => {
  try {
    const user = ctx.from;
    const now = new Date();
    const tehranTime = new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      dateStyle: 'full',
      timeStyle: 'medium'
    }).format(now);

    const record = {
      userId: user.id,
      name: `${user.first_name} ${user.last_name || ''}`.trim(),
      timestamp: now.toISOString(),
      formattedDate: tehranTime
    };

    saveRecord(record);

    // نمایش آلارم (پاپ‌آپ) به کاربر
    await ctx.answerCbQuery(`✅ ثبت شد!\nساعت: ${tehranTime.split(' ')[1]}`, {
      show_alert: true
    });
  } catch (error) {
    console.error('Error:', error);
  }
});

// تابع کمکی برای ذخیره در فایل
function saveRecord(newRecord) {
  let data = [];
  if (fs.existsSync(LOG_FILE)) {
    try {
      data = JSON.parse(fs.readFileSync(LOG_FILE));
    } catch (e) {}
  }
  data.push(newRecord);
  fs.writeFileSync(LOG_FILE, JSON.stringify(data, null, 2));
  console.log(`ثبت شد: ${newRecord.name}`);
}

// راه‌اندازی ربات
bot.launch();
console.log('✅ ربات متصل شد و آماده ارسال به تاپیک است.');

// هندل کردن بستن برنامه با Ctrl+C
process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
