import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Check,
  Copy,
  Mail,
  MessageCircle,
  RotateCcw,
  Share2,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Field, Input, Textarea } from '@/components/ui/Input'
import { useToast } from '@/hooks/useToast'
import {
  buildDefaultShareMessage,
  getEmailShareUrl,
  getWhatsAppShareUrl,
} from '@/utils/eventUrls'

const ACTION_LINK_BASE =
  'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium whitespace-nowrap transition-[background-color,color,border-color,transform,opacity] duration-150 select-none active:scale-[0.985]'

export function ShareActionsPanel({ eventTitle, shareUrl, isLocalhost = false }) {
  const { addToast } = useToast()
  const manualInputRef = useRef(null)
  const copiedTimerRef = useRef(null)

  const defaultMessage = useMemo(
    () => buildDefaultShareMessage(eventTitle, shareUrl),
    [eventTitle, shareUrl],
  )

  const [customMessage, setCustomMessage] = useState(null)
  const [copied, setCopied] = useState(false)
  const [clipboardBlocked, setClipboardBlocked] = useState(false)

  const message = customMessage ?? defaultMessage
  const messageEdited = customMessage !== null

  const supportsNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) {
        window.clearTimeout(copiedTimerRef.current)
      }
    }
  }, [])

  const handleCopyLink = async () => {
    if (!shareUrl) return
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
        throw new Error('Clipboard API unavailable')
      }
      await navigator.clipboard.writeText(shareUrl)
      setClipboardBlocked(false)
      setCopied(true)
      addToast({
        variant: 'success',
        title: 'Event link copied',
        description: 'Ready to paste into invites, chats, or notes.',
      })
      if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current)
      copiedTimerRef.current = window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setClipboardBlocked(true)
      manualInputRef.current?.focus()
      manualInputRef.current?.select()
      addToast({
        variant: 'warning',
        title: 'Copy manually',
        description: 'Browser clipboard access was blocked. Press Ctrl+C (or ⌘C) to copy.',
      })
    }
  }

  const handleNativeShare = async () => {
    if (!supportsNativeShare) return
    try {
      await navigator.share({
        title: eventTitle || 'FingerSnap Event Album',
        text: message.trim() || defaultMessage,
        url: shareUrl,
      })
    } catch (err) {
      if (err?.name === 'AbortError') return
      addToast({
        variant: 'error',
        title: 'Could not open share sheet',
        description: 'Copy the link or use WhatsApp or email below instead.',
      })
    }
  }

  const whatsappHref = getWhatsAppShareUrl(message.trim() || defaultMessage)
  const emailHref = getEmailShareUrl({
    subject: eventTitle ? `${eventTitle} — Event Album` : 'Event Album on FingerSnap',
    body: message.trim() || defaultMessage,
  })

  return (
    <section className="space-y-5 rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <div>
        <h2 className="font-[var(--font-heading)] text-base font-bold text-ink">
          Share link
        </h2>
        <p className="mt-0.5 text-xs text-ink-secondary">
          Send this link to guests so they can open the event album directly.
        </p>
      </div>

      {isLocalhost ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-warning/30 bg-[var(--color-warning-soft)] px-3.5 py-3 text-xs leading-relaxed text-ink"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-warning"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold text-ink">Local preview URL detected</p>
            <p className="mt-0.5 text-ink-secondary">
              This link points to your local computer and will not open on another phone when
              scanned. Deploy FingerSnap to a public domain before printing or distributing QR
              codes to guests.
            </p>
          </div>
        </div>
      ) : null}

      <div className="space-y-2">
        <label htmlFor="share-event-url" className="block text-xs font-medium text-ink-secondary">
          Public album URL
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id="share-event-url"
            ref={manualInputRef}
            type="text"
            readOnly
            value={shareUrl}
            onFocus={(e) => e.target.select()}
            className="min-w-0 flex-1 bg-bg-secondary font-mono text-xs"
          />
          <Button
            variant={copied ? 'secondary' : 'primary'}
            onClick={handleCopyLink}
            className="sm:w-auto"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-success" aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" aria-hidden="true" />
                Copy link
              </>
            )}
          </Button>
        </div>

        {clipboardBlocked ? (
          <p className="text-xs font-medium text-warning">
            Clipboard access was blocked. The link above is selected — press Ctrl+C (or ⌘C) to
            copy it manually.
          </p>
        ) : null}
      </div>

      {supportsNativeShare ? (
        <Button variant="outline" onClick={handleNativeShare} className="w-full">
          <Share2 className="h-4 w-4" aria-hidden="true" />
          Share via device sheet
        </Button>
      ) : (
        <p className="text-xs text-ink-tertiary">
          Use WhatsApp, email, or copy link below on browsers without a native share menu.
        </p>
      )}

      <div className="border-t border-line pt-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="share-message" className="text-sm font-medium text-ink">
            Invite message
          </label>
          {messageEdited ? (
            <button
              type="button"
              onClick={() => setCustomMessage(null)}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-ink-secondary hover:text-ink"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset message
            </button>
          ) : null}
        </div>

        <Field hint="Prefilled for WhatsApp and email. Edit freely before sending.">
          <Textarea
            id="share-message"
            rows={3}
            value={message}
            onChange={(e) => setCustomMessage(e.target.value)}
          />
        </Field>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className={`${ACTION_LINK_BASE} border border-line bg-surface text-ink hover:border-line-strong hover:bg-bg-secondary`}
          >
            <MessageCircle className="h-4 w-4 text-success" aria-hidden="true" />
            Open in WhatsApp
          </a>

          <a
            href={emailHref}
            className={`${ACTION_LINK_BASE} border border-line bg-surface text-ink hover:border-line-strong hover:bg-bg-secondary`}
          >
            <Mail className="h-4 w-4 text-primary" aria-hidden="true" />
            Share via email
          </a>
        </div>
      </div>
    </section>
  )
}
