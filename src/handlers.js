import { Markup } from 'telegraf';
import { GROUP_CHAT_ID, TOPIC_ID, ADMIN_ID } from './config.js';
import {
  saveRecord,
  getTehranTime,
  generateMathQuestion,
  hasUserRegisteredToday,
  getUserHistory,
  getAllParticipants,
  getTodaysRanking
} from './utils.js';

// 🧠 حافظه موقت برای نگه داشتن جواب صحیح هر کاربر
// کلید: آیدی کاربر | مقدار: جواب صحیح
const pendingAnswers = new Map();

export function setupHandlers(bot) {
  // ++++++ شروع کد دریافت آیدی (موقتی) ++++++

  // bot.on('message', (ctx, next) => {
  //   // فقط اگر پیام در گروه باشد لاگ بگیرد (اختیاری)
  //   if (ctx.chat.type === 'group' || ctx.chat.type === 'supergroup') {
  //     console.log('--------------------------------------------------');
  //     console.log('🔻 پیام جدید دریافت شد!');
  //     console.log(`📌 نام گروه: ${ctx.chat.title}`);
  //     console.log(`🆔 آیدی گروه (GROUP_CHAT_ID): ${ctx.chat.id}`);

  //     // بررسی تاپیک
  //     if (ctx.message.message_thread_id) {
  //       console.log(
  //         `🔢 آیدی تاپیک (Topic ID): ${ctx.message.message_thread_id}`
  //       );
  //     } else {
  //       console.log('❌ این پیام در تاپیک خاصی نیست (General).');
  //     }
  //     console.log('--------------------------------------------------');
  //   }

  //   // تابع next باعث می‌شود ربات روی این دستور متوقف نشود
  //   // و بقیه دستورات (مثل دکمه‌ها و متن‌ها) هم کار کنند
  //   next();
  // });

  // دستور دستی
  bot.command('start_challenge', async (ctx) => {
    // +++++ شرط امنیتی +++++
    if (ctx.from.id !== ADMIN_ID) {
      return ctx.reply('⛔️ شما اجازه اجرای این دستور را ندارید.');
    }
    // ++++++++++++++++++++++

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

  // 1. دستور مشاهده لیست تمام شرکت‌کنندگان (فقط ادمین)
  bot.command('users', async (ctx) => {
    if (ctx.from.id !== ADMIN_ID) {
      return ctx.reply('⛔️ شما دسترسی به این دستور را ندارید.');
    }

    const users = await getAllParticipants();

    if (users.length === 0) {
      return ctx.reply('هنوز هیچکس در چالش شرکت نکرده است.');
    }

    // ساخت آرایه‌ای از دکمه‌ها برای هر کاربر
    // متن دکمه: نام کاربر | دیتای دکمه: history_USERID
    const userButtons = users.map((u) =>
      Markup.button.callback(`${u.name} (${u.count})`, `history_${u.userId}`)
    );

    // ارسال پیام با کیبورد شیشه‌ای (2 ستونه برای زیبایی بیشتر)
    await ctx.reply('👥 <b>برای مشاهده تاریخچه، روی نام کاربر کلیک کنید:</b>', {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard(userButtons, { columns: 2 })
    });
  });

  // ++++++++ دستور جدید: مشاهده رتبه‌بندی لحظه‌ای ++++++++
  bot.command('ranking', async (ctx) => {
    try {
      // دریافت لیست مرتب شده امروز از دیتابیس
      const rankings = await getTodaysRanking();

      if (rankings.length === 0) {
        return ctx.reply('📭 امروز هنوز کسی ساعت بیداری خود را ثبت نکرده است.');
      }

      // گرفتن تاریخ امروز به شمسی برای هدر پیام
      const dateHeader = new Intl.DateTimeFormat('fa-IR', {
        timeZone: 'Asia/Tehran',
        weekday: 'long',
        day: 'numeric',
        month: 'long'
      }).format(new Date());

      let message = `🏆 **رتبه‌بندی سحرخیزان امروز (${dateHeader}):**\n\n`;

      rankings.forEach((record, index) => {
        // استخراج ساعت از رشته ذخیره شده
        // فرمت دیتابیس شما: "۱۴۰۳/۰۹/۱۷, ۰۷:۳۰:۰۰"
        const timePart = record.formattedDate.split(',')[1] || '---';

        // مدال دادن به ۳ نفر اول
        let medal = '▫️';
        if (index === 0) medal = '🥇';
        if (index === 1) medal = '🥈';
        if (index === 2) medal = '🥉';

        message += `${medal} **${index + 1}.** ${
          record.name
        } ➡️ ⏰ ${timePart.trim()}\n`;
      });

      // ارسال پیام در گروه
      await ctx.reply(message, { parse_mode: 'Markdown' });
    } catch (error) {
      console.error('Ranking Command Error:', error);
      ctx.reply('❌ خطایی در دریافت لیست رتبه‌بندی رخ داد.');
    }
  });

  // 2. هندلر برای وقتی که روی دکمه اسم کاربر کلیک می‌شود
  // این Regex الگوی history_عدد را تشخیص می‌دهد
  bot.action(/^history_(\d+)$/, async (ctx) => {
    try {
      // فقط ادمین بتواند کلیک کند (اختیاری - اگر می‌خواهید همه ببینند این شرط را بردارید)
      if (ctx.from.id !== ADMIN_ID) {
        return ctx.answerCbQuery('⛔️ فقط ادمین می‌تواند تاریخچه را چک کند.', {
          show_alert: true
        });
      }

      // گرفتن آیدی از دیتای دکمه (گروه اول regex)
      const targetUserId = parseInt(ctx.match[1]);

      // دریافت رکوردها
      const records = await getUserHistory(targetUserId);

      if (records.length === 0) {
        return ctx.reply('📭 هیچ رکوردی یافت نشد.');
      }

      const targetName = records[0].name;
      let message = `📜 **تاریخچه بیداری (${targetName}):**\n\n`;

      records.forEach((rec, index) => {
        const parts = rec.formattedDate.split(',');
        const datePart = parts[0].trim();
        const timePart = parts[1] ? parts[1].trim() : '---';
        message += `🔹 **${index + 1}.** 🗓 ${datePart}  ➡️  ⏰ ${timePart}\n`;
      });

      // ارسال نتیجه در گروه
      await ctx.reply(message, { parse_mode: 'Markdown' });

      // بستن حالت لودینگ دکمه
      await ctx.answerCbQuery();
    } catch (e) {
      console.error('History Button Error:', e);
      ctx.answerCbQuery('❌ خطا');
    }
  });

  // 2. وقتی کاربر روی دکمه در گروه کلیک می‌کند
  bot.action('im_awake', async (ctx) => {
    const userId = ctx.from.id;

    // +++++ 1. بررسی تکراری بودن کاربر +++++
    if (await hasUserRegisteredToday(userId)) {
      // اگر امروز ثبت کرده باشد، همینجا متوقف می‌شویم
      return ctx.answerCbQuery(
        '⛔️ شما امروز ساعت بیداری خود را ثبت کرده‌اید!',
        { show_alert: true }
      );
    }

    // 2. اگر تکراری نبود، ادامه ماجرا (تولید سوال)
    const { question, answer } = generateMathQuestion();
    pendingAnswers.set(userId, answer);

    try {
      // تلاش برای ارسال پیام به پی‌وی کاربر
      await bot.telegram.sendMessage(
        userId,
        ` صبحت بخیر ${ctx.from.first_name} عزیزم👋\n\n🧠 برای ثبت ساعت بیداری، جواب سوال زیر را بفرست:\n\n❓ **${question} = ؟**`
      );

      // نمایش پیام تایید در گروه (که برود پی‌وی را چک کند)
      await ctx.answerCbQuery('پیامی به پی‌وی شما فرستادم. آنجا جواب بده!', {
        show_alert: true
      });
    } catch (error) {
      // اگر کاربر ربات را استارت نکرده باشد، نمی‌توان به پی‌وی او پیام داد
      console.error('Pv Error:', error.message);
      await ctx.answerCbQuery('❌ لطفا ابتدا ربات را در پی‌وی استارت کن!', {
        show_alert: true
      });
    }
  });

  // دریافت جواب در پی‌وی
  // لیست جملات انگیزشی (می‌تونی هرچی دوست داری بهش اضافه کنی)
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

  // دریافت جواب در پی‌وی
  bot.on('text', async (ctx) => {
    if (ctx.chat.type !== 'private') return;

    const userId = ctx.from.id;
    const userText = ctx.message.text.trim();

    // چک میکنیم آیا کاربر منتظر جواب دادن است؟
    if (pendingAnswers.has(userId)) {
      // لایه محافظتی: اگر قبلا ثبت کرده باشد
      if (await hasUserRegisteredToday(userId)) {
        pendingAnswers.delete(userId);
        return ctx.reply('⚠️ شما امروز رکورد خود را ثبت کرده‌اید.');
      }

      const correctAnswer = pendingAnswers.get(userId);

      if (userText === correctAnswer) {
        const timeData = getTehranTime();
        const record = {
          userId: userId,
          name: `${ctx.from.first_name} ${ctx.from.last_name || ''}`.trim(),
          timestamp: timeData.iso,
          formattedDate: timeData.formatted
        };

        await saveRecord(record);
        pendingAnswers.delete(userId);

        // +++++ انتخاب رندوم پیام +++++
        const randomQuote =
          motivationalMessages[
            Math.floor(Math.random() * motivationalMessages.length)
          ];

        // ارسال پیام انتخاب شده + ساعت
        await ctx.reply(
          `${randomQuote}\n\n⏰ ساعت ثبت شد: ${timeData.timeOnly}`
        );
      } else {
        await ctx.reply('❌ غلط بود! دوباره تلاش کن.');
      }
    }
  });
}
