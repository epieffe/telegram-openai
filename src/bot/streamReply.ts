import { Context } from 'grammy';

const EDIT_INTERVAL_MS = 500;
const TYPING_INTERVAL_MS = 4000;
const MAX_MESSAGE_LENGTH = 4000;

export async function streamReply(
  ctx: Context,
  stream: AsyncIterable<string>,
): Promise<{ text: string }> {
  let buffer = '';
  let messageId: number | undefined;
  let chatId: number | undefined;
  let lastEditTime = 0;
  let lastEditedText = '';

  // Keep typing indicator alive (expires after 5s)
  const typingInterval = setInterval(() => {
    ctx.replyWithChatAction('typing').catch(() => {});
  }, TYPING_INTERVAL_MS);

  try {
    for await (const delta of stream) {
      buffer += delta;

      if (!messageId) {
        // Send the initial message
        const sent = await ctx.reply(buffer);
        messageId = sent.message_id;
        chatId = sent.chat.id;
        lastEditedText = buffer;
        lastEditTime = Date.now();
        continue;
      }

      // Check if we need to split into a new message
      if (buffer.length > MAX_MESSAGE_LENGTH) {
        // Final edit on the current message with what we had
        if (buffer !== lastEditedText) {
          const splitText = buffer.slice(0, MAX_MESSAGE_LENGTH);
          await ctx.api.editMessageText(chatId!, messageId, splitText).catch(() => {});
        }
        // Start a new message with the overflow
        buffer = buffer.slice(MAX_MESSAGE_LENGTH);
        const sent = await ctx.reply(buffer);
        messageId = sent.message_id;
        chatId = sent.chat.id;
        lastEditedText = buffer;
        lastEditTime = Date.now();
        continue;
      }

      // Throttled edit
      const now = Date.now();
      if (now - lastEditTime >= EDIT_INTERVAL_MS && buffer !== lastEditedText) {
        await ctx.api.editMessageText(chatId!, messageId, buffer).catch(() => {});
        lastEditedText = buffer;
        lastEditTime = now;
      }
    }

    // Final edit to ensure complete text is shown
    if (messageId && buffer !== lastEditedText) {
      await ctx.api.editMessageText(chatId!, messageId, buffer).catch(() => {});
    }

    return { text: buffer };
  } catch (error) {
    // On error mid-stream, show what we have plus the error
    const errorMessage = (error as Error).message || 'Unknown error';
    if (messageId) {
      const errorText = buffer ? `${buffer}\n\n[Error: ${errorMessage}]` : `Error: ${errorMessage}`;
      await ctx.api.editMessageText(chatId!, messageId, errorText).catch(() => {});
    } else {
      await ctx.reply(`Error: ${errorMessage}`);
    }
    throw error;
  } finally {
    clearInterval(typingInterval);
  }
}
