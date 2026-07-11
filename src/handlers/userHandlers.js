// src/handlers/userHandlers.js
import { Markup } from 'telegraf';
import { GROUP_CHAT_ID, TOPIC_ID, ADMIN_ID } from '../config/config.js';
import { pendingAnswers } from '../core/state.js';
import { generateMathQuestion } from '../utils/mathUtils.js';
import {
  hasUserRegisteredToday,
  getUserHistory,
  getAllParticipants,
  getTodaysRanking
} from '../services/recordService.js';
import { getTodayHeader } from '../utils/timeUtils.js';
import { saveMsgId } from '../services/settingService.js';

export function setupUserHandlers(bot) {
  // دستور دستی شروع چالش (ادمین) - اما چون مربوط به فلو چالش است اینجا قرار دادیم
  bot.command('start_challenge', async (ctx) => {
    if (ctx.from.id !== ADMIN_ID) return ctx.reply('⛔️ دسترسی ندارید.');
    try {
      const todayStr = getTodayHeader();
      const sentMessage = await bot.telegram.sendMessage(
        GROUP_CHAT_ID,
        `☀️ چالش بیداری (شروع دستی) \n\n🗓 **${todayStr}**\n`,
        {
          message_thread_id: TOPIC_ID,
          parse_mode: 'Markdown',
          ...Markup.inlineKeyboard([
            Markup.button.callback('✅ من بیدارم', 'im_awake')
          ])
        }
      );

      // ذخیره آیدی پیام تا با جواب دادن بقیه، همین پیام آپدیت بشه
      await saveMsgId('start_msg_id', sentMessage.message_id);
      console.log('✅ پیام دستی توسط ادمین ارسال شد.');
    } catch (e) {
      console.log('❌ خطا در ارسال پیام دستی:', e);
    }
  });

  // دستور مشاهده لیست تمام کاربران
  bot.command('users', async (ctx) => {
    if (ctx.from.id !== ADMIN_ID) return;
    const users = await getAllParticipants();
    if (users.length === 0)
      return ctx.reply('هنوز هیچکس در چالش شرکت نکرده است.');

    const userButtons = users.map((u) =>
      Markup.button.callback(`${u.name} (${u.count})`, `history_${u.userId}`)
    );
    await ctx.reply('👥 <b>لیست کل شرکت‌کنندگان:</b>', {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard(userButtons, { columns: 2 })
    });
  });

  function escapeHtml(text) {
    if (!text) return '';
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // دستور مشاهده رتبه‌بندی روزانه
  bot.command('ranking', async (ctx) => {
    try {
      const rankings = await getTodaysRanking();
      if (rankings.length === 0)
        return ctx.reply('📭 امروز هنوز کسی ساعت بیداری خود را ثبت نکرده است.');

      const dateHeader = new Intl.DateTimeFormat('fa-IR', {
        timeZone: 'Asia/Tehran',
        weekday: 'long',
        day: 'numeric',
        month: 'long'
      }).format(new Date());

      // استفاده از HTML به جای Markdown
      let message = `🏆 <b>رتبه‌بندی سحرخیزان امروز (${dateHeader}):</b>\n\n`;

      rankings.forEach((record, index) => {
        const timePart = record.formattedDate.split(',')[1] || '---';
        let medal =
          index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : '▫️';

        // نام را Escape می‌کنیم تا تگ‌های HTML خراب نشوند
        const safeName = escapeHtml(record.name);

        message += `${medal} <b>${
          index + 1
        }.</b> ${safeName} ➡️ ⏰ ${timePart.trim()}\n`;
      });

      await ctx.reply(message, { parse_mode: 'HTML' });
    } catch (error) {
      console.error('Ranking Command Error:', error);
      // ارسال پیام خطا به کاربر تا متوجه شوید مشکل چیست
      await ctx.reply(
        '❌ خطایی در نمایش رتبه‌بندی رخ داد. لطفاً لاگ‌ها را چک کنید.'
      );
    }
  });

  // تاریخچه
  bot.action(/^history_(\d+)$/, async (ctx) => {
    try {
      if (ctx.from.id !== ADMIN_ID) return ctx.answerCbQuery('⛔️');
      const targetUserId = parseInt(ctx.match[1]);
      const records = await getUserHistory(targetUserId);

      if (records.length === 0) return ctx.reply('📭 رکوردی یافت نشد.');
      const targetName = records[0].name;
      let message = `📜 **تاریخچه بیداری (${targetName}):**\n\n`;

      records.forEach((rec, index) => {
        const parts = rec.formattedDate.split(',');
        message += `🔹 **${index + 1}.** 🗓 ${parts[0].trim()}  ➡️  ⏰ ${
          parts[1] ? parts[1].trim() : '---'
        }\n`;
      });
      await ctx.reply(message, { parse_mode: 'Markdown' });
      await ctx.answerCbQuery();
    } catch (e) {
      ctx.answerCbQuery('❌ خطا');
    }
  });

  // من بیدارم (دکمه اصلی)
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
      await ctx.answerCbQuery('سوال ریاضی به پی‌وی شما ارسال شد.', {
        show_alert: true
      });
    } catch (error) {
      await ctx.answerCbQuery('❌ لطفا ابتدا ربات را در پی‌وی استارت کنید!', {
        show_alert: true
      });
    }
  });
}
