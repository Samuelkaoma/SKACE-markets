import type { Metadata, Viewport } from "next"
import { headers } from "next/headers"
import { Analytics } from "@vercel/analytics/next"

import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { Toaster } from "@/components/ui/sonner"

export const metadata: Metadata = {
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

export const viewport: Viewport = {
  themeColor: "#0a1628",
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
    <html lang="en" suppressHydrationWarning>
      <body className="font-sans antialiased">
        <ThemeProvider attribute="class" forcedTheme="dark" nonce={nonce}>
          {children}
          <Toaster position="bottom-center" />
        </ThemeProvider>
        {/* Its script only exists on Vercel. */}
        {process.env.VERCEL && <Analytics />}
      </body>
    </html>
  )
}
