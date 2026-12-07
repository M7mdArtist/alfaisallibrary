/**
 * Discord Bot Service for Koha School Library ILS
 * - Interacts with Discord REST API v10 (setup channels, send rich embeds & backups)
 * - Maintains a persistent Discord Gateway v10 WebSocket connection so the bot stays Always Online
 * - Routes every library audit log to its dedicated text channel under '📁 مكتبة الفيصل'
 */

import WebSocket from 'ws';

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
  image?: { url: string };
  thumbnail?: { url: string };
  author?: { name: string; icon_url?: string };
  footer?: { text: string; icon_url?: string };
  timestamp?: string;
}

export interface BotChannelMap {
  categoryId: string;
  loans: string;
  requests: string;
  returns: string;
  books: string;
  categories: string;
  patrons: string;
  security: string;
  system: string;
  backups: string;
}

export interface DiscordChannelSpec {
  key: Exclude<keyof BotChannelMap, 'categoryId'>;
  name: string;
  aliases?: string[];
  topic: string;
}

export const DISCORD_REQUIRED_CHANNELS: DiscordChannelSpec[] = [
  {
    key: 'loans',
    name: 'سجلات-الإعارة',
    topic: 'سجلات الإعارة الفورية وحركة تداول الكتب في مركز مصادر التعلم',
  },
  {
    key: 'requests',
    name: 'طلبات-الاستعارة',
    topic: 'طلبات الاستعارة الجديدة من الطلاب وقرارات الاعتماد أو الرفض',
  },
  {
    key: 'returns',
    name: 'الإرجاع-والتمديد',
    topic: 'سجلات استلام وإرجاع الكتب وتمديد فترات الإعارة وتنبيهات التأخير',
  },
  {
    key: 'books',
    name: 'سجلات-الكتب',
    topic: 'سجلات فهرسة وإضافة الكتب وتعديل النسخ والحذف والاستيراد من قوقل شيت',
  },
  {
    key: 'categories',
    name: 'الأقسام-والتصنيفات',
    topic: 'سجلات إنشاء وتعديل وحذف الأقسام والتصنيفات في المكتبة',
  },
  {
    key: 'patrons',
    name: 'سجلات-المستعيرين',
    topic: 'سجلات حسابات الطلاب والمعلمين والإداريين (إنشاء، تعديل، إيقاف، حذف)',
  },
  {
    key: 'security',
    name: 'الأمان-وتسجيل-الدخول',
    topic: 'سجلات تسجيل الدخول للنظام وتغيير كلمات المرور وفك قفل أجهزة البحث',
  },
  {
    key: 'system',
    name: 'إعدادات-النظام',
    topic: 'سجلات تعديل قواعد الإعارة والمظهر وإعدادات النظام واستعادة النسخ',
  },
  {
    key: 'backups',
    name: 'النسخ-الاحتياطي',
    topic: 'ملفات النسخ الاحتياطي اليومية والتجريبية وتقارير سلامة النظام',
  },
];

const DISCORD_API_BASE = 'https://discord.com/api/v10';
const DEFAULT_GATEWAY_URL = 'wss://gateway.discord.gg/?v=10&encoding=json';

function cleanBotToken(botToken: string): string {
  return String(botToken || '').trim().replace(/^Bot\s+/i, '');
}

function getBotHeaders(botToken: string, isJson: boolean = true) {
  const cleanToken = cleanBotToken(botToken);
  const headers: Record<string, string> = {
    Authorization: `Bot ${cleanToken}`,
    'User-Agent': 'KohaFaisalLibraryBot/2.0',
  };
  if (isJson) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ============================================================================
// Persistent Discord Gateway Client (Always Online Presence)
// ============================================================================

export interface DiscordGatewayStatus {
  state: 'disconnected' | 'connecting' | 'online' | 'reconnecting' | 'error';
  connected: boolean;
  botTag: string | null;
  botId: string | null;
  latencyMs: number | null;
  connectedSince: string | null;
  lastHeartbeatAt: string | null;
  reconnectAttempts: number;
  lastError: string | null;
}

class DiscordGatewayManager {
  private ws: WebSocket | null = null;
  private token: string = '';
  private gatewayUrl: string = DEFAULT_GATEWAY_URL;
  private resumeGatewayUrl: string | null = null;
  private sessionId: string | null = null;
  private lastSequence: number | null = null;

  private heartbeatTimer: NodeJS.Timeout | null = null;
  private initialHeartbeatTimer: NodeJS.Timeout | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;

  private heartbeatAcked: boolean = true;
  private lastHeartbeatSentAt: number = 0;
  private shouldRun: boolean = false;
  private isConnecting: boolean = false;

  private status: DiscordGatewayStatus = {
    state: 'disconnected',
    connected: false,
    botTag: null,
    botId: null,
    latencyMs: null,
    connectedSince: null,
    lastHeartbeatAt: null,
    reconnectAttempts: 0,
    lastError: null,
  };

  public getStatus(): DiscordGatewayStatus {
    return { ...this.status };
  }

  public syncToken(rawToken?: string) {
    const nextToken = cleanBotToken(rawToken || '');

    if (!nextToken) {
      this.stop();
      return;
    }

    // Already running or connecting with this exact token
    if (
      this.shouldRun &&
      this.token === nextToken &&
      (this.status.state === 'online' || this.status.state === 'connecting' || this.isConnecting)
    ) {
      return;
    }

    // Token changed or wasn't running -> restart cleanly
    if (this.token !== nextToken) {
      this.sessionId = null;
      this.resumeGatewayUrl = null;
      this.lastSequence = null;
      this.status.reconnectAttempts = 0;
      this.status.lastError = null;
    }

    this.token = nextToken;
    this.shouldRun = true;
    this.status.reconnectAttempts = 0;
    this.status.lastError = null;

    this.clearTimers();
    this.closeSocket(1000, 'Token sync restart');
    this.connect(false);
  }

  public stop() {
    this.shouldRun = false;
    this.token = '';
    this.sessionId = null;
    this.resumeGatewayUrl = null;
    this.lastSequence = null;
    this.clearTimers();
    this.closeSocket(1000, 'Stopped');
    this.status = {
      state: 'disconnected',
      connected: false,
      botTag: null,
      botId: null,
      latencyMs: null,
      connectedSince: null,
      lastHeartbeatAt: null,
      reconnectAttempts: 0,
      lastError: null,
    };
  }

  private clearTimers() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.initialHeartbeatTimer) {
      clearTimeout(this.initialHeartbeatTimer);
      this.initialHeartbeatTimer = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private closeSocket(code: number = 1000, reason: string = 'Closing') {
    if (this.ws) {
      try {
        this.ws.removeAllListeners();
        if (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) {
          this.ws.close(code, reason);
        } else {
          this.ws.terminate();
        }
      } catch {
        try {
          this.ws.terminate();
        } catch {}
      }
      this.ws = null;
    }
  }

  private async resolveGatewayUrl(): Promise<{ ok: boolean; url: string; fatal?: boolean; error?: string }> {
    try {
      const res = await fetch(`${DISCORD_API_BASE}/gateway/bot`, {
        headers: getBotHeaders(this.token, false),
      });

      if (res.status === 401 || res.status === 403) {
        return {
          ok: false,
          url: DEFAULT_GATEWAY_URL,
          fatal: true,
          error: 'توكن البوت غير صالح أو مرفوض من ديسكورد (401)',
        };
      }

      if (res.ok) {
        const data = await res.json();
        if (data?.url) {
          const base = String(data.url).replace(/\/$/, '');
          return { ok: true, url: `${base}/?v=10&encoding=json` };
        }
      }
    } catch (err: any) {
      return { ok: true, url: DEFAULT_GATEWAY_URL, error: err.message };
    }
    return { ok: true, url: DEFAULT_GATEWAY_URL };
  }

  private async connect(useResume: boolean) {
    if (!this.shouldRun || !this.token || this.isConnecting) return;
    this.isConnecting = true;
    this.clearTimers();
    this.status.state = this.status.reconnectAttempts > 0 ? 'reconnecting' : 'connecting';
    this.status.connected = false;

    try {
      let targetUrl = DEFAULT_GATEWAY_URL;
      if (useResume && this.resumeGatewayUrl) {
        const base = this.resumeGatewayUrl.replace(/\/$/, '');
        targetUrl = base.includes('?') ? base : `${base}/?v=10&encoding=json`;
      } else {
        const gw = await this.resolveGatewayUrl();
        if (!gw.ok && gw.fatal) {
          this.status.state = 'error';
          this.status.connected = false;
          this.status.lastError = gw.error || 'توكن البوت غير صالح';
          this.shouldRun = false;
          this.isConnecting = false;
          console.error(`[DISCORD_GATEWAY] ❌ ${this.status.lastError}`);
          return;
        }
        targetUrl = gw.url;
        this.gatewayUrl = targetUrl;
      }

      if (!this.shouldRun) {
        this.isConnecting = false;
        return;
      }

      const socket = new WebSocket(targetUrl, {
        headers: {
          'User-Agent': 'KohaFaisalLibraryBot/2.0',
        },
      });
      this.ws = socket;

      socket.on('open', () => {
        this.isConnecting = false;
        this.heartbeatAcked = true;
      });

      socket.on('message', (raw) => {
        this.handlePayload(raw.toString());
      });

      socket.on('error', (err) => {
        this.isConnecting = false;
        this.status.lastError = err?.message || 'خطأ في اتصال Gateway';
        console.warn('[DISCORD_GATEWAY] WebSocket error:', this.status.lastError);
      });

      socket.on('close', (code, reasonBuf) => {
        this.isConnecting = false;
        if (this.heartbeatTimer) {
          clearInterval(this.heartbeatTimer);
          this.heartbeatTimer = null;
        }
        if (this.initialHeartbeatTimer) {
          clearTimeout(this.initialHeartbeatTimer);
          this.initialHeartbeatTimer = null;
        }

        const reason = reasonBuf ? reasonBuf.toString() : '';
        this.status.connected = false;

        if (!this.shouldRun) {
          this.status.state = 'disconnected';
          return;
        }

        // Fatal Gateway close codes that should NOT retry blindly
        if (code === 4004 || code === 4010 || code === 4011 || code === 4013 || code === 4014) {
          this.shouldRun = false;
          this.status.state = 'error';
          this.status.lastError =
            code === 4004
              ? 'فشل المصادقة: توكن البوت غير صحيح (4004)'
              : code === 4014
              ? 'صلاحيات Gateway Intents غير مفعلة للبوت (4014)'
              : `تم إغلاق اتصال ديسكورد برمز ${code}${reason ? `: ${reason}` : ''}`;
          console.error(`[DISCORD_GATEWAY] ❌ Fatal close (${code}): ${this.status.lastError}`);
          return;
        }

        // Non-resumable close codes -> reset session
        if (code === 4007 || code === 4009 || code === 1000) {
          this.sessionId = null;
          this.lastSequence = null;
        }

        this.scheduleReconnect(code === 4007 || code === 4009 ? false : Boolean(this.sessionId));
      });
    } catch (err: any) {
      this.isConnecting = false;
      this.status.lastError = err?.message || 'تعذر بدء اتصال ديسكورد';
      this.scheduleReconnect(false);
    }
  }

  private scheduleReconnect(tryResume: boolean) {
    if (!this.shouldRun || !this.token) return;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
    }
    this.status.reconnectAttempts += 1;
    this.status.state = 'reconnecting';
    const delayMs = Math.min(30000, Math.round(2500 * Math.pow(1.4, Math.min(this.status.reconnectAttempts - 1, 7))));
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect(tryResume);
    }, delayMs);
  }

  private sendJson(payload: any) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(payload));
      } catch (err: any) {
        console.warn('[DISCORD_GATEWAY] Send error:', err?.message);
      }
    }
  }

  private sendHeartbeat() {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    if (!this.heartbeatAcked) {
      // Zombie connection detected -> terminate and reconnect
      console.warn('[DISCORD_GATEWAY] Heartbeat ACK timeout (zombie socket). Reconnecting...');
      this.closeSocket(4000, 'Heartbeat ACK timeout');
      this.scheduleReconnect(Boolean(this.sessionId));
      return;
    }

    this.heartbeatAcked = false;
    this.lastHeartbeatSentAt = Date.now();
    this.sendJson({ op: 1, d: this.lastSequence });
  }

  private sendIdentify() {
    // Intents: 1 = GUILDS (unprivileged, never causes 4014 error)
    this.sendJson({
      op: 2,
      d: {
        token: this.token,
        intents: 1,
        properties: {
          os: process.platform || 'linux',
          browser: 'koha-faisal-library',
          device: 'koha-faisal-library',
        },
        presence: {
          status: 'online',
          afk: false,
          activities: [
            {
              name: 'مكتبة ثانوية الفيصل',
              type: 3, // Watching
            },
          ],
        },
      },
    });
  }

  private sendResume() {
    this.sendJson({
      op: 6,
      d: {
        token: this.token,
        session_id: this.sessionId,
        seq: this.lastSequence,
      },
    });
  }

  private handlePayload(raw: string) {
    let payload: any;
    try {
      payload = JSON.parse(raw);
    } catch {
      return;
    }

    if (payload.s !== null && payload.s !== undefined) {
      this.lastSequence = payload.s;
    }

    switch (payload.op) {
      case 10: {
        // HELLO
        const interval = Number(payload.d?.heartbeat_interval) || 41250;
        if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
        if (this.initialHeartbeatTimer) clearTimeout(this.initialHeartbeatTimer);

        this.heartbeatAcked = true;
        const jitter = Math.floor(interval * (0.2 + Math.random() * 0.4));
        this.initialHeartbeatTimer = setTimeout(() => {
          this.sendHeartbeat();
          this.heartbeatTimer = setInterval(() => this.sendHeartbeat(), interval);
        }, jitter);

        if (this.sessionId && this.lastSequence !== null) {
          this.sendResume();
        } else {
          this.sendIdentify();
        }
        break;
      }

      case 11: {
        // HEARTBEAT ACK
        this.heartbeatAcked = true;
        this.status.lastHeartbeatAt = new Date().toISOString();
        if (this.lastHeartbeatSentAt > 0) {
          this.status.latencyMs = Date.now() - this.lastHeartbeatSentAt;
        }
        break;
      }

      case 1: {
        // HEARTBEAT REQUESTED BY SERVER
        this.heartbeatAcked = true;
        this.sendHeartbeat();
        break;
      }

      case 7: {
        // RECONNECT REQUESTED
        console.log('[DISCORD_GATEWAY] Reconnect requested by Discord (OP 7).');
        this.closeSocket(4000, 'OP 7 Reconnect');
        this.scheduleReconnect(Boolean(this.sessionId));
        break;
      }

      case 9: {
        // INVALID SESSION
        const resumable = Boolean(payload.d);
        if (!resumable) {
          this.sessionId = null;
          this.lastSequence = null;
        }
        setTimeout(() => {
          if (!this.shouldRun) return;
          if (resumable && this.sessionId) {
            this.sendResume();
          } else {
            this.sendIdentify();
          }
        }, 1500 + Math.floor(Math.random() * 1500));
        break;
      }

      case 0: {
        // DISPATCH
        if (payload.t === 'READY') {
          this.sessionId = payload.d?.session_id || null;
          this.resumeGatewayUrl = payload.d?.resume_gateway_url || this.gatewayUrl;
          const user = payload.d?.user;
          this.status.state = 'online';
          this.status.connected = true;
          this.status.botId = user?.id || null;
          this.status.botTag = user
            ? user.discriminator && user.discriminator !== '0'
              ? `${user.username}#${user.discriminator}`
              : user.username
            : null;
          this.status.connectedSince = new Date().toISOString();
          this.status.reconnectAttempts = 0;
          this.status.lastError = null;
          console.log(`[DISCORD_GATEWAY] 🟢 Bot is now ONLINE as ${this.status.botTag || 'Discord Bot'}`);
        } else if (payload.t === 'RESUMED') {
          this.status.state = 'online';
          this.status.connected = true;
          this.status.reconnectAttempts = 0;
          this.status.lastError = null;
          console.log('[DISCORD_GATEWAY] 🟢 Session RESUMED — Bot is ONLINE.');
        }
        break;
      }
    }
  }
}

const gatewayManager = new DiscordGatewayManager();

export function syncDiscordGateway(botToken?: string) {
  gatewayManager.syncToken(botToken);
}

export function getDiscordGatewayStatus(): DiscordGatewayStatus {
  return gatewayManager.getStatus();
}

// ============================================================================
// REST API Helpers & Channel Setup
// ============================================================================

/**
 * Validates the bot token and verifies the bot is a member of the target guild.
 */
export async function validateBotAccess(
  botToken: string,
  guildId: string
): Promise<{ success: boolean; botUser?: any; guild?: any; error?: string }> {
  try {
    const cleanToken = cleanBotToken(botToken);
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
 * Checks for existing 'مكتبة الفيصل' category and all specialized sub-channels.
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
    const cleanToken = cleanBotToken(botToken);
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

    // 3. Find or Create Category "مكتبة الفيصل" (Type 4 = GUILD_CATEGORY)
    const categoryName = '📁 مكتبة الفيصل';
    let targetCategory = allChannels.find(
      (c) =>
        c.type === 4 &&
        (c.name === categoryName ||
          c.name === 'مكتبة الفيصل' ||
          c.name.includes('مكتبة الفيصل') ||
          c.name.includes('مكتبة-الفيصل'))
    );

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
    }

    const categoryId = targetCategory.id;

    const channelMap: BotChannelMap = {
      categoryId,
      loans: '',
      requests: '',
      returns: '',
      books: '',
      categories: '',
      patrons: '',
      security: '',
      system: '',
      backups: '',
    };

    const createdList: string[] = [];
    const existingList: string[] = [];

    // 4. Inspect existing channels under this category to avoid duplication
    for (const req of DISCORD_REQUIRED_CHANNELS) {
      const candidateNames = [req.name, ...(req.aliases || [])];
      const existing = allChannels.find(
        (c) =>
          c.type === 0 &&
          (c.parent_id === categoryId || candidateNames.includes(c.name)) &&
          candidateNames.some((n) => c.name === n || c.name.includes(n))
      );

      if (existing) {
        channelMap[req.key] = existing.id;
        existingList.push(`#${existing.name}`);

        // Move into the category if it was outside
        if (existing.parent_id !== categoryId) {
          await fetch(`${DISCORD_API_BASE}/channels/${existing.id}`, {
            method: 'PATCH',
            headers: getBotHeaders(cleanToken),
            body: JSON.stringify({ parent_id: categoryId }),
          }).catch(() => {});
        }
      } else {
        // Create missing channel under the category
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
          channelMap[req.key] = created.id;
          createdList.push(`#${req.name}`);

          await sendBotChannelMessage(
            cleanToken,
            created.id,
            '',
            [
              {
                title: `✨ تم تفعيل قناة #${req.name}`,
                description: `تم ربط هذه القناة بنجاح بنظام **مكتبة ثانوية الفيصل** لتلقي: ${req.topic}.`,
                color: 0x3b82f6,
                fields: [
                  { name: '📍 التصنيف', value: '📁 مكتبة الفيصل', inline: true },
                  { name: '⚙️ الحالة', value: 'متصل وجاهز لاستقبال السجلات', inline: true },
                ],
                footer: { text: 'نظام كوها المكتبي المدرسي • بوت ديسكورد' },
                timestamp: new Date().toISOString(),
              },
            ]
          ).catch(() => {});

          // Small pause to avoid Discord rate limits when creating several channels at once
          await sleep(250);
        } else {
          const chanErr = await createChanRes.text();
          console.error(`Failed to create channel ${req.name}:`, chanErr);
        }
      }
    }

    // Ensure the bot comes online immediately via Gateway
    syncDiscordGateway(cleanToken);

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
    const cleanToken = cleanBotToken(botToken);
    const cleanChannelId = channelId.trim();

    if (!cleanToken || !cleanChannelId) {
      return { success: false, error: 'توكن البوت أو معرف القناة مفقود' };
    }

    if (fileAttachment) {
      const boundary = '----DiscordBotBoundary' + Math.random().toString(36).substring(2);
      const payloadJson = JSON.stringify({
        content: content || undefined,
        embeds: embeds || [],
      });

      const parts: Buffer[] = [];
      parts.push(
        Buffer.from(
          `--${boundary}\r\n` +
            `Content-Disposition: form-data; name="payload_json"\r\n` +
            `Content-Type: application/json\r\n\r\n` +
            `${payloadJson}\r\n`
        )
      );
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
          'User-Agent': 'KohaFaisalLibraryBot/2.0',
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

function getArabicRoleLabel(role?: string): string {
  switch (role) {
    case 'admin':
      return 'المشرف العام';
    case 'manager':
      return 'مسؤول المكتبة';
    case 'librarian':
      return 'أمين / موظف إعارة';
    case 'teacher':
      return 'معلم';
    case 'student':
      return 'طالب مستعير';
    case 'search_only':
      return 'جهاز بحث فقط';
    default:
      return 'النظام';
  }
}

/**
 * Smart dispatcher: routes any system audit log to its dedicated text channel
 * (with automatic fallback to the 4 base channels if newer channels aren't set up yet).
 */
export async function routeLogToBotChannel(
  botToken: string,
  channels: Partial<BotChannelMap>,
  log: any
): Promise<void> {
  try {
    const cleanToken = cleanBotToken(botToken);
    if (!cleanToken) return;

    const action: string = log.action_type || '';
    const details = log.details || {};
    let targetChannelId = '';
    let embedColor = 0x3b82f6;
    let channelTitle = '📋 سجل نظام المكتبة';

    if (action.startsWith('borrow_request_')) {
      targetChannelId = channels.requests || channels.loans || '';
      if (action === 'borrow_request_approved') {
        embedColor = 0x10b981; // Emerald
        channelTitle = '✅ اعتماد وقبول طلب استعارة';
      } else if (action === 'borrow_request_rejected') {
        embedColor = 0xef4444; // Red
        channelTitle = '❌ رفض طلب استعارة';
      } else {
        embedColor = 0x3b82f6; // Blue
        channelTitle = '📨 طلب استعارة جديد';
      }
    } else if (action === 'book_returned' || action === 'loan_renewed') {
      targetChannelId = channels.returns || channels.loans || '';
      if (action === 'book_returned') {
        embedColor = details.is_overdue ? 0xf97316 : 0x14b8a6; // Orange if overdue, Teal if on time
        channelTitle = details.is_overdue ? '⚠️ استلام وإرجاع كتاب (متأخر)' : '📥 استلام وإرجاع كتاب';
      } else {
        embedColor = 0xf59e0b; // Amber
        channelTitle = '🔄 تجديد وتمديد إعارة';
      }
    } else if (action === 'book_borrowed' || action.startsWith('loan_') || action.startsWith('circulation_')) {
      targetChannelId = channels.loans || '';
      embedColor = 0x6366f1; // Indigo
      channelTitle = '📖 إعارة كتاب من المكتب';
    } else if (action.startsWith('category_')) {
      targetChannelId = channels.categories || channels.books || '';
      embedColor = action === 'category_deleted' ? 0xef4444 : 0x8b5cf6;
      channelTitle =
        action === 'category_created'
          ? '🏷️ إنشاء تصنيف جديد'
          : action === 'category_updated'
          ? '🏷️ تعديل تصنيف'
          : '🗑️ حذف تصنيف';
    } else if (action.startsWith('magazine_')) {
      targetChannelId = channels.books || channels.system || '';
      embedColor =
        action === 'magazine_deleted' || action === 'magazine_quote_deleted'
          ? 0xef4444
          : action === 'magazine_featured' || action === 'magazine_quote_settings_updated'
          ? 0xf59e0b
          : action === 'magazine_quote_created'
          ? 0x10b981
          : action === 'magazine_quote_updated'
          ? 0x6366f1
          : action === 'magazine_downloaded'
          ? 0x0ea5e9
          : 0x2563eb;
      channelTitle =
        action === 'magazine_uploaded'
          ? '📰 نشر إصدار مجلة الفيصل'
          : action === 'magazine_updated'
          ? '✏️ تعديل إصدار مجلة الفيصل'
          : action === 'magazine_featured'
          ? '⭐ تمييز إصدار مجلة الفيصل'
          : action === 'magazine_deleted'
          ? '🗑️ حذف إصدار مجلة الفيصل'
          : action === 'magazine_quote_created'
          ? '💬 تسجيل اقتباس جديد لمجلة الفيصل'
          : action === 'magazine_quote_updated'
          ? '👁️ تحديث حالة اقتباس مجلة الفيصل'
          : action === 'magazine_quote_deleted'
          ? '🗑️ حذف اقتباس مجلة الفيصل'
          : action === 'magazine_quote_settings_updated'
          ? '⚙️ تحديث إعدادات اقتباسات مجلة الفيصل'
          : '📥 تحميل إصدار مجلة الفيصل (PDF)';
    } else if (action === 'book_saved_toggled') {
      targetChannelId = channels.books || '';
      embedColor = 0xec4899;
      channelTitle = '🔖 تحديث المفضلة / القراءة لاحقاً';
    } else if (action.startsWith('book_') || action.startsWith('catalog_') || action === 'books_bulk_imported') {
      targetChannelId = action === 'catalog_recalculated' ? (channels.categories || channels.books || channels.system || '') : (channels.books || '');
      embedColor = action === 'book_deleted' ? 0xef4444 : action === 'catalog_recalculated' ? 0x10b981 : action === 'books_bulk_imported' ? 0x4f46e5 : 0x06b6d4;
      channelTitle =
        action === 'book_created'
          ? '📚 فهرسة كتاب جديد'
          : action === 'book_updated'
          ? '✏️ تعديل بيانات كتاب'
          : action === 'book_deleted'
          ? '🗑️ حذف كتاب من الفهرس'
          : action === 'catalog_recalculated'
          ? '🔄 إعادة حساب الأقسام والإحصائيات'
          : '📥 استيراد كتب جماعي';
    } else if (
      action === 'user_login' ||
      action === 'kiosk_device_changed' ||
      details?.extra?.securityEvent ||
      String(log.target_title || '').toLowerCase().includes('kiosk') ||
      String(details.summary || '').includes('فك قفل')
    ) {
      targetChannelId = channels.security || channels.patrons || '';
      embedColor = 0x0ea5e9; // Sky
      channelTitle =
        action === 'user_login'
          ? '🔐 تسجيل دخول إلى النظام'
          : action === 'kiosk_device_changed'
          ? '🖥️ إدارة جهاز البحث الآلي (Kiosk)'
          : '🛡️ تنبيه أمان وحساب';
    } else if (action.startsWith('user_') || action.startsWith('patron_')) {
      targetChannelId =
        action === 'user_avatar_updated'
          ? channels.patrons || channels.security || channels.system || channels.loans || ''
          : channels.patrons || '';
      embedColor =
        action === 'user_deleted'
          ? 0xef4444
          : action === 'user_status_changed'
          ? 0xf97316
          : action === 'user_avatar_updated'
          ? 0x06b6d4
          : 0x8b5cf6;
      channelTitle =
        action === 'user_created'
          ? '👤 تسجيل مستعير / مستخدم جديد'
          : action === 'user_avatar_updated'
          ? details?.extra?.avatar_action === 'removed'
            ? '🗑️ إزالة الصورة الشخصية للحساب'
            : '🖼️ تحديث الصورة الشخصية للحساب'
          : action === 'user_profile_updated'
          ? '🪪 تحديث بيانات الحساب الشخصي'
          : action === 'user_deleted'
          ? '🗑️ حذف حساب مستخدم'
          : action === 'user_status_changed'
          ? '🔒 تغيير حالة حساب'
          : '👥 تحديث بيانات مستخدم';
    } else if (action === 'backup_exported') {
      targetChannelId = channels.backups || channels.system || '';
      embedColor = 0x10b981;
      channelTitle = '💾 تصدير نسخة احتياطية للنظام';
    } else if (action === 'settings_updated') {
      const targetTitle = String(log.target_title || '');
      if (targetTitle.includes('Backup') || String(details.summary || '').includes('نسخة احتياطية')) {
        targetChannelId = channels.backups || channels.system || '';
        embedColor = 0x10b981;
        channelTitle = '💾 عملية نسخ احتياطي / استعادة';
      } else {
        targetChannelId = channels.system || channels.backups || channels.loans || '';
        embedColor = 0x64748b;
        channelTitle = '⚙️ تحديث إعدادات وقواعد النظام';
      }
    } else {
      targetChannelId = channels.system || channels.backups || channels.loans || '';
      embedColor = 0x64748b;
      channelTitle = '⚙️ سجل عام للنظام';
    }

    if (!targetChannelId) return;

    const summary = details.summary || log.action_type;
    const actorName = log.actor_name || 'مستخدم النظام';
    const actorRoleLabel = getArabicRoleLabel(log.actor_role);

    const fields: DiscordEmbedField[] = [
      { name: '👤 المنفذ', value: `${actorName} (${actorRoleLabel})`, inline: true },
      { name: '🎯 الهدف', value: String(log.target_title || log.target_type || '—').slice(0, 200), inline: true },
    ];

    if (details.borrower_name) {
      const borrowerMeta = [details.borrower_name, details.borrower_grade].filter(Boolean).join(' • ');
      fields.push({ name: '🎓 المستعير', value: borrowerMeta.slice(0, 200), inline: true });
    }
    if (details.book_title || details.book_barcode) {
      const bookMeta = [
        details.book_title,
        details.book_barcode ? `باركود: ${details.book_barcode}` : '',
        details.book_shelf ? `رف: ${details.book_shelf}` : '',
      ]
        .filter(Boolean)
        .join(' | ');
      fields.push({ name: '📖 الكتاب', value: bookMeta.slice(0, 250), inline: false });
    }
    if (details.loan_days !== undefined && details.loan_days !== null) {
      const daysVal = Number(details.loan_days);
      fields.push({
        name: action === 'borrow_request_created' ? '⏱️ المدة المطلوبة' : '⏱️ مدة الإعارة',
        value: daysVal === 0 ? 'نفس اليوم' : `${daysVal} يوم`,
        inline: true,
      });
    }
    if (details.due_date) {
      fields.push({ name: '📅 تاريخ الاستحقاق', value: String(details.due_date), inline: true });
    }
    if (details.return_date) {
      fields.push({ name: '✅ تاريخ الإرجاع', value: String(details.return_date), inline: true });
    }
    if (details.rejection_reason) {
      fields.push({ name: '📝 سبب الرفض', value: String(details.rejection_reason).slice(0, 250), inline: false });
    }

    const avatarLink =
      action === 'user_avatar_updated'
        ? String(details?.extra?.avatar_url || details?.avatar_url || '').trim()
        : '';
    const hasHttpAvatarLink = Boolean(avatarLink && /^https?:\/\//i.test(avatarLink));

    if (hasHttpAvatarLink) {
      fields.push({
        name: '🔗 رابط الصورة',
        value: avatarLink.slice(0, 1000),
        inline: false,
      });
    }

    fields.push({
      name: '🕒 التوقيت',
      value: new Date(log.timestamp || Date.now()).toLocaleString('ar-SA'),
      inline: true,
    });

    const embed: DiscordEmbed = {
      title: channelTitle,
      description: String(summary).slice(0, 1900),
      ...(hasHttpAvatarLink ? { url: avatarLink, image: { url: avatarLink } } : {}),
      color: embedColor,
      fields: fields.slice(0, 20),
      footer: { text: `مركز مصادر التعلم • ثانوية الفيصل • ${log.id || ''}` },
      timestamp: log.timestamp || new Date().toISOString(),
    };

    const res = await sendBotChannelMessage(cleanToken, targetChannelId, '', [embed]);
    if (!res.success) {
      console.warn('[DISCORD_BOT_LOG] Channel message warning:', res.error);
    }
  } catch (err) {
    console.error('[DISCORD_BOT_LOG] Dispatch failed:', err);
  }
}
