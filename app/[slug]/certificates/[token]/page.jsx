import { ShieldCheck, ShieldAlert } from 'lucide-react'
import { database } from '../../../../lib/data.mjs'
import { verifyCertificate } from '../../../../lib/cases/service.mjs'
const date = (d) =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(d))
export const dynamic = 'force-dynamic'
export const metadata = { title: 'Certificate verification', robots: { index: false, follow: false } }
export default async function Verification({ params }) {
  const { slug, token } = await params
  const info = await verifyCertificate(database(), slug, token)
  const valid = info?.status === 'Valid'
  const Icon = valid ? ShieldCheck : ShieldAlert
  return (
    <main className="center">
      <section className="panel pad case-stack cs-check">
        <Icon size={34} color={valid ? 'var(--success)' : 'var(--alert)'} />
        <small>Certificate verification</small>
        <h1>{info?.status || 'No matching certificate'}</h1>
        {info ? (
          <>
            <h2>{info.society}</h2>
            <p>{info.title}</p>
            <dl className="cs-facts">
              {[
                ['Reference', info.reference],
                ['Issue date', date(info.issued)],
                ['Valid through', info.expires ? date(info.expires) : 'No expiry'],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <p>
              {valid
                ? 'Check these details against the printed certificate.'
                : 'This certificate is no longer valid. Contact the issuing office.'}
            </p>
          </>
        ) : (
          <p>Check the QR code with the issuing society. This link does not confirm a valid certificate.</p>
        )}
      </section>
    </main>
  )
}
