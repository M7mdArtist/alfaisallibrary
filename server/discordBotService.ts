/**
 * Discord Bot Service for Koha School Library ILS
 * Interacts directly with Discord REST API v10 using a Bot Token.
 * Automates creating and maintaining the 'مكتبة الفيصل' category and specialized logging channels.
 */

interface DiscordEmbedField {
  name: string;
  value: string;
  inline?: boolean;
}

export interface DiscordEmbed {
  title?: string;
  description?: string;
  url?: string;
  color?: number;
  fields?: DiscordEmbedField[];
  author?: { name: string; icon_url?: string };
  footer?: { text: string; icon_url?: string };
  timestamp?: string;
}

export interface BotChannelMap {
  categoryId: string;
  loans: string;
  books: string;
  patrons: string;
  backups: string;
}

const DISCORD_API_BASE = 'https://discord.com/api/v10';

function getBotHeaders(botToken: string, isJson: boolean = true) {
  const cleanToken = botToken.trim().replace(/^Bot\s+/i, '');
  const headers: Record<string, string> = {
    Authorization: `Bot ${cleanToken}`,
    'User-Agent': 'KohaFaisalLibraryBot/1.0',
  };
  if (isJson) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

/**
 * Validates the bot token and verifies the bot is a member of the target guild.
 */
export async function validateBotAccess(
  botToken: string,
  guildId: string
): Promise<{ success: boolean; botUser?: any; guild?: any; error?: string }> {
  try {
    const cleanToken = botToken.trim().replace(/^Bot\s+/i, '');
    const cleanGuildId = guildId.trim();

    if (!cleanToken) {
      return { success: false, error: 'رمز توكن البوت غير محدد' };
    }
    if (!cleanGuildId) {
      return { success: false, error: 'معرف السيرفر (Guild ID) غير محدد' };
    }

    // 1. Fetch bot self profile
    const botRes = await fetch(`${DISCORD_API_BASE}/users/@me`, {
      headers: getBotHeaders(cleanToken),
    });

    if (!botRes.ok) {
      const errText = await botRes.text();
      return {
        success: false,
        error: `توكن البوت غير صحيح أو منتهي الصلاحية (${botRes.status}): ${errText}`,
      };
    }
    const botUser = await botRes.json();

    // 2. Fetch target guild
    const guildRes = await fetch(`${DISCORD_API_BASE}/guilds/${cleanGuildId}`, {
      headers: getBotHeaders(cleanToken),
    });

    if (!guildRes.ok) {
      return {
        success: false,
        error: `البوت غير موجود في هذا السيرفر أو أن معرف السيرفر غير صحيح (تأكد من دعوة البوت للسيرفر أولاً ومنحه صلاحيات Manage Channels).`,
      };
    }
    const guild = await guildRes.json();

    return { success: true, botUser, guild };
  } catch (err: any) {
    return { success: false, error: err.message || 'فشل الاتصال بـ Discord API' };
  }
}

/**
 * Checks for existing 'مكتبة الفيصل' category and sub-channels.
 * Creates missing ones without duplicating existing channels.
 */
export async function setupGuildChannels(
  botToken: string,
  guildId: string
): Promise<{
  success: boolean;
  category?: any;
  channels?: BotChannelMap;
  createdChannels?: string[];
  existingChannels?: string[];
  error?: string;
}> {
  try {
    const cleanToken = botToken.trim().replace(/^Bot\s+/i, '');
    const cleanGuildId = guildId.trim();

    // 1. Validate credentials
    const access = await validateBotAccess(cleanToken, cleanGuildId);
    if (!access.success) {
      return { success: false, error: access.error };
    }

    // 2. Fetch all channels in the guild
    const channelsRes = await fetch(`${DISCORD_API_BASE}/guilds/${cleanGuildId}/channels`, {
      headers: getBotHeaders(cleanToken),
    });

    if (!channelsRes.ok) {
      return {
        success: false,
        error: `تعذر جلب قنوات السيرفر. تأكد من امتلاك البوت لصلاحية Administrator أو Manage Channels.`,
      };
    }

    const allChannels: any[] = await channelsRes.json();

    // 3. Find or Create Category "مكتبة الفيصل"
    // Type 4 = GUILD_CATEGORY
    const categoryName = '📁 مكتبة الفيصل';
    let targetCategory = allChannels.find(
      (c) =>
        c.type === 4 &&
        (c.name === categoryName ||
          c.name === 'مكتبة الفيصل' ||
          c.name.includes('مكتبة الفيصل') ||
          c.name.includes('مكتبة-الفيصل'))
    );

    let categoryCreated = false;
    if (!targetCategory) {
      const createCatRes = await fetch(`${DISCORD_API_BASE}/guilds/${cleanGuildId}/channels`, {
        method: 'POST',
        headers: getBotHeaders(cleanToken),
        body: JSON.stringify({
          name: categoryName,
          type: 4, // Category
        }),
      });

      if (!createCatRes.ok) {
        const catErr = await createCatRes.text();
        return {
          success: false,
          error: `فشل إنشاء تصنيف "مكتبة الفيصل" في السيرفر: ${catErr}. تأكد من صلاحية Manage Channels.`,
        };
      }
      targetCategory = await createCatRes.json();
      categoryCreated = true;
    }

    const categoryId = targetCategory.id;

    // 4. Define the 4 specialized logging channels
    const requiredChannels = [
      {
        key: 'loans',
        name: 'سجلات-الإعارة',
        topic: 'سجلات الإعارة والاسترجاع والتمديد اليومية لمركز مصادر التعلم',
      },
      {
        key: 'books',
        name: 'سجلات-الكتب',
        topic: 'سجلات فهرسة وإضافة الكتب وتعديل النسخ ورموز الباركود',
      },
      {
        key: 'patrons',
        name: 'سجلات-المستعيرين',
        topic: 'سجلات حسابات الطلاب والمعلمين وعمليات تسجيل الدخول وتغيير الصلاحيات',
      },
      {
        key: 'backups',
        name: 'النسخ-الاحتياطي',
        topic: 'ملفات النسخ الاحتياطي اليومية وتنبيهات سلامة النظام وفحص قواعد البيانات',
      },
    ];

    const channelMap: BotChannelMap = {
      categoryId,
      loans: '',
      books: '',
      patrons: '',
      backups: '',
    };

    const createdList: string[] = [];
    const existingList: string[] = [];

    // 5. Inspect existing channels under this category to avoid duplication
    for (const req of requiredChannels) {
      // Find matching channel under the category (by parent_id and name or close match)
      const existing = allChannels.find(
        (c) =>
          c.type === 0 &&
          (c.parent_id === categoryId || c.name === req.name) &&
          (c.name.includes(req.name) || req.name.includes(c.name))
      );

      if (existing) {
        channelMap[req.key as keyof BotChannelMap] = existing.id;
        existingList.push(`#${existing.name}`);

        // If it was outside the category, move it into the category
        if (existing.parent_id !== categoryId) {
          await fetch(`${DISCORD_API_BASE}/channels/${existing.id}`, {
            method: 'PATCH',
            headers: getBotHeaders(cleanToken),
            body: JSON.stringify({ parent_id: categoryId }),
          }).catch(() => {});
        }
      } else {
        // Create the missing channel under the category
        const createChanRes = await fetch(`${DISCORD_API_BASE}/guilds/${cleanGuildId}/channels`, {
          method: 'POST',
          headers: getBotHeaders(cleanToken),
          body: JSON.stringify({
            name: req.name,
            type: 0, // Guild Text Channel
            parent_id: categoryId,
            topic: req.topic,
          }),
        });

        if (createChanRes.ok) {
          const created = await createChanRes.json();
          channelMap[req.key as keyof BotChannelMap] = created.id;
          createdList.push(`#${req.name}`);

          // Send an initial welcome message to the new channel
          await sendBotChannelMessage(
            cleanToken,
            created.id,
            '',
            [
              {
                title: `✨ تم تفعيل قناة #${req.name}`,
                description: `تم ربط هذه القناة بنجاح بنظام **مكتبة ثانوية الفيصل** لتلقي ${req.topic}.`,
                color: 0x3b82f6, // Blue
                fields: [
                  { name: '📍 التصنيف', value: '📁 مكتبة الفيصل', inline: true },
                  { name: '⚙️ الحالة', value: 'متصل وجاهز لاستقبال السجلات', inline: true },
                ],
                footer: { text: 'نظام كوها المكتبي المدرسي • بوت ديسكورد' },
                timestamp: new Date().toISOString(),
              },
            ]
          ).catch(() => {});
        } else {
          const chanErr = await createChanRes.text();
          console.error(`Failed to create channel ${req.name}:`, chanErr);
        }
      }
    }

    return {
      success: true,
      category: targetCategory,
      channels: channelMap,
      createdChannels: createdList,
      existingChannels: existingList,
    };
  } catch (err: any) {
    return { success: false, error: err.message || 'خطأ أثناء تهيئة قنوات ديسكورد' };
  }
}

/**
 * Sends a message or file attachment to a specific Discord channel via the Bot token.
 */
export async function sendBotChannelMessage(
  botToken: string,
  channelId: string,
  content: string,
  embeds?: DiscordEmbed[],
  fileAttachment?: { filename: string; content: string }
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  try {
    const cleanToken = botToken.trim().replace(/^Bot\s+/i, '');
    const cleanChannelId = channelId.trim();

    if (!cleanToken || !cleanChannelId) {
      return { success: false, error: 'توكن البوت أو معرف القناة مفقود' };
    }

    if (fileAttachment) {
      // Build multipart/form-data payload for file upload
      const boundary = '----DiscordBotBoundary' + Math.random().toString(36).substring(2);
      const payloadJson = JSON.stringify({
        content: content || undefined,
        embeds: embeds || [],
      });

      const parts: Buffer[] = [];

      // JSON payload part
      parts.push(
        Buffer.from(
          `--${boundary}\r\n` +
            `Content-Disposition: form-data; name="payload_json"\r\n` +
            `Content-Type: application/json\r\n\r\n` +
            `${payloadJson}\r\n`
        )
      );

      // File attachment part
      parts.push(
        Buffer.from(
          `--${boundary}\r\n` +
            `Content-Disposition: form-data; name="files[0]"; filename="${fileAttachment.filename}"\r\n` +
            `Content-Type: application/json; charset=utf-8\r\n\r\n`
        )
      );
      parts.push(Buffer.from(fileAttachment.content, 'utf-8'));
      parts.push(Buffer.from(`\r\n--${boundary}--\r\n`));

      const bodyBuffer = Buffer.concat(parts);

      const res = await fetch(`${DISCORD_API_BASE}/channels/${cleanChannelId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bot ${cleanToken}`,
          'User-Agent': 'KohaFaisalLibraryBot/1.0',
          'Content-Type': `multipart/form-data; boundary=${boundary}`,
        },
        body: bodyBuffer,
      });

      if (!res.ok) {
        const errText = await res.text();
        return { success: false, error: `فشل إرسال الملف إلى القناة (${res.status}): ${errText}` };
      }

      const data = await res.json();
      return { success: true, messageId: data.id };
    } else {
      // Standard JSON message
      const res = await fetch(`${DISCORD_API_BASE}/channels/${cleanChannelId}/messages`, {
        method: 'POST',
        headers: getBotHeaders(cleanToken, true),
        body: JSON.stringify({
          content: content || undefined,
          embeds: embeds || [],
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        return { success: false, error: `فشل إرسال الرسالة إلى القناة (${res.status}): ${errText}` };
      }

      const data = await res.json();
      return { success: true, messageId: data.id };
    }
  } catch (err: any) {
    return { success: false, error: err.message || 'خطأ أثناء الإرسال إلى قناة ديسكورد' };
  }
}

/**
 * Smart dispatcher: routes any system audit log to the corresponding channel.
 */
export async function routeLogToBotChannel(
  botToken: string,
  channels: Partial<BotChannelMap>,
  log: any
): Promise<void> {
  try {
    if (!botToken) return;

    // Respect stealth policy: do not leak super admin actions directly to Discord
    if (log.actor_role === 'admin') {
      return;
    }

    const action = log.action_type || '';
    let targetChannelId = '';
    let embedColor = 0x3b82f6; // Blue default
    let channelTitle = 'سجل نظام المكتبة';

    if (
      action.startsWith('loan_') ||
      action.startsWith('circulation_') ||
      action.includes('borrow') ||
      action.includes('return') ||
      action.includes('renew')
    ) {
      targetChannelId = channels.loans || '';
      embedColor = action.includes('return') ? 0x10b981 : action.includes('borrow') ? 0x6366f1 : 0xf59e0b;
      channelTitle = '📖 حركة الإعارة والتداول';
    } else if (
      action.startsWith('book_') ||
      action.startsWith('catalog_') ||
      action.includes('book')
    ) {
      targetChannelId = channels.books || '';
      embedColor = action.includes('delete') ? 0xef4444 : 0x06b6d4;
      channelTitle = '📚 فهرسة وسجلات الكتب';
    } else if (
      action.startsWith('patron_') ||
      action.startsWith('user_') ||
      action.includes('login') ||
      action.includes('register')
    ) {
      targetChannelId = channels.patrons || '';
      embedColor = 0x8b5cf6; // Purple
      channelTitle = '👥 سجلات المستعيرين والحسابات';
    } else {
      targetChannelId = channels.backups || channels.loans || '';
      embedColor = 0x64748b; // Slate
      channelTitle = '⚙️ سجلات النظام العامة';
    }

    if (!targetChannelId) return;

    const summary = log.details?.summary || log.action_type;
    const actorName = log.actor_name || 'مستخدم النظام';
    const actorRole =
      log.actor_role === 'manager'
        ? 'مسؤول المكتبة'
        : log.actor_role === 'librarian'
        ? 'أمين المكتبة'
        : log.actor_role === 'teacher'
        ? 'معلم'
        : 'طالب';

    const embed: DiscordEmbed = {
      title: channelTitle,
      description: summary,
      color: embedColor,
      fields: [
        { name: '👤 المنفذ', value: `${actorName} (${actorRole})`, inline: true },
        { name: '🎯 الهدف', value: log.target_title || log.target_type || '-', inline: true },
        { name: '🕒 التوقيت', value: new Date().toLocaleTimeString('ar-SA'), inline: true },
      ],
      footer: { text: 'مركز مصادر التعلم • ثانوية الفيصل' },
      timestamp: new Date().toISOString(),
    };

    await sendBotChannelMessage(botToken, targetChannelId, '', [embed]);
  } catch (err) {
    console.error('[DISCORD_BOT_LOG] Dispatch failed:', err);
  }
}
