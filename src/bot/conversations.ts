import { Conversation } from '@grammyjs/conversations';
import { ModelMessage } from 'ai';
import { randomUUID } from 'crypto';
import { Context, InputFile } from "grammy";

import * as ai from '../ai/ai';
import { streamReply } from './streamReply';
import { InputMediaPhoto } from 'grammy/types';

const MAX_MESSAGES = 50;

export async function chatConversation(conversation: Conversation<Context>, ctx: Context) {
  // Generate randon unique identifier for this conversation
  const uuid = await conversation.external(() => randomUUID());
  conversation.log(`Started new conversation: user_id=${ctx.from.id} username=${ctx.from.username} chat_id=${ctx.chat.id} conversation_uuid=${uuid}"`);
  await ctx.reply("Conversation started. Use /exit to leave.\n\nAsk me anything!");

  const hisory: ModelMessage[] = [];

  while (hisory.length < MAX_MESSAGES) {
    // Wait for user message
    const update = await conversation.waitFor("message:text");
    conversation.log(`Received user mesage in conversation conversation_uuid=${uuid} message=${update.msg.text}`);

    // Check for termination message
    if (update.msg.text.trim() == "/exit") {
      conversation.log(`Terminated conversation conversation_uuid=${uuid}`);
      await ctx.reply("Bye!");
      return;
    }
    // Push user message to chat history
    hisory.push({"role": "user", "content": update.msg.text});
    // Stream AI response
    ctx.replyWithChatAction('typing');
    const response = await conversation.external(async () => {
      try {
        const stream = ai.chatStream(hisory);
        const { text } = await streamReply(ctx, stream);
        return { status: 200, message: text };
      } catch (error) {
        const message = (error as Error).message || 'Unknown error';
        return { status: 500, message };
      }
    });
    if (response.status == 200) {
      conversation.log(`Received assistant response in conversation conversation_uuid=${uuid} status=${response.status} message=${response.message}`);
      hisory.push({"role": "assistant", "content": response.message});
    } else {
      conversation.error(`Error in conversation ${uuid} status=${response.status} message=${response.message}`);
    }
  }
  // If we arrive here user has reached max number of messages in conversation
  ctx.reply("This conversation is too long, I'm leaving");
}

export async function drawConversation(conversation: Conversation<Context>, ctx: Context) {
  // Generate randon unique identifier for this conversation
  const uuid = await conversation.external(() => randomUUID());
  conversation.log(`Started new drawing session: user_id=${ctx.from.id} username=${ctx.from.username} chat_id=${ctx.chat.id} conversation_uuid=${uuid}"`);
  await ctx.reply("Ask me to draw anything.\nUse /exit to close this conversaton.");

  while (true) {
    const update = await conversation.waitFor("message:text");
    conversation.log(`Received user mesage in drawing session conversation_uuid=${uuid} message=${update.msg.text}`);

    // Check for termination message
    if (update.msg.text.trim() == "/exit") {
      conversation.log(`Terminated conversation conversation_uuid=${uuid}`);
      await ctx.reply("Bye!");
      return;
    }
    // Pretend the bot is uploading a photo
    ctx.replyWithChatAction('upload_photo');
    // Wait for DALLE response
    const response = await conversation.external(() => ai.draw(update.msg.text));
    conversation.log(`Sending draw response: request_uuid=${uuid}`)
    if (response.images?.length > 0) {
      const mediaGroup: InputMediaPhoto[] = response.images.map(buf => ({ type: "photo", media: new InputFile(buf, "image.png") }));
      ctx.replyWithMediaGroup(mediaGroup);
    } else {
      ctx.reply(response.message || "Unknown Error");
    }
  }
}
