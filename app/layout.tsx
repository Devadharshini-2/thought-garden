import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Space_Mono } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const spaceMono = Space_Mono({
  weight: ["400", "700"],
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Thought Garden",
  icons:{apple:"/garden-192.png"},
  appleWebApp:{capable:true,title:"Thought Garden"},
  description: "A calm, personal digital garden for your thoughts and discoveries.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${plusJakarta.variable} ${spaceMono.variable}`}>
      <body className="font-sans antialiased text-[#1F1A17] overflow-x-hidden">
        {children}
      </body>
    </html>
  );
}