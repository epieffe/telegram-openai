/**
 * Tests for the OpenAI integration layer AND the bot command handlers.
 * Both depend on the same `openai` npm package mock, so they share one file
 * to avoid double-registration of jest.unstable_mockModule('openai').
 */
import { jest, describe, it, expect, beforeAll, beforeEach } from '@jest/globals';

const mockCreateChatCompletion = jest.fn() as any;
const mockCreateImage = jest.fn() as any;

// Mock APIError as a proper class matching the openai SDK's APIError interface
class MockAPIError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'APIError';
    this.status = status;
  }
}

jest.unstable_mockModule('openai', () => ({
  default: jest.fn().mockImplementation(() => ({
    chat: {
      completions: {
        create: mockCreateChatCompletion,
      },
    },
    images: {
      generate: mockCreateImage,
    },
  })),
  APIError: MockAPIError,
}));

// Non-existent path → openai.ts falls back to the default system prompt
process.env.CHAT_PROMPT_PATH = '/nonexistent/prompt.txt';
process.env.OPENAI_API_KEY = 'test-key';

let chat: Function;
let draw: Function;
let chatCommand: Function;
let drawCommand: Function;

beforeAll(async () => {
  const aiMod = await import('./openai.js');
  chat = aiMod.chat;
  draw = aiMod.draw;

  const cmdMod = await import('../bot/commands.js');
  chatCommand = cmdMod.chatCommand;
  drawCommand = cmdMod.drawCommand;
});

beforeEach(() => {
  jest.clearAllMocks();
});

// ─── openai.ts ────────────────────────────────────────────────────────────────

describe('chat()', () => {
  it('returns status 200 and the message content on success', async () => {
    mockCreateChatCompletion.mockResolvedValue({
      choices: [{ message: { content: 'Hello there!' } }],
    });

    const result = await chat([{ role: 'user' as const, content: 'Hi' }]);

    expect(result.status).toBe(200);
    expect(result.message).toBe('Hello there!');
  });

  it('prepends the system prompt and passes all user messages to the API', async () => {
    mockCreateChatCompletion.mockResolvedValue({
      choices: [{ message: { content: 'ok' } }],
    });
    const userMessages = [
      { role: 'user' as const, content: 'first' },
      { role: 'assistant' as const, content: 'response' },
      { role: 'user' as const, content: 'second' },
    ];

    await chat(userMessages);

    const calledMessages = (mockCreateChatCompletion.mock.calls[0][0] as any).messages;
    expect(calledMessages[0].role).toBe('system');
    expect(calledMessages.slice(1)).toEqual(userMessages);
  });

  it('returns the API error status and message on failure', async () => {
    mockCreateChatCompletion.mockRejectedValue(
      new MockAPIError(429, 'Rate limit exceeded'),
    );

    const result = await chat([{ role: 'user' as const, content: 'Hi' }]);

    expect(result.status).toBe(429);
    expect(result.message).toBe('Rate limit exceeded');
  });

  it('returns an unknown error message when the error has no response body', async () => {
    mockCreateChatCompletion.mockRejectedValue(new Error('network failure'));

    const result = await chat([{ role: 'user' as const, content: 'Hi' }]);

    expect(result.status).toBeUndefined();
    expect(result.message).toContain('Unknown error');
  });
});

describe('draw()', () => {
  it('returns status 200 and an array of image URLs on success', async () => {
    mockCreateImage.mockResolvedValue({
      data: [
        { url: 'https://example.com/1.png' },
        { url: 'https://example.com/2.png' },
      ],
    });

    const result = await draw('a cat on a bicycle');

    expect(result.status).toBe(200);
    expect(result.images).toEqual([
      'https://example.com/1.png',
      'https://example.com/2.png',
    ]);
  });

  it('returns the API error status and message on failure', async () => {
    mockCreateImage.mockRejectedValue(
      new MockAPIError(400, 'Your prompt contains inappropriate content'),
    );

    const result = await draw('something invalid');

    expect(result.status).toBe(400);
    expect(result.message).toBe('Your prompt contains inappropriate content');
  });
});

// ─── commands.ts ──────────────────────────────────────────────────────────────

function makeCtx(message: string) {
  return {
    match: [null, message],
    from: { id: 1, username: 'tester' },
    chat: { id: 10, type: 'group' },
    reply: jest.fn() as any,
    replyWithChatAction: jest.fn() as any,
    replyWithMediaGroup: jest.fn() as any,
  };
}

describe('chatCommand()', () => {
  it('sends the user message to the AI and replies with the response', async () => {
    mockCreateChatCompletion.mockResolvedValue({
      choices: [{ message: { content: 'Here is my answer.' } }],
    });
    const ctx = makeCtx('What is the meaning of life?');

    await chatCommand(ctx);

    const calledMessages = (mockCreateChatCompletion.mock.calls[0][0] as any).messages;
    expect(calledMessages).toContainEqual({
      role: 'user',
      content: 'What is the meaning of life?',
    });
    expect(ctx.reply).toHaveBeenCalledWith('Here is my answer.');
  });

  it('replies with the error message when the AI returns an error', async () => {
    mockCreateChatCompletion.mockRejectedValue(
      new MockAPIError(429, 'Rate limit exceeded'),
    );
    const ctx = makeCtx('hello');

    await chatCommand(ctx);

    expect(ctx.reply).toHaveBeenCalledWith('Rate limit exceeded');
  });
});

describe('drawCommand()', () => {
  it('sends images as a media group when the AI returns image URLs', async () => {
    mockCreateImage.mockResolvedValue({
      data: [
        { url: 'https://img.example.com/1.png' },
        { url: 'https://img.example.com/2.png' },
      ],
    });
    const ctx = makeCtx('a dog on the moon');

    await drawCommand(ctx);

    expect(mockCreateImage).toHaveBeenCalledWith(
      expect.objectContaining({ prompt: 'a dog on the moon' })
    );
    expect(ctx.replyWithMediaGroup).toHaveBeenCalledWith([
      { type: 'photo', media: 'https://img.example.com/1.png' },
      { type: 'photo', media: 'https://img.example.com/2.png' },
    ]);
    expect(ctx.reply).not.toHaveBeenCalled();
  });

  it('replies with the error message when the AI returns no images', async () => {
    mockCreateImage.mockRejectedValue(
      new MockAPIError(400, 'Invalid prompt'),
    );
    const ctx = makeCtx('something invalid');

    await drawCommand(ctx);

    expect(ctx.reply).toHaveBeenCalledWith('Invalid prompt');
    expect(ctx.replyWithMediaGroup).not.toHaveBeenCalled();
  });
});
