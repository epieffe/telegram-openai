/**
 * Permission tests — no whitelist configured (public bot).
 * Env vars are set at file-evaluation time so the single dynamic import
 * picks them up without needing jest.resetModules().
 */
import { jest, describe, it, expect, beforeAll } from '@jest/globals';

delete process.env.WHITELISTED_USER_IDS;
delete process.env.WHITELISTED_GROUP_IDS;

let checkPermission: Function;

beforeAll(async () => {
  ({ checkPermission } = await import('./util.js'));
});

function makeCtx(userId: number, chatId: number) {
  return {
    from: { id: userId, username: 'testuser' },
    chat: { id: chatId, type: 'private' },
    message: { text: 'hello' },
  };
}

describe('checkPermission — no whitelist configured', () => {
  it('allows any user', async () => {
    expect(await checkPermission(makeCtx(999, 888), {})).toBe(true);
  });

  it('allows a user even if they would not pass a group check', async () => {
    const api = { getChatMember: jest.fn() as any };
    expect(await checkPermission(makeCtx(1, 2), api)).toBe(true);
    expect(api.getChatMember).not.toHaveBeenCalled();
  });
});
