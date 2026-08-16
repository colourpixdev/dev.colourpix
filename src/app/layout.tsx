import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Colourpix",
  description: "Next.js migration workspace for colourpix.co.za",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
