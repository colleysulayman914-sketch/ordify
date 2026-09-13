import { hashPassword, verifyPassword } from './password';

describe('password helpers', () => {
  it('hashes a password so it is not stored as plaintext', async () => {
    const plain = 'correct-horse-battery-staple';
    const hashed = await hashPassword(plain);

    expect(hashed).not.toBe(plain);
    expect(hashed.length).toBeGreaterThan(20);
  });

  it('verifies a matching password', async () => {
    const plain = 'correct-horse-battery-staple';
    const hashed = await hashPassword(plain);

    await expect(verifyPassword(plain, hashed)).resolves.toBe(true);
    await expect(verifyPassword('wrong-password', hashed)).resolves.toBe(false);
  });
});
