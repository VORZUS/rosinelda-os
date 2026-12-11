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
      <body className="min-h-full">
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}
