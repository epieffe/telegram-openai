import { createProviderRegistry } from 'ai';
import { openai } from '@ai-sdk/openai';
import { anthropic } from '@ai-sdk/anthropic';
import { google } from '@ai-sdk/google';

const registry = createProviderRegistry({
  openai,
  anthropic,
  google,
});

const DEFAULT_CHAT_MODEL = 'openai:gpt-5-nano';
const DEFAULT_IMAGE_MODEL = 'openai:gpt-image-1-mini';

export function getChatModel() {
  const modelId = process.env.AI_CHAT_MODEL || DEFAULT_CHAT_MODEL;
  return registry.languageModel(modelId as Parameters<typeof registry.languageModel>[0]);
}

export function getImageModel() {
  const modelId = process.env.AI_IMAGE_MODEL || DEFAULT_IMAGE_MODEL;
  return registry.imageModel(modelId as Parameters<typeof registry.imageModel>[0]);
}
