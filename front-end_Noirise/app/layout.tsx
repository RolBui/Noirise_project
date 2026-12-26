import type { Metadata } from "next";
import "@noirise/ui/styles.css";
import "react-toastify/dist/ReactToastify.css";
import "../src/index.css";
import "../src/modules/pos/index.css";
import "../src/modules/kitchen/index.css";
import "../src/modules/inventory/index.css";
import "../src/modules/staff/index.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "Noirise Admin",
  icons: {
    icon: "/image/logo_icon1.png",
    shortcut: "/image/logo_icon1.png",
    apple: "/image/logo_icon1.png",
  },
  description: "Quản trị vận hành nhà hàng Noirise",
};

const themeScript = `
  try {
    const savedTheme = localStorage.getItem("theme");
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    if (savedTheme === "dark" || (!savedTheme && prefersDark)) {
      document.documentElement.classList.add("dark");
    }
  } catch {}
`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://res.cloudinary.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://res.cloudinary.com" />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
