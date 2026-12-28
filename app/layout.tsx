import type { Metadata, Viewport } from "next"
import { headers } from "next/headers"
import { Geist } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"

import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { Toaster } from "@/components/ui/sonner"
import { isDemoMode } from "@/lib/server/demo-mode"

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" })

const metadata: Metadata = {
  title: "SKACE Markets",
  description:
    "Find work or workers near you in Zambia. The money is held before work starts, and scam warnings are built in.",
  generator: "SKACE Markets",
  icons: {
    icon: [
      {
        url: "/icon-light-32x32.png",
        media: "(prefers-color-scheme: light)",
      },
      {
        url: "/icon-dark-32x32.png",
        media: "(prefers-color-scheme: dark)",
      },
      {
        url: "/icon.svg",
        type: "image/svg+xml",
      },
    ],
    apple: "/apple-icon.png",
  },
}

/** A demo stays out of search results, so nobody finds it and takes it for the real thing. */
export function generateMetadata(): Metadata {
  return isDemoMode() ? { ...metadata, robots: { index: false, follow: false } } : metadata
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8fbf9" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0f0d" },
  ],
  width: "device-width",
  initialScale: 1,
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  // The browser only runs scripts that carry this one-time code. See proxy.ts.
  const nonce = (await headers()).get("x-nonce") ?? undefined

  return (
    <html lang="en" className={geist.variable} suppressHydrationWarning>
      <body className="font-sans antialiased">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange nonce={nonce}>
          {isDemoMode() && (
            <p className="bg-secondary px-4 py-2 text-center text-sm text-secondary-foreground text-pretty">
              Demo site with practice money. Anyone can reset it, so do not use your real details or passwords.
            </p>
          )}
          {children}
          <Toaster position="bottom-center" />
        </ThemeProvider>
        {/* Its script only exists on Vercel. */}
        {process.env.VERCEL && <Analytics />}
      </body>
    </html>
  )
}
