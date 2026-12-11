import type { Metadata } from "next";
import { MotionProvider } from "@/components/ui/motion-provider";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: {
    default: "La Rosinelda · Heladería en Ibarra",
    template: "%s | La Rosinelda",
  },
  description:
    "Explora el catálogo público de La Rosinelda en Ibarra. Consulta la información disponible y las promociones vigentes.",
  openGraph: {
    type: "website",
    locale: "es_EC",
    siteName: "La Rosinelda",
    title: "La Rosinelda · Heladería en Ibarra",
    description: "Explora el catálogo público y las promociones vigentes de La Rosinelda en Ibarra.",
  },
  twitter: {
    card: "summary",
    title: "La Rosinelda · Heladería en Ibarra",
    description: "Explora el catálogo público y las promociones vigentes de La Rosinelda en Ibarra.",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className="h-full antialiased">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font -- This shared App Router layout loads the font once for every route. */}
        <link
          href="https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-full">
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}
