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
// تنظیم زمان: هر روز ساعت 06:00 صبح
cron.schedule(
  '0 6 * * *',
  () => {
    bot.telegram
      .sendMessage(
        GROUP_CHAT_ID,
        '☀️ صبح بخیر! چالش بیداری شروع شد.\nروی دکمه زیر بزن:',
        {
          message_thread_id: TOPIC_ID, // <--- این خط پیام را به تاپیک می‌برد
          ...Markup.inlineKeyboard([
            // <--- این سه نقطه (...) خیلی مهم است
            Markup.button.callback('✅ من بیدارم', 'im_awake')
          ])
        }
      )
      .catch((e) => console.log('خطا در ارسال زمان‌بندی:', e.message));
  },
  { timezone: 'Asia/Tehran' }
);

// دستور برای شروع چالش (می‌توانید این را به کرون‌جاب متصل کنید تا خودکار شود)
bot.command('start_challenge', (ctx) => {
  // به جای ctx.reply از sendMessage استفاده می‌کنیم تا حتما به تاپیک برود
  bot.telegram.sendMessage(
    GROUP_CHAT_ID,
    '☀️ چالش بیداری (دستی)!\n\nاگر بیداری همین الان روی دکمه زیر کلیک کن:',
    {
      message_thread_id: TOPIC_ID, // ارسال اجباری به تاپیک
      ...Markup.inlineKeyboard([
        Markup.button.callback('✅ من بیدارم', 'im_awake')
      ])
    }
  );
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
bot.launch().then(() => {
  console.log('✅ ربات متصل شد و آماده ارسال به تاپیک است.');
});

// هندل کردن بستن برنامه با Ctrl+C
process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
