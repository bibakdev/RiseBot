import { Markup } from 'telegraf';
import { GROUP_CHAT_ID, TOPIC_ID } from './config.js';
import {
  saveRecord,
  getTehranTime,
  generateMathQuestion,
  hasUserRegisteredToday
} from './utils.js';

// 🧠 حافظه موقت برای نگه داشتن جواب صحیح هر کاربر
// کلید: آیدی کاربر | مقدار: جواب صحیح
const pendingAnswers = new Map();

export function setupHandlers(bot) {
  // دستور دستی
  bot.command('start_challenge', async (ctx) => {
    try {
      await bot.telegram.sendMessage(GROUP_CHAT_ID, '☀️ چالش بیداری (دستی)!', {
        message_thread_id: TOPIC_ID,
        ...Markup.inlineKeyboard([
          Markup.button.callback('✅ من بیدارم', 'im_awake')
        ])
      });
      console.log('پیام دستی ارسال شد.');
    } catch (e) {
      console.log(e);
    }
  });

  // 2. وقتی کاربر روی دکمه در گروه کلیک می‌کند
  bot.action('im_awake', async (ctx) => {
    const userId = ctx.from.id;

    // +++++ 1. بررسی تکراری بودن کاربر +++++
    if (hasUserRegisteredToday(userId)) {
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
  bot.on('text', async (ctx) => {
    if (ctx.chat.type !== 'private') return;

    const userId = ctx.from.id;
    const userText = ctx.message.text.trim();

    // چک میکنیم آیا کاربر منتظر جواب دادن است؟
    if (pendingAnswers.has(userId)) {
      // +++++ (اختیاری) لایه محافظتی دوم +++++
      // اگر کاربر دکمه را زد، سوال گرفت، اما قبل از جواب دادن،
      // با یک اکانت دیگه یا روشی دیگه ثبت کرد، اینجا دوباره چک میکنیم
      if (hasUserRegisteredToday(userId)) {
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

        saveRecord(record);
        pendingAnswers.delete(userId);

        await ctx.reply(`✅ آفرین! ساعت بیداریت ثبت شد: ${timeData.timeOnly}`);
      } else {
        await ctx.reply('❌ غلط بود! دوباره تلاش کن.');
      }
    }
  });
}
