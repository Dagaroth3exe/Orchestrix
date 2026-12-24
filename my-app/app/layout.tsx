import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import ScoreBackground from "./components/ScoreBackground";
import { DarkModeProvider, themeInitScript } from "./context/DarkMode";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  style: ["normal", "italic"],
  weight: ["500", "600", "700"],
});

const mono = JetBrains_Mono({
  variable: "--font-mono-face",
  subsets: ["latin"],
});

// Apple only recognises splash screens via exact device-width/height + pixel-ratio
// media queries — generated to match public/splash/*.png (see that script for sizes).
const SPLASH_DEVICES: { name: string; width: number; height: number; scale: number }[] = [
  { name: "iphone-se", width: 375, height: 667, scale: 2 },
  { name: "iphone-standard", width: 390, height: 844, scale: 3 },
  { name: "iphone-pro", width: 393, height: 852, scale: 3 },
  { name: "iphone-pro-max", width: 430, height: 932, scale: 3 },
  { name: "ipad-10", width: 810, height: 1080, scale: 2 },
  { name: "ipad-pro-11", width: 834, height: 1194, scale: 2 },
  { name: "ipad-pro-12-9", width: 1024, height: 1366, scale: 2 },
];

const splashLinks = SPLASH_DEVICES.flatMap(({ name, width, height, scale }) => [
  {
    href: `/splash/${name}-portrait.png`,
    media: `(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${scale}) and (orientation: portrait)`,
  },
  {
    href: `/splash/${name}-landscape.png`,
    media: `(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${scale}) and (orientation: landscape)`,
  },
]);

export const metadata: Metadata = {
  title: "Orchestrix",
  description: "Orchestrix conducts your day — notes, tasks, cues and focus, arranged like a score.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Orchestrix",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#0a0a0b",
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* older iOS Safari only recognises this apple-prefixed tag, not the standard mobile-web-app-capable one */}
        <meta name="apple-mobile-web-app-capable" content="yes" />
        {splashLinks.map((s) => (
          <link key={s.href} rel="apple-touch-startup-image" href={s.href} media={s.media} />
        ))}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className={`${inter.variable} ${cormorant.variable} ${mono.variable} font-sans antialiased`}>
        <DarkModeProvider>
          <div className="relative h-dvh w-full overflow-hidden">
            <ScoreBackground />
            <div className="relative z-10 h-full">{children}</div>
          </div>
        </DarkModeProvider>
      </body>
    </html>
  );
}
