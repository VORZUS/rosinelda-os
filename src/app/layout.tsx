import type { Metadata } from "next";
import { MotionProvider } from "@/components/ui/motion-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "ROSINELDA OS | Interfaz provisional",
  description:
    "Prototipo visual. Los datos comerciales y los servicios aún no están conectados.",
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
