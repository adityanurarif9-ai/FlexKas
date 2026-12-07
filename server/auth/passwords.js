import { Algorithm, hash, verify } from "@node-rs/argon2";

// OWASP-recommended Argon2id baseline (19 MiB, t=2, p=1).
export const argonOptions = {
  algorithm: Algorithm.Argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

export function hashPassword(password) {
  return hash(String(password), argonOptions);
}

export async function verifyPassword(passwordHash, password) {
  if (!passwordHash || typeof passwordHash !== "string") return false;
  try {
    return await verify(passwordHash, String(password));
  } catch {
    return false;
  }
}