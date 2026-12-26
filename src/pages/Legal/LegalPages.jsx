import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Container } from '@/components/ui/Container'
import { ROUTES } from '@/constants/routes'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

function LegalShell({ title, updated, children }) {
  return (
    <div className="bg-bg py-14 sm:py-20">
      <Container className="max-w-3xl">
        <p className="text-xs font-semibold tracking-[0.08em] text-primary uppercase">
          FingerSnap Notice
        </p>
        <h1 className="mt-3 font-[var(--font-heading)] text-3xl font-extrabold tracking-[-0.03em] text-ink sm:text-4xl">
          {title}
        </h1>
        <p className="mt-2 text-xs text-ink-tertiary">{updated}</p>
        <div className="mt-8 space-y-6 text-[0.9375rem] leading-relaxed text-ink-secondary">
          {children}
        </div>
        <div className="mt-10 border-t border-line pt-6">
          <Link to={ROUTES.home}>
            <Button variant="outline" size="sm">
              Back to home
            </Button>
          </Link>
        </div>
      </Container>
    </div>
  )
}

export function PrivacyPage() {
  useDocumentTitle(
    'Privacy',
    'How FingerSnap handles organiser accounts, cloud event albums, and local demo storage.',
  )
  return (
    <LegalShell title="Privacy policy (draft)" updated="Draft notice — live event albums">
      <p>
        FingerSnap runs organiser accounts, event albums, anonymous guest participation, and cloud
        photo/video storage via Supabase using private storage buckets and signed access URLs.
        Online checkout and payment processing are not yet enabled.
      </p>
      <section className="space-y-2">
        <h2 className="font-[var(--font-heading)] text-lg font-bold text-ink">
          Local browser storage &amp; demo gallery
        </h2>
        <p>
          Theme preference, view mode, and QR poster style preferences are saved locally in your
          browser via localStorage. In the separate Sunset Sessions demo gallery, sample likes and
          temporary uploads stay strictly inside your browser’s IndexedDB and are never uploaded
          to a server or shared between devices.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-[var(--font-heading)] text-lg font-bold text-ink">
          Managing &amp; clearing your data
        </h2>
        <p>
          Guests can delete their own uploads or leave an event at any time. Organisers can delete
          drafts, remove media submissions, or unpublish and archive events from their dashboard.
          Inside the Sunset Sessions demo, use Reset demo to clear local sample data.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-[var(--font-heading)] text-lg font-bold text-ink">
          Before commercial billing opens
        </h2>
        <p>
          A complete legal privacy policy covering applicable data-protection obligations and
          retention rules will be published before paid checkout and commercial subscriptions open.
        </p>
      </section>
    </LegalShell>
  )
}

export function TermsPage() {
  useDocumentTitle('Terms', 'Draft terms of use for FingerSnap.')
  return (
    <LegalShell title="Terms of use (draft)" updated="Draft notice — live event albums">
      <p>
        FingerSnap lets organisers create, publish, and share collaborative event photo albums
        under the Free plan (up to 30 photos, 0 videos), including QR codes, printable A4 posters,
        anonymous guest joining, and upload moderation.
      </p>
      <section className="space-y-2">
        <h2 className="font-[var(--font-heading)] text-lg font-bold text-ink">
          No online payments yet
        </h2>
        <p>
          Paid tiers (Basic, Premium, and Pro) are listed as proposed pricing only. Online checkout
          and paid plan upgrades are not yet enabled, so no orders, invoices, or payment
          transactions are processed.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-[var(--font-heading)] text-lg font-bold text-ink">
          Media ownership &amp; moderation
        </h2>
        <p>
          Organisers control guest upload, download, and approval settings for each published
          event and may approve, reject, or remove submissions. Final commercial terms addressing
          contributor permissions, retention windows, and acceptable use will be published before
          paid checkout opens.
        </p>
      </section>
    </LegalShell>
  )
}

export function ContactPage() {
  useDocumentTitle('Contact', 'FingerSnap contact and support availability.')
  return (
    <LegalShell title="Contact" updated="Official support channels not yet published">
      <p>
        Official support email addresses, business registration details, and social channels are
        not yet published here.
      </p>
      <p>
        In the meantime, create and publish a Free event from your dashboard or explore the
        interactive Sunset Sessions demo gallery.
      </p>
      <div className="flex flex-wrap gap-3 pt-2">
        <Link to={ROUTES.demo}>
          <Button>Explore live demo</Button>
        </Link>
        <Link to={ROUTES.createEvent}>
          <Button variant="outline">Create an event</Button>
        </Link>
      </div>
    </LegalShell>
  )
}
