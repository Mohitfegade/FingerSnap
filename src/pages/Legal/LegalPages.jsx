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
          FingerSnap Preview Notice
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
  useDocumentTitle('Privacy', 'How Module 01 handles local demo storage and planned privacy design.')
  return (
    <LegalShell title="Privacy policy (draft)" updated="Module 01 frontend preview — pre-launch">
      <p>
        This Module 01 build runs entirely inside your browser. FingerSnap does not yet operate
        live user accounts, cloud photo storage, or payment processing.
      </p>
      <section className="space-y-2">
        <h2 className="font-[var(--font-heading)] text-lg font-bold text-ink">
          Local browser storage in the demo
        </h2>
        <p>
          Theme preference, demo likes, and draft events are saved in localStorage. Photos and
          videos you add in the Sunset Sessions demo are saved strictly inside your browser’s
          IndexedDB so they persist across refreshes. Nothing is uploaded to a remote server or
          shared with other devices.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-[var(--font-heading)] text-lg font-bold text-ink">
          Clearing your demo data
        </h2>
        <p>
          You can remove individual local uploads or use the Reset demo button inside the Sunset
          Sessions gallery at any time to clear stored demo data.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-[var(--font-heading)] text-lg font-bold text-ink">
          Before commercial launch
        </h2>
        <p>
          A complete legal privacy policy covering Indian and international data-protection
          obligations will be published alongside Supabase cloud storage and authentication in
          future modules.
        </p>
      </section>
    </LegalShell>
  )
}

export function TermsPage() {
  useDocumentTitle('Terms', 'Draft preview terms for FingerSnap Module 01.')
  return (
    <LegalShell title="Terms of use (draft)" updated="Module 01 frontend preview — pre-launch">
      <p>
        FingerSnap is currently in early product development. The live demo gallery, proposed INR
        event pricing, and local draft builder are provided to showcase the planned experience.
      </p>
      <section className="space-y-2">
        <h2 className="font-[var(--font-heading)] text-lg font-bold text-ink">
          No active charges or cloud hosting
        </h2>
        <p>
          Selecting a proposed plan (Free, Basic, Premium, or Pro) creates a local browser draft
          only. No orders, invoices, or payment transactions are processed in this release.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-[var(--font-heading)] text-lg font-bold text-ink">
          Media ownership & moderation
        </h2>
        <p>
          Production terms published prior to public launch will clearly address contributor media
          permissions, organiser moderation responsibilities, retention cutoffs, and acceptable use.
        </p>
      </section>
    </LegalShell>
  )
}

export function ContactPage() {
  useDocumentTitle('Contact', 'FingerSnap early preview contact and launch status.')
  return (
    <LegalShell title="Contact" updated="Early product preview — official channels launching soon">
      <p>
        Official support email addresses, business registration details, and social channels will be
        published here once FingerSnap opens public onboarding.
      </p>
      <p>
        In the meantime, explore the interactive Sunset Sessions demo gallery or test the event
        draft builder to experience how the product works.
      </p>
      <div className="flex flex-wrap gap-3 pt-2">
        <Link to={ROUTES.demo}>
          <Button>Explore live demo</Button>
        </Link>
        <Link to={ROUTES.createEvent}>
          <Button variant="outline">Try draft builder</Button>
        </Link>
      </div>
    </LegalShell>
  )
}
