import {
  randomBytes,
  scrypt as scryptCallback,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";

const KEY_LENGTH = 32;
const COST = 32_768;
const BLOCK_SIZE = 8;
const PARALLELIZATION = 1;
const MAX_MEMORY = 64 * 1024 * 1024;
const SALT_LENGTH = 16;
const ENCODED_KEY_LENGTH = 43;

function encodeHash(salt, key) {
  return [
    "scrypt",
    COST,
    BLOCK_SIZE,
    PARALLELIZATION,
    salt.toString("base64url"),
    key.toString("base64url"),
  ].join("$");
}

export function hashPasswordSync(password) {
  if (typeof password !== "string" || password.length < 12 || password.length > 128) {
    throw new Error("Passwords must contain between 12 and 128 characters.");
  }

  const salt = randomBytes(SALT_LENGTH);
  const key = scryptSync(password, salt, KEY_LENGTH, {
    N: COST,
    r: BLOCK_SIZE,
    p: PARALLELIZATION,
    maxmem: MAX_MEMORY,
  });
  return encodeHash(salt, key);
}

function deriveKey(password, salt) {
  return new Promise((resolve, reject) => {
    scryptCallback(
      password,
      salt,
      KEY_LENGTH,
      {
        N: COST,
        r: BLOCK_SIZE,
        p: PARALLELIZATION,
        maxmem: MAX_MEMORY,
      },
      (error, key) => {
        if (error) reject(error);
        else resolve(key);
      },
    );
  });
}

export async function verifyPassword(encodedHash, password) {
  if (typeof encodedHash !== "string" || typeof password !== "string") {
    return false;
  }

  const [algorithm, cost, blockSize, parallelization, encodedSalt, encodedKey, extra] =
    encodedHash.split("$");
  if (
    algorithm !== "scrypt" ||
    cost !== String(COST) ||
    blockSize !== String(BLOCK_SIZE) ||
    parallelization !== String(PARALLELIZATION) ||
    !encodedSalt ||
    !encodedKey ||
    extra !== undefined ||
    encodedKey.length !== ENCODED_KEY_LENGTH
  ) {
    return false;
  }

  const salt = Buffer.from(encodedSalt, "base64url");
  const expectedKey = Buffer.from(encodedKey, "base64url");
  if (salt.length !== SALT_LENGTH || expectedKey.length !== KEY_LENGTH) {
    return false;
  }

  const derivedKey = await deriveKey(password, salt);
  return timingSafeEqual(expectedKey, derivedKey);
}

export async function hashPassword(password) {
  if (typeof password !== "string" || password.length < 12 || password.length > 128) {
    throw new Error("Passwords must contain between 12 and 128 characters.");
  }

  const salt = randomBytes(SALT_LENGTH);
  const key = await deriveKey(password, salt);
  return encodeHash(salt, key);
}
