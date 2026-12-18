import type { Metadata } from "next";
import { SiteFooter } from "./site-chrome";
import "./globals.css";
export const metadata: Metadata = { title: "Question42 | The questions we face", description:"An interactive reconstruction of Bruce Tisler's 2002 question42 concept.",icons:{icon:"/favicon.svg"} };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}<SiteFooter /></body></html>;
}
