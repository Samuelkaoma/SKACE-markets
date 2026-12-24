// Lets Node's own test runner load this project's TypeScript with no extra packages.
import { existsSync } from "node:fs"
import { registerHooks } from "node:module"

const root = new URL("../", import.meta.url)

const headersStub = `data:text/javascript,${encodeURIComponent(
  "export const cookies = async () => ({ get: () => ({ value: globalThis.testSessionId }) })",
)}`

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const url = new URL(`${specifier.slice(2)}.ts`, root)
      if (existsSync(url)) return nextResolve(url.href, context)
    }

    // Route handlers read cookies from the running server. Tests supply their own.
    if (specifier === "next/headers") return { url: headersStub, shortCircuit: true }
    if (specifier === "next/server" || specifier === "next/navigation") {
      return nextResolve(`${specifier}.js`, context)
    }

    return nextResolve(specifier, context)
  },
})

// Tests never touch the real database file.
process.env.SKACE_DATABASE_PATH = ":memory:"
