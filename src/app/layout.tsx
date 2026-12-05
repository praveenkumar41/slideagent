import type { Metadata } from "next";
import "./fonts";
import "./globals.css";
import { Toaster } from "@/components/toast";

export const metadata: Metadata = {
  title: "SlideAgent",
  description: "Learn social slideshow formats, make original versions for your product, edit and export them.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full">
      <body className="h-full">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
