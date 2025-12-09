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
  saveSetting,
  timeToCron,
  cronToTimeDisplay,
  getRandomMessage,
  addMessage,
  getAllMessages,
  deleteMessage,
  getMessageById,
  editMessage,
  // 👇 1. این تابع باید حتما ایمپورت باشد
  getActiveCustomMessage
} from './utils.js';
import { loadAndStartCron } from './scheduler.js';

// 👇 2. ایمپورت هندلرهای جداگانه
import { setupCustomHandlers, handleCustomMsgInput } from './customHandlers.js';

const pendingAnswers = new Map();
const adminState = new Map();
// وضعیت‌ها: 'SET_START', 'SET_END', 'ADD_MSG', 'EDIT_MSG', 'SET_CUSTOM_MSG'
const editCache = new Map();

export function setupHandlers(bot) {
  // 👇 3. فعال‌سازی هندلرهای پیام اختصاصی (همین ابتدای کار)
  setupCustomHandlers(bot, adminState, editCache);

  // =========================================
  // ⚙️ پنل تنظیمات اصلی
  // =========================================

  // یک تابع کمکی ساختیم تا هم برای دستور /settings استفاده شود و هم دکمه بازگشت
  const showSettingsMenu = async (ctx) => {
    const currentStartCron = await getSetting(
      'challenge_start',
      CHALLENGE_START_HOUR
    );
    const currentEndCron = await getSetting(
      'challenge_end',
      CHALLENGE_END_HOUR
    );
    const startTimeDisplay = cronToTimeDisplay(currentStartCron);
    const endTimeDisplay = cronToTimeDisplay(currentEndCron);

    const message =
      `⚙️ **پنل تنظیمات ربات**\n\n` +
      `📊 شروع: **${startTimeDisplay}** | پایان: **${endTimeDisplay}**`;

    const keyboard = Markup.inlineKeyboard([
      [
        Markup.button.callback('⏰ تغییر ساعت شروع', 'cmd_set_start'),
        Markup.button.callback('🏁 تغییر ساعت پایان', 'cmd_set_end')
      ],
      [Markup.button.callback('📝 جملات عمومی', 'cmd_manage_msgs')],
      // 👇 4. دکمه جدید اضافه شد
      [Markup.button.callback('💌 پیام‌های اختصاصی', 'cmd_custom_menu')],
      [Markup.button.callback('🔙 بستن', 'cmd_close_settings')]
    ]);

    // اگر دستور بود reply میکند، اگر دکمه بود edit میکند
    if (ctx.message) {
      await ctx.reply(message, { parse_mode: 'Markdown', ...keyboard });
    } else {
      await ctx
        .editMessageText(message, { parse_mode: 'Markdown', ...keyboard })
        .catch(() => {});
    }
  };

  bot.command('settings', async (ctx) => {
    if (ctx.from.id !== ADMIN_ID) return;
    await showSettingsMenu(ctx);
  });

  // هندلرهای ساعت (Start/End)
  bot.action('cmd_set_start', async (ctx) => {
    if (ctx.from.id !== ADMIN_ID) return;
    adminState.set(ctx.from.id, 'SET_START');
    await ctx.reply('✍️ ساعت شروع جدید (HH:MM):');
    await ctx.answerCbQuery();
  });

  bot.action('cmd_set_end', async (ctx) => {
    if (ctx.from.id !== ADMIN_ID) return;
    adminState.set(ctx.from.id, 'SET_END');
    await ctx.reply('✍️ ساعت پایان جدید (HH:MM):');
    await ctx.answerCbQuery();
  });

  bot.action('cmd_close_settings', async (ctx) =>
    ctx.deleteMessage().catch(() => {})
  );

  // =========================================
  // 📝 بخش مدیریت پیام‌های عمومی
  // =========================================

  bot.action('cmd_manage_msgs', async (ctx) => {
    if (ctx.from.id !== ADMIN_ID) return;
    await ctx.editMessageText(
      '📂 **مدیریت جملات انگیزشی (عمومی)**\n\nیکی را انتخاب کنید:',
      {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([
          [Markup.button.callback('➕ افزودن جمله جدید', 'cmd_add_msg')],
          [Markup.button.callback('📋 لیست / ویرایش / حذف', 'cmd_list_msgs')],
          [Markup.button.callback('🔙 بازگشت به تنظیمات', 'cmd_back_settings')]
        ])
      }
    );
  });

  // دکمه بازگشت به منوی اصلی تنظیمات (آپدیت شده)
  bot.action('cmd_back_settings', async (ctx) => {
    await showSettingsMenu(ctx);
  });

  bot.action('cmd_add_msg', async (ctx) => {
    adminState.set(ctx.from.id, 'ADD_MSG');
    await ctx.reply('✍️ لطفاً متن جمله انگیزشی جدید را بفرستید:');
    await ctx.answerCbQuery();
  });

  bot.action('cmd_list_msgs', async (ctx) => {
    const msgs = await getAllMessages();
    if (msgs.length === 0) {
      return ctx.answerCbQuery('📭 هیچ جمله‌ای ثبت نشده است!', {
        show_alert: true
      });
    }
    const buttons = msgs.map((m) => {
      const shortText =
        m.content.length > 20 ? m.content.substring(0, 20) + '...' : m.content;
      return [Markup.button.callback(shortText, `msg_opt_${m._id}`)];
    });
    buttons.push([Markup.button.callback('🔙 بازگشت', 'cmd_manage_msgs')]);

    await ctx.editMessageText(
      '📜 **لیست جملات موجود:**\nروی جمله کلیک کنید تا حذف یا ویرایش کنید.',
      { parse_mode: 'Markdown', ...Markup.inlineKeyboard(buttons) }
    );
  });

  bot.action(/^msg_opt_(.+)$/, async (ctx) => {
    const msgId = ctx.match[1];
    const msg = await getMessageById(msgId);
    if (!msg)
      return ctx.answerCbQuery('❌ پیام یافت نشد.', { show_alert: true });

    await ctx.editMessageText(
      `📝 **متن کامل:**\n\n"${msg.content}"\n\nچه کاری انجام دهم؟`,
      {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([
          [Markup.button.callback('✏️ ویرایش', `msg_edit_${msgId}`)],
          [Markup.button.callback('🗑 حذف', `msg_del_${msgId}`)],
          [Markup.button.callback('🔙 بازگشت به لیست', 'cmd_list_msgs')]
        ])
      }
    );
  });

  bot.action(/^msg_del_(.+)$/, async (ctx) => {
    const msgId = ctx.match[1];
    await deleteMessage(msgId);
    await ctx.answerCbQuery('🗑 حذف شد.');
    await ctx.editMessageText(
      '✅ پیام حذف شد.',
      Markup.inlineKeyboard([
        [Markup.button.callback('🔙 بازگشت به لیست', 'cmd_list_msgs')]
      ])
    );
  });

  bot.action(/^msg_edit_(.+)$/, async (ctx) => {
    const msgId = ctx.match[1];
    adminState.set(ctx.from.id, 'EDIT_MSG');
    editCache.set(ctx.from.id, msgId);
    await ctx.reply('✍️ لطفاً متن **جدید** را برای این جمله بفرستید:');
    await ctx.answerCbQuery();
  });

  // =========================================
  // 📩 هندلر متن (TEXT) - یکپارچه شده
  // =========================================
  bot.on('text', async (ctx, next) => {
    const userId = ctx.from.id;
    const text = ctx.message.text.trim();

    // الف) عملیات ادمین
    if (userId === ADMIN_ID && adminState.has(userId)) {
      const state = adminState.get(userId);

      try {
        if (state === 'SET_START') {
          const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;
          if (!timeRegex.test(text))
            return ctx.reply('❌ فرمت نامعتبر! (مثال: 04:30)');

          await saveSetting('challenge_start', timeToCron(text));
          await loadAndStartCron(bot);
          await ctx.reply(`✅ ساعت شروع شد: ${text}`);
        } else if (state === 'SET_END') {
          const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;
          if (!timeRegex.test(text))
            return ctx.reply('❌ فرمت نامعتبر! (مثال: 08:00)');

          await saveSetting('challenge_end', timeToCron(text));
          await loadAndStartCron(bot);
          await ctx.reply(`✅ ساعت پایان شد: ${text}`);
        } else if (state === 'ADD_MSG') {
          await addMessage(text);
          await ctx.reply('✅ جمله جدید ذخیره شد.');
        } else if (state === 'EDIT_MSG') {
          const msgId = editCache.get(userId);
          if (msgId) {
            await editMessage(msgId, text);
            await ctx.reply('✅ جمله با موفقیت ویرایش شد.');
            editCache.delete(userId);
          } else {
            await ctx.reply('❌ خطایی رخ داد. آیدی پیام پیدا نشد.');
          }
        }
        // 👇 5. اضافه شدن هندلر برای ورودی متن پیام اختصاصی
        else if (state === 'SET_CUSTOM_MSG') {
          // این تابع از فایل customHandlers.js فراخوانی می‌شود
          await handleCustomMsgInput(ctx, userId, text, adminState, editCache);
        }

        adminState.delete(userId);
      } catch (error) {
        console.error(error);
        ctx.reply('❌ خطا در انجام عملیات.');
      }
      return;
    }

    // ب) منطق چالش ریاضی (برای کاربران)
    if (ctx.chat.type === 'private' && pendingAnswers.has(userId)) {
      if (await hasUserRegisteredToday(userId)) {
        pendingAnswers.delete(userId);
        return ctx.reply('⚠️ قبلاً ثبت کرده‌اید.');
      }

      const correctAnswer = pendingAnswers.get(userId);
      if (text === correctAnswer) {
        const timeData = getTehranTime();
        await saveRecord({
          userId: userId,
          name: `${ctx.from.first_name} ${ctx.from.last_name || ''}`.trim(),
          timestamp: timeData.iso,
          formattedDate: timeData.formatted
        });
        pendingAnswers.delete(userId);

        // 👇 6. تغییر منطق انتخاب پیام: اول اختصاصی، اگر نبود عمومی
        const customContent = await getActiveCustomMessage(userId);

        let replyMessage;
        if (customContent) {
          replyMessage = `💌 **پیام اختصاصی:**\n\n${customContent}`;
        } else {
          replyMessage = await getRandomMessage();
        }

        await ctx.reply(
          `${replyMessage}\n\n⏰ ساعت ثبت شد: ${timeData.timeOnly}`
        );
      } else {
        await ctx.reply('❌ غلط بود! دوباره تلاش کن.');
      }
      return;
    }

    next();
  });

  // دستور دستی شروع چالش (ادمین)
  bot.command('start_challenge', async (ctx) => {
    if (ctx.from.id !== ADMIN_ID) return ctx.reply('⛔️ دسترسی ندارید.');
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

      let message = `🏆 **رتبه‌بندی سحرخیزان امروز (${dateHeader}):**\n\n`;
      rankings.forEach((record, index) => {
        const timePart = record.formattedDate.split(',')[1] || '---';
        let medal =
          index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : '▫️';
        message += `${medal} **${index + 1}.** ${
          record.name
        } ➡️ ⏰ ${timePart.trim()}\n`;
      });
      await ctx.reply(message, { parse_mode: 'Markdown' });
    } catch (error) {
      console.error('Ranking Command Error:', error);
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

  // من بیدارم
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
