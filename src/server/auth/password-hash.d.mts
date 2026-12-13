export function hashPasswordSync(password: string): string;
export function hashPassword(password: string): Promise<string>;
export function verifyPassword(
  encodedHash: string,
  password: string,
): Promise<boolean>;
