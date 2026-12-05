import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Valorant Tournament Manager',
  description: 'Web-based Valorant community tournament management platform',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}