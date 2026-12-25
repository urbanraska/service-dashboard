import './globals.css'

export const metadata = { title: 'Service health' }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>
}
