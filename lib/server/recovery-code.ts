import { createHash, randomBytes } from "node:crypto"

// No I, L, O or U, so a code copied by hand is hard to get wrong.
const LETTERS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"

/** 25 characters of 5 bits each. Too many to guess, so a fast hash is enough to store it. */
export function newRecoveryCode() {
  const code = Array.from(randomBytes(25), (byte) => LETTERS[byte % 32]).join("")
  return code.match(/.{5}/g)!.join("-")
}

/** Forgives spaces, small letters, and letters that look like numbers. */
export function hashRecoveryCode(code: string) {
  const plain = code
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1")
  return createHash("sha256").update(plain).digest("base64url")
}
