"use client";

// Renders only when the root layout itself fails. It replaces the layout, so it carries its own
// document, inline brand colors (midnight navy, cyan) and no dependency on app CSS or fonts.
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100dvh", display: "grid", placeItems: "center", background: "#020b19", color: "#fff", fontFamily: "system-ui, sans-serif" }}>
        <main role="alert" style={{ maxWidth: 420, padding: 24, textAlign: "center" }}>
          <title>Something went wrong · NIP Hunter</title>
          <h1 style={{ fontSize: 24, fontWeight: 600, margin: 0 }}>Something went wrong</h1>
          <p style={{ marginTop: 8, fontSize: 14, color: "#9fb3c8" }}>This is on our side. Your saved data is safe. Try again in a moment.</p>
          <button
            onClick={() => retry()}
            style={{ marginTop: 24, minHeight: 44, padding: "10px 20px", border: 0, borderRadius: 999, background: "#22d3ee", color: "#021022", fontWeight: 600, fontSize: 15, cursor: "pointer" }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
