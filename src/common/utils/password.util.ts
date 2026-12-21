import bcrypt from 'bcryptjs';

const SALT_ROUNDS = 12;

export async function verifyPassword(
  plainPassword: string,
  hashedPassword: string,
): Promise<boolean> {
  if (!plainPassword || !hashedPassword) {
    return false;
  }
  return bcrypt.compare(plainPassword, hashedPassword);
}

export async function getPasswordHash(password: string): Promise<string> {
  if (!password) {
    throw new Error('密码不能为空');
  }
  return bcrypt.hash(password, SALT_ROUNDS);
}
