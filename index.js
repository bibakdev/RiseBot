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

// *** متغیر جدید برای ذخیره آیدی پیامی که ارسال شده ***
let lastMessageId = null;

// ==========================================
// 1. زمان‌بندی ارسال پیام (شروع چالش)
// ==========================================
// مثلا تنظیم شده برای ساعت 18:27 (طبق کد شما)
cron.schedule(
  '21 19 * * *',
  async () => {
    try {
      // پیام را ارسال می‌کنیم و نتیجه را در متغیر sentMessage می‌ریزیم
      const sentMessage = await bot.telegram.sendMessage(
        GROUP_CHAT_ID,
        '☀️ صبح بخیر! چالش بیداری شروع شد.(زمان شروع و پایان چالش از 4 صبح تا 8 صبح)\nروی دکمه زیر بزن:',
        {
          message_thread_id: TOPIC_ID,
          ...Markup.inlineKeyboard([
            Markup.button.callback('✅ من بیدارم', 'im_awake')
          ])
        }
      );

      // آیدی پیام را ذخیره می‌کنیم تا بعداً بتوانیم پاکش کنیم
      lastMessageId = sentMessage.message_id;
      console.log(`✅ پیام چالش ارسال شد. ID: ${lastMessageId}`);
    } catch (error) {
      console.log('خطا در ارسال پیام زمان‌بندی:', error.message);
    }
  },
  { timezone: 'Asia/Tehran' }
);

// ==========================================
// 2. زمان‌بندی حذف پیام (پایان چالش)
// ==========================================
// مثال: تنظیم شده برای ساعت 19:00 (دقیقه 0، ساعت 19)
// زمان دلخواه خود را اینجا تنظیم کنید
cron.schedule(
  '22 19 * * *',
  async () => {
    if (lastMessageId) {
      try {
        // دستور حذف پیام
        await bot.telegram.deleteMessage(GROUP_CHAT_ID, lastMessageId);
        console.log(`🗑️ پیام چالش (ID: ${lastMessageId}) پاک شد.`);

        // متغیر را خالی می‌کنیم
        lastMessageId = null;

        // (اختیاری) ارسال پیام پایان چالش
        await bot.telegram.sendMessage(
          GROUP_CHAT_ID,
          '⛔️ زمان چالش بیداری تمام شد! (4 صبح چالش شروع میشه منتظر باش ♥)',
          { message_thread_id: TOPIC_ID }
        );
      } catch (error) {
        console.log('خطا در حذف پیام:', error.message);
      }
    } else {
      console.log('⚠️ پیامی برای حذف وجود ندارد (شاید ربات ریست شده است).');
    }
  },
  { timezone: 'Asia/Tehran' }
);

// دستور برای شروع چالش (می‌توانید این را به کرون‌جاب متصل کنید تا خودکار شود)
bot.command('start_challenge', async (ctx) => {
  try {
    // اینجا هم آیدی را ذخیره می‌کنیم که اگر دستی زدیم، کرون‌جاب پاک‌کننده بتواند آن را پاک کند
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
    lastMessageId = msg.message_id; // ذخیره برای حذف خودکار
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
