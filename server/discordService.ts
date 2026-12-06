/**
 * Discord Webhook Service
 * Handles formatting and dispatching daily library backups and activity audit logs
 * to a configured Discord channel via Webhook.
 */

interface DiscordEmbedField {
  name: string;
  value: string;
  inline?: boolean;
}

interface DiscordEmbed {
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

export async function sendDiscordNotification(
  webhookUrl: string,
  content: string,
  embeds?: DiscordEmbed[],
  fileAttachment?: { filename: string; content: string }
): Promise<{ success: boolean; message?: string; error?: string }> {
  if (!webhookUrl || !webhookUrl.startsWith('https://discord.com/api/webhooks/')) {
    return { success: false, error: 'رابط Discord Webhook غير صالح أو غير مهيأ' };
  }

  try {
    if (fileAttachment) {
      // Build multipart/form-data payload without external heavy dependencies
      const boundary = '----DiscordWebhookBoundary' + Math.random().toString(36).substring(2);
      const payloadJson = JSON.stringify({
        content,
        embeds: embeds || []
      });

      const parts: Buffer[] = [];

      // Payload JSON part
      parts.push(Buffer.from(
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="payload_json"\r\n` +
        `Content-Type: application/json\r\n\r\n` +
        `${payloadJson}\r\n`
      ));

      // File attachment part
      parts.push(Buffer.from(
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="files[0]"; filename="${fileAttachment.filename}"\r\n` +
        `Content-Type: application/json; charset=utf-8\r\n\r\n`
      ));
      parts.push(Buffer.from(fileAttachment.content, 'utf-8'));
      parts.push(Buffer.from(`\r\n--${boundary}--\r\n`));

      const bodyBuffer = Buffer.concat(parts);

      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': `multipart/form-data; boundary=${boundary}`,
        },
        body: bodyBuffer,
      });

      if (!res.ok) {
        const errText = await res.text();
        return { success: false, error: `فشل الإرسال إلى Discord: ${res.status} - ${errText}` };
      }

      return { success: true, message: 'تم إرسال التقرير وملف النسخة الاحتياطية إلى Discord بنجاح!' };
    } else {
      // Standard JSON request
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          content,
          embeds: embeds || [],
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        return { success: false, error: `فشل الإرسال إلى Discord: ${res.status} - ${errText}` };
      }

      return { success: true, message: 'تم إرسال الإشعار إلى Discord بنجاح!' };
    }
  } catch (err: any) {
    return { success: false, error: err.message || 'خطأ أثناء الاتصال بسيرفر Discord' };
  }
}
