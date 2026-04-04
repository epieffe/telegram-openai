
import fs from 'fs';
import { generateText, generateImage, streamText, ModelMessage } from 'ai';
import { getChatModel, getImageModel } from './registry';
import { ChatResponse, DrawResponse } from './interfaces';

const CHAT_PROMPT_PATH = process.env.CHAT_PROMPT_PATH || 'prompt.txt';

let system_prompt;
try {
  system_prompt = fs.readFileSync(CHAT_PROMPT_PATH, 'utf8');
  console.log(`Found custom chat prompt at ${CHAT_PROMPT_PATH}`)
} catch (err) {
  system_prompt = 'You are a virtual assistant. Give short but very detailed answers.';
  console.warn(`Unable to find custom chat prompt, using default. reason=${(err as Error).message}`);
}

export async function chat(messages: ModelMessage[]): Promise<ChatResponse> {
  try {
    const { text } = await generateText({
      model: getChatModel(),
      system: system_prompt,
      maxRetries: 0,
      messages,
    });
    return {
      status: 200,
      message: text,
    }
  } catch(error) {
    const response = unwrapError(error);
    return response;
  }
}

export function chatStream(messages: ModelMessage[]) {
  const result = streamText({
    model: getChatModel(),
    system: system_prompt,
    maxRetries: 0,
    messages,
  });
  return result.textStream;
}

export async function draw(input_text: string): Promise<DrawResponse> {
  try {
    const { images } = await generateImage({
      model: getImageModel(),
      prompt: input_text,
      n: 1,
      size: '1024x1024',
      providerOptions: {
        openai: {
          quality: 'low',
        },
      },
    });
    const buffers = images.map(img => Buffer.from(img.uint8Array));
    return { status: 200, images: buffers }
  } catch(error) {
    const response = unwrapError(error)
    console.error(`Error while retrieving draw response for message=${input_text} status=${response.status} error=${response.message}`);
    return response;
  }
}

function unwrapError(error: any): {status?: number; message: string} {
  const status = error.statusCode || error.status;
  const message = error.message || `Unknown error: ${JSON.stringify(error)}`;
  return { status, message };
}
