// Lets Node's own test runner load this project's TypeScript with no extra packages.
import { existsSync } from "node:fs"
import { registerHooks } from "node:module"

const root = new URL("../", import.meta.url)

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const url = new URL(`${specifier.slice(2)}.ts`, root)
      if (existsSync(url)) return nextResolve(url.href, context)
    }

    return nextResolve(specifier, context)
  },
})

// Tests never touch the real database file.
process.env.SKACE_DATABASE_PATH = ":memory:"
