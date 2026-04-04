import { randomUUID } from 'crypto';
import { Context, InputFile } from "grammy";
import { InputMediaPhoto } from 'grammy/types';

import * as ai from '../ai/ai';
import { streamReply } from './streamReply';

export async function chatCommand(ctx: Context) {
  // Generate randon unique identifier for this request
  const uuid = randomUUID();
  const message = ctx.match[1];
  console.log(`Received chat request: user_id=${ctx.from.id} username=${ctx.from.username} chat_id=${ctx.chat.id} chat_type=${ctx.chat.type} request_uuid=${uuid} message="${message}"`);
  // Stream response from AI
  ctx.replyWithChatAction('typing');
  try {
    const stream = ai.chatStream([{"role": "user", "content": message}]);
    const { text } = await streamReply(ctx, stream);
    console.log(`Sent streaming chat response: request_uuid=${uuid} response=${text}`);
  } catch (error) {
    console.error(`Error in chat request: request_uuid=${uuid} error=${(error as Error).message}`);
  }
}

export async function drawCommand(ctx: Context) {
  // Generate randon unique identifier for this request
  const uuid = randomUUID();
  const message = ctx.match[1];
  console.log(`Received draw request: user_id=${ctx.from.id} username=${ctx.from.username} chat_id=${ctx.chat.id} chat_type=${ctx.chat.type} request_uuid=${uuid} message="${message}"`);

  // Pretend the bot is uploading a photo
  ctx.replyWithChatAction('upload_photo')
  // Retrieve images from AI
  const response = await ai.draw(message);
  console.log(`Sending draw response: request_uuid=${uuid}`)
  if (response.images?.length > 0) {
    const mediaGroup: InputMediaPhoto[] = response.images.map(buf => ({ type: "photo", media: new InputFile(buf, "image.png") }));
    ctx.replyWithMediaGroup(mediaGroup);
  } else {
    ctx.reply(response.message || "Unknown Error");
  }
}
