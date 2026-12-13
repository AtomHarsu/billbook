export const metadata = { title: "You're offline — BillBook" };

export default function OfflinePage() {
  return (
    <main className="min-h-screen flex items-center justify-center px-6">
      <div className="max-w-sm text-center">
        <div className="mx-auto mb-5 w-12 h-12 rounded-full bg-bottle-50 text-bottle-600 flex items-center justify-center text-xl" aria-hidden>
          ⌁
        </div>
        <h1 className="font-serif text-xl text-ink">You&apos;re offline</h1>
        <p className="mt-2 text-sm text-ink-soft">
          BillBook needs an internet connection to show and save your invoices, so nothing is lost or out of date. Check
          your connection and try again.
        </p>
        <a href="/" className="btn btn-primary mt-5 inline-flex">
          Try again
        </a>
      </div>
    </main>
  );
}
