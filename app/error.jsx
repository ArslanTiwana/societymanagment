'use client'
export default function ErrorPage({ reset }) {
  return (
    <main className="center">
      <section className="panel stack">
        <h1>Connection interrupted</h1>
        <p>We couldn’t load the office. Please try again.</p>
        <button className="btn dark" onClick={reset}>
          Retry
        </button>
      </section>
    </main>
  )
}
