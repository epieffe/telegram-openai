/**
 * Permission tests — whitelist configured.
 * Env vars are set at file-evaluation time so the single dynamic import
 * picks them up without needing jest.resetModules().
 */
import { jest, describe, it, expect, beforeAll, afterAll } from '@jest/globals';

process.env.WHITELISTED_USER_IDS = '100,200';
process.env.WHITELISTED_GROUP_IDS = '999';

let checkPermission: Function;

beforeAll(async () => {
  ({ checkPermission } = await import('./util.js'));
});

afterAll(() => {
  delete process.env.WHITELISTED_USER_IDS;
  delete process.env.WHITELISTED_GROUP_IDS;
});

function makeCtx(userId: number, chatId: number) {
  return {
    from: { id: userId, username: 'testuser' },
    chat: { id: chatId, type: 'private' },
    message: { text: 'hello' },
  };
}

describe('checkPermission — user whitelist', () => {
  it('allows a directly whitelisted user without calling the group API', async () => {
    const api = { getChatMember: jest.fn() as any };
    expect(await checkPermission(makeCtx(100, 1), api)).toBe(true);
    expect(api.getChatMember).not.toHaveBeenCalled();
  });
});

describe('checkPermission — group whitelist', () => {
  it('allows a user who is an active member of a whitelisted group', async () => {
    const getChatMember = jest.fn() as any;
    getChatMember.mockResolvedValue({ status: 'member' });

    expect(await checkPermission(makeCtx(42, 1), { getChatMember })).toBe(true);
    expect(getChatMember).toHaveBeenCalledWith(999, 42);
  });

  it('denies a user who has left the whitelisted group', async () => {
    const getChatMember = jest.fn() as any;
    getChatMember.mockResolvedValue({ status: 'left' });

    expect(await checkPermission(makeCtx(42, 1), { getChatMember })).toBe(false);
  });

  it('denies a user when the group membership API call fails', async () => {
    const getChatMember = jest.fn() as any;
    getChatMember.mockRejectedValue(new Error('forbidden'));

    expect(await checkPermission(makeCtx(42, 1), { getChatMember })).toBe(false);
  });
});
