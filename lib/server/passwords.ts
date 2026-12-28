import { randomBytes, scrypt, scryptSync, timingSafeEqual, type ScryptOptions } from "node:crypto"

const OPTIONS: ScryptOptions = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
const KEY_LENGTH = 32

const pack = (salt: Buffer, key: Buffer) => `${salt.toString("base64url")}.${key.toString("base64url")}`

function derive(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(password.normalize("NFKC"), salt, KEY_LENGTH, OPTIONS, (error, key) =>
      error ? reject(error) : resolve(key),
    ),
  )
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16)
  return pack(salt, await derive(password, salt))
}

/** Only for start-up, where nothing else is waiting. */
export function hashPasswordSync(password: string) {
  const salt = randomBytes(16)
  return pack(salt, scryptSync(password.normalize("NFKC"), salt, KEY_LENGTH, OPTIONS))
}

const NO_ACCOUNT = pack(randomBytes(16), randomBytes(KEY_LENGTH))

/** Takes the same time when there is no account, so timing does not show which emails exist. */
export async function passwordMatches(password: string, stored: string | null) {
  const [salt, key] = (stored ?? NO_ACCOUNT).split(".").map((part) => Buffer.from(part, "base64url"))
  return timingSafeEqual(await derive(password, salt), key) && stored !== null
}
