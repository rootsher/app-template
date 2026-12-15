import type { ReactNode } from "react";
import { Faro } from "./faro";

export const metadata = { title: "App template" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Faro />
      </body>
    </html>
  );
}
