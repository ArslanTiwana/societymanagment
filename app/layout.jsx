import '@fontsource-variable/dm-sans'
import './tokens.css'
import './ui.css'
import './land/land.css'
import './registry/registry.css'
import './membership/membership.css'
import './bookings/bookings.css'
import './cases/cases.css'
import './dashboard/dashboard.css'
export const dynamic = 'force-dynamic'
export const metadata = { robots: { index: false, follow: false } }
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
