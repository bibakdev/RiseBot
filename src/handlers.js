// handlers.js
import { Markup } from 'telegraf';
import {
  GROUP_CHAT_ID,
  TOPIC_ID,
  ADMIN_ID,
  CHALLENGE_START_HOUR,
  CHALLENGE_END_HOUR
} from './config.js';
import {
  saveRecord,
  getTehranTime,
  generateMathQuestion,
  hasUserRegisteredToday,
  getUserHistory,
  getAllParticipants,
  getTodaysRanking,
  getSetting,
  saveSetting, // تابع جدید: ذخیره تنظیمات
  timeToCron, // تابع جدید: تبدیل ساعت به فرمت Cron
  cronToTimeDisplay
} from './utils.js';
import { loadAndStartCron } from './scheduler.js'; // تابع جدید: ریستارت کردن زمان‌بندی

// 🧠 حافظه موقت برای نگه داشتن جواب صحیح هر کاربر (چالش ریاضی)
const pendingAnswers = new Map();

// ⚙️ حافظه موقت برای وضعیت ادمین (Admin State)
// وقتی ادمین دکمه تغییر ساعت را می‌زند، اینجا ذخیره می‌کنیم که منتظر چه ورودی‌ای هستیم
// کلید: آیدی ادمین | مقدار: 'SET_START' یا 'SET_END'
const adminState = new Map();

export function setupHandlers(bot) {
  // =========================================
  // ⚙️ بخش تنظیمات (مخصوص ادمین)
  // =========================================

  // 1. نمایش پنل تنظیمات
  bot.command('settings', async (ctx) => {
    if (ctx.from.id !== ADMIN_ID) return; // فقط ادمین ببیند

    // دریافت تنظیمات فعلی از دیتابیس
    // اگر در دیتابیس نبود، از پیش‌فرض (config.js) استفاده کن
    const currentStartCron = await getSetting(
      'challenge_start',
      CHALLENGE_START_HOUR
    );
    const currentEndCron = await getSetting(
      'challenge_end',
      CHALLENGE_END_HOUR
    );

    // تبدیل به فرمت خوانا (مثل 04:30)
    const startTimeDisplay = cronToTimeDisplay(currentStartCron);
    const endTimeDisplay = cronToTimeDisplay(currentEndCron);

    // متن پیام شامل وضعیت فعلی
    const message =
      `⚙️ **پنل تنظیمات زمان‌بندی**\n\n` +
      `📊 **وضعیت فعلی:**\n` +
      `🟢 شروع چالش: **${startTimeDisplay}**\n` +
      `🔴 پایان چالش: **${endTimeDisplay}**\n\n` +
      `👇 برای تغییر، یکی از گزینه‌ها را انتخاب کنید:`;

    await ctx.reply(message, {
      parse_mode: 'Markdown',
      ...Markup.inlineKeyboard([
        [Markup.button.callback('⏰ تغییر ساعت شروع', 'cmd_set_start')],
        [Markup.button.callback('🏁 تغییر ساعت پایان', 'cmd_set_end')],
        [Markup.button.callback('🔙 بستن پنل', 'cmd_close_settings')]
      ])
    });
  });

  // 2. هندلر دکمه‌های تنظیمات
  bot.action('cmd_set_start', async (ctx) => {
    if (ctx.from.id !== ADMIN_ID) return;
    adminState.set(ctx.from.id, 'SET_START'); // وضعیت: منتظر ساعت شروع
    await ctx.reply(
      '✍️ لطفاً ساعت **شروع** جدید را به فرمت `HH:MM` وارد کنید (مثلاً: `04:30`):'
    );
    await ctx.answerCbQuery();
  });

  bot.action('cmd_set_end', async (ctx) => {
    if (ctx.from.id !== ADMIN_ID) return;
    adminState.set(ctx.from.id, 'SET_END'); // وضعیت: منتظر ساعت پایان
    await ctx.reply(
      '✍️ لطفاً ساعت **پایان** جدید را به فرمت `HH:MM` وارد کنید (مثلاً: `08:00`):'
    );
    await ctx.answerCbQuery();
  });

  bot.action('cmd_close_settings', async (ctx) => {
    try {
      await ctx.deleteMessage(); // حذف پیام پنل
      adminState.delete(ctx.from.id); // پاک کردن وضعیت اگر مانده باشد
    } catch (e) {}
  });

  // =========================================
  // 🕹️ دستورات عمومی و ادمین (قبلی)
  // =========================================

  // دستور دستی شروع چالش (ادمین)
  bot.command('start_challenge', async (ctx) => {
    if (ctx.from.id !== ADMIN_ID) {
      return ctx.reply('⛔️ شما اجازه اجرای این دستور را ندارید.');
    }
    try {
      await bot.telegram.sendMessage(GROUP_CHAT_ID, '☀️ چالش بیداری (دستی)!', {
        message_thread_id: TOPIC_ID,
        ...Markup.inlineKeyboard([
          Markup.button.callback('✅ من بیدارم', 'im_awake')
        ])
      });
      console.log('✅ پیام دستی توسط ادمین ارسال شد.');
    } catch (e) {
      console.log('❌ خطا در ارسال پیام دستی:', e);
    }
  });

  // دستور مشاهده لیست تمام کاربران (ادمین)
  bot.command('users', async (ctx) => {
    if (ctx.from.id !== ADMIN_ID) return;

    const users = await getAllParticipants();
    if (users.length === 0) {
      return ctx.reply('هنوز هیچکس در چالش شرکت نکرده است.');
    }

    const userButtons = users.map((u) =>
      Markup.button.callback(`${u.name} (${u.count})`, `history_${u.userId}`)
    );

    await ctx.reply('👥 <b>لیست کل شرکت‌کنندگان:</b>', {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard(userButtons, { columns: 2 })
    });
  });

  // دستور مشاهده رتبه‌بندی روزانه (همگانی)
  bot.command('ranking', async (ctx) => {
    try {
      const rankings = await getTodaysRanking();
      if (rankings.length === 0) {
        return ctx.reply('📭 امروز هنوز کسی ساعت بیداری خود را ثبت نکرده است.');
      }

      const dateHeader = new Intl.DateTimeFormat('fa-IR', {
        timeZone: 'Asia/Tehran',
        weekday: 'long',
        day: 'numeric',
        month: 'long'
      }).format(new Date());

      let message = `🏆 **رتبه‌بندی سحرخیزان امروز (${dateHeader}):**\n\n`;

      rankings.forEach((record, index) => {
        const timePart = record.formattedDate.split(',')[1] || '---';
        let medal = '▫️';
        if (index === 0) medal = '🥇';
        if (index === 1) medal = '🥈';
        if (index === 2) medal = '🥉';

        message += `${medal} **${index + 1}.** ${
          record.name
        } ➡️ ⏰ ${timePart.trim()}\n`;
      });

      await ctx.reply(message, { parse_mode: 'Markdown' });
    } catch (error) {
      console.error('Ranking Command Error:', error);
    }
  });

  // هندلر کلیک روی نام کاربر برای دیدن تاریخچه
  bot.action(/^history_(\d+)$/, async (ctx) => {
    try {
      if (ctx.from.id !== ADMIN_ID) {
        return ctx.answerCbQuery('⛔️ دسترسی محدود به ادمین', {
          show_alert: true
        });
      }

      const targetUserId = parseInt(ctx.match[1]);
      const records = await getUserHistory(targetUserId);

      if (records.length === 0) return ctx.reply('📭 رکوردی یافت نشد.');

      const targetName = records[0].name;
      let message = `📜 **تاریخچه بیداری (${targetName}):**\n\n`;

      records.forEach((rec, index) => {
        const parts = rec.formattedDate.split(',');
        const datePart = parts[0].trim();
        const timePart = parts[1] ? parts[1].trim() : '---';
        message += `🔹 **${index + 1}.** 🗓 ${datePart}  ➡️  ⏰ ${timePart}\n`;
      });

      await ctx.reply(message, { parse_mode: 'Markdown' });
      await ctx.answerCbQuery();
    } catch (e) {
      console.error('History Button Error:', e);
      ctx.answerCbQuery('❌ خطا');
    }
  });

  // هندلر دکمه "من بیدارم"
  bot.action('im_awake', async (ctx) => {
    const userId = ctx.from.id;

    if (await hasUserRegisteredToday(userId)) {
      return ctx.answerCbQuery('⛔️ شما امروز رکورد خود را ثبت کرده‌اید!', {
        show_alert: true
      });
    }

    const { question, answer } = generateMathQuestion();
    pendingAnswers.set(userId, answer);

    try {
      await bot.telegram.sendMessage(
        userId,
        ` صبحت بخیر ${ctx.from.first_name} 👋\n\n🧠 برای ثبت ساعت بیداری، جواب سوال زیر را بفرست:\n\n❓ **${question} = ؟**`
      );
      await ctx.answerCbQuery(
        'سوال ریاضی به پی‌وی شما ارسال شد. آنجا جواب دهید!',
        { show_alert: true }
      );
    } catch (error) {
      console.error('Pv Error:', error.message);
      await ctx.answerCbQuery('❌ لطفا ابتدا ربات را در پی‌وی استارت کنید!', {
        show_alert: true
      });
    }
  });

  // =========================================
  // 📩 هندلر دریافت متن (TEXT)
  // مدیریت همزمان: 1. تنظیمات ادمین 2. جواب ریاضی کاربر
  // =========================================

  const motivationalMessages = [
    // --- سری کلاسیک و رقابتی ---
    'دنیای بی‌رحمیه رفیق! اگه تو نسازی، یکی دیگه جات می‌سازه. 👊\nامروزت رو طلایی شروع کن ✨',
    'فاصله‌ی بین رویا و واقعیت، دقیقاً همین لحظه‌هاییه که بقیه خوابن و تو بیداری! 💪\nبه اولین برد امروزت تبریک میگم.',
    'خورشید هنوز خوابه ولی تو بیداری؛ این یعنی تو یه قدم از دنیا جلوتری! 😎\nپاشو و سهم امروزت رو از زندگی بگیر.',
    'رقیبت هنوز زیر پتوئه. همین الان ۲-۰ جلویی! 🚀\nبرو برای گل سوم و تموم کردن بازی.',
    'وقتی بقیه دارن خواب رویاهاشون رو می‌بینن، تو بیداری و داری می‌سازیشون. 🏗️\nاین یعنی قدرت!',

    // --- سری "بی‌بهانه" و سخت‌کوشی ---
    'موفقیت زیر پتو پیدا نمیشه! 😉\nدمت‌گرم که بهونه‌ها رو کنار زدی. بترکون امروز رو 🔥',
    'برنده ها کارهایی رو میکنن که بازنده ها حالشو ندارن انجام بدن. 💎\nتو الان جزو برنده‌هایی.',
    'سختترین کار امروزت رو همین الان انجام دادی: دل کندن از رختخواب! 🛏️🚫\nبقیه‌ش دیگه بازیه. برو بریم!',
    'دردِ نظم و انضباط رو بکش، یا دردِ حسرت رو. انتخاب با خودته! ⚖️\nتو امروز انضباط رو انتخاب کردی. آفرین.',
    'پتو گرم و نرمه، اما موفقیت سرده و سخت. ❄️⚒️\nخوش اومدی به دنیای جنگجوها.',

    // --- سری امیدبخش و شروع تازه ---
    'یک روز دیگه، یک فرصت دیگه. 🌟\nخیلی‌ها هنوز خوابن، ولی تو استارت زدی. ایول!',
    'قهرمان‌ها توی باشگاه ساخته نمیشن، توی همین لحظه‌های سخت صبح ساخته میشن. 🥇',
    'سکوت صبح، صدای پول و موفقیته. 🤫💰\nامروز قراره شاهکار کنی.',
    'امروز همون «شنبه‌»ای هست که خیلیا منتظرش بودن ولی خواب موندن. 📅\nولی تو شروع کردی. دمت گرم!',
    'خورشید منتظره که تو اجازه طلوع بدی! ☀️\nپاشو که دنیا منتظر هنرنمایی توئه.',

    // --- سری کوتاه و کوبنده ---
    'یا الان پاشو، یا کلاً بیخیال رویاهات شو. 🚧\nخوشحالم که گزینه اول رو انتخاب کردی!',
    'هیچکس با خوابیدن به قله نرسیده. 🏔️\nبند کفشت رو محکم کن رفیق.',
    'آینده متعلق به کسانیه که قبل از طلوع بیدار میشن. 🔮\nآینده تو دستای توئه.',
    'تیک تاک... ساعت داره میره ولی تو جلو زدی. ⏱️⚡\nاین فرمون رو ول نکن.',
    'استراحت باشه برای وقتی که رسیدی، نه الان که وسط مسیری! 🏃‍♂️💨\nادامه بده...',

    // --- سری بمب انرژی ---
    'تو یه معجزه‌ای که منتظر رخ دادنی! ✨\nنذار خواب این معجزه رو عقب بندازه.',
    'امروز قراره تاریخ‌ساز بشی، حتی اگر فقط خودت بدونی. 📜🖋️\nصبحت بخیر قهرمان.',
    'یه شیر هیچوقت نگران نظر گوسفندایی که خوابن نیست! 🦁\nپادشاهی کن امروز رو.',
    'به خودت قول دادی، یادت نره. 🤝\nوفای به عهد یعنی همین لحظه بیدار شدن.',
    'پول، احترام و قدرت، عاشق آدمای سحرخیزن. 💼🎩\nامروز آهنربا باش!'
  ];

  bot.on('text', async (ctx, next) => {
    const userId = ctx.from.id;
    const text = ctx.message.text.trim();

    // ---------------------------------------------
    // 1️⃣ بررسی: آیا ادمین دارد ساعت تنظیم می‌کند؟
    // ---------------------------------------------
    if (userId === ADMIN_ID && adminState.has(userId)) {
      const state = adminState.get(userId);

      // اعتبارسنجی فرمت ساعت (HH:MM)
      const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;
      if (!timeRegex.test(text)) {
        return ctx.reply(
          '❌ فرمت نامعتبر! لطفاً ساعت را دقیقاً به صورت `HH:MM` (مثلاً 05:30) وارد کنید.'
        );
      }

      // تبدیل به فرمت Cron
      const cronExpression = timeToCron(text);

      try {
        if (state === 'SET_START') {
          await saveSetting('challenge_start', cronExpression);
          await ctx.reply(
            `✅ ساعت **شروع** جدید ذخیره شد: ${text}\n🔄 در حال اعمال تغییرات...`
          );
        } else if (state === 'SET_END') {
          await saveSetting('challenge_end', cronExpression);
          await ctx.reply(
            `✅ ساعت **پایان** جدید ذخیره شد: ${text}\n🔄 در حال اعمال تغییرات...`
          );
        }

        // 🔄 ریستارت کردن اسکژولر با ساعت‌های جدید
        await loadAndStartCron(bot);

        await ctx.reply('👌 تنظیمات با موفقیت اعمال شد.');
        adminState.delete(userId); // خروج از حالت تنظیمات
      } catch (error) {
        console.error(error);
        ctx.reply('❌ خطا در ذخیره تنظیمات.');
      }
      return; // توقف اجرای بقیه کدها برای این پیام
    }

    // ---------------------------------------------
    // 2️⃣ بررسی: آیا کاربر جواب ریاضی داده است؟ (فقط در پی‌وی)
    // ---------------------------------------------
    if (ctx.chat.type === 'private' && pendingAnswers.has(userId)) {
      if (await hasUserRegisteredToday(userId)) {
        pendingAnswers.delete(userId);
        return ctx.reply('⚠️ شما قبلاً رکورد امروز را ثبت کرده‌اید.');
      }

      const correctAnswer = pendingAnswers.get(userId);

      if (text === correctAnswer) {
        const timeData = getTehranTime();
        const record = {
          userId: userId,
          name: `${ctx.from.first_name} ${ctx.from.last_name || ''}`.trim(),
          timestamp: timeData.iso,
          formattedDate: timeData.formatted
        };

        await saveRecord(record);
        pendingAnswers.delete(userId);

        const randomQuote =
          motivationalMessages[
            Math.floor(Math.random() * motivationalMessages.length)
          ];
        await ctx.reply(
          `${randomQuote}\n\n⏰ ساعت ثبت شد: ${timeData.timeOnly}`
        );
      } else {
        await ctx.reply('❌ غلط بود! دوباره تلاش کن.');
      }

      return; // توقف اجرا
    }

    // اگر هیچکدام نبود، بگذار بقیه هندلرها (اگر هستند) کار کنند
    next();
  });
}
