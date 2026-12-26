import { LogoMark } from '@/components/common/BrandLogo'
import { EventQRCode } from '@/components/events/EventQRCode'
import { useResolvedCover } from '@/hooks/useResolvedCover'
import { formatEventDate } from '@/utils/formatters'

function buildMetaLine(event) {
  const dateLabel = event?.event_date ? formatEventDate(event.event_date) : ''
  const locationLabel = String(event?.location || '').trim()
  return [dateLabel, locationLabel].filter(Boolean).join(' · ')
}

export function QRPosterPreview({
  templateId = 'minimal',
  event,
  shareUrl,
  fgColor = '#111114',
  showLogo = false,
  showTitle = true,
  instructionText = 'Scan to open the event album',
  qrRef,
}) {
  const title = String(event?.title || '').trim() || 'Event Album'
  const metaLine = buildMetaLine(event)
  const instruction = String(instructionText || '').trim() || 'Scan to open the event album'
  const cover = useResolvedCover(event?.cover_image_path, event?.event_type)

  if (templateId === 'celebration') {
    return (
      <div
        id="printable-poster"
        className="@container relative mx-auto aspect-[210/297] w-full max-w-[440px] overflow-hidden rounded-2xl bg-[#FBF8F3] text-[#241C14] shadow-[var(--shadow-card)] select-none"
      >
        {/* Double hairline marigold gold frame */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-[3.4cqw] border-[0.35cqw] border-[#D4A853]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-[4.8cqw] border border-[#E6CE96]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-[2.8cqw] left-[2.8cqw] h-[1.4cqw] w-[1.4cqw] rotate-45 bg-[#D4A853]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-[2.8cqw] right-[2.8cqw] h-[1.4cqw] w-[1.4cqw] rotate-45 bg-[#D4A853]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[2.8cqw] left-[2.8cqw] h-[1.4cqw] w-[1.4cqw] rotate-45 bg-[#D4A853]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-[2.8cqw] bottom-[2.8cqw] h-[1.4cqw] w-[1.4cqw] rotate-45 bg-[#D4A853]"
        />

        <div className="relative flex h-full flex-col items-center px-[9cqw] pt-[9cqw] pb-[7cqw] text-center">
          {/* Rounded aspect-fill cover photo */}
          <div className="w-full overflow-hidden rounded-[2.2cqw] border border-[#DFC487] bg-[#F5E7C6] aspect-[16/7.2]">
            <img
              src={cover.src}
              alt={cover.alt}
              className="h-full w-full object-cover object-[50%_25%]"
            />
          </div>

          <p className="mt-[4cqw] text-[1.7cqw] font-bold tracking-[0.18em] text-[#9C7222] uppercase">
            Event album
          </p>

          {showTitle ? (
            <h2 className="mt-[1.6cqw] max-w-full font-[var(--font-heading)] text-[4.6cqw] font-extrabold leading-[1.14] tracking-[-0.025em] text-[#241C14] break-words [overflow-wrap:anywhere]">
              {title}
            </h2>
          ) : null}

          {metaLine ? (
            <p className="mt-[1.5cqw] max-w-full text-[2.2cqw] font-medium text-[#6E5D46] break-words">
              {metaLine}
            </p>
          ) : null}

          <div
            aria-hidden="true"
            className="my-[2.8cqw] h-px w-[11cqw] bg-[#DFC487]"
          />

          {/* High-contrast white QR box */}
          <div className="mt-auto mb-auto flex w-[48cqw] aspect-square items-center justify-center overflow-hidden rounded-[2.6cqw] border border-[#DFC487] bg-white p-[1.2cqw] shadow-[0_10px_28px_-14px_rgba(130,96,30,0.3)]">
            <EventQRCode
              value={shareUrl}
              size={260}
              fgColor={fgColor}
              bgColor="#FFFFFF"
              showLogo={showLogo}
              includeMargin
              svgRef={qrRef}
              className="h-full w-full [&_svg]:h-full [&_svg]:w-full"
            />
          </div>

          <div className="mt-[2.8cqw] max-w-full space-y-[0.8cqw]">
            <p className="font-[var(--font-heading)] text-[2.65cqw] font-bold leading-snug text-[#241C14] break-words">
              {instruction}
            </p>
            <p className="text-[1.85cqw] text-[#6E5D46]">
              Point your phone camera at the QR code above.
            </p>
          </div>

          <div className="mt-[4cqw] inline-flex items-center gap-[1.1cqw] text-[#4A3C2A]">
            <LogoMark
              size={32}
              className="h-[3.2cqw] w-[3.2cqw]"
            />
            <span className="font-[var(--font-heading)] text-[2.1cqw] font-extrabold tracking-[-0.025em]">
              FingerSnap
            </span>
          </div>
        </div>
      </div>
    )
  }

  if (templateId === 'modern') {
    return (
      <div
        id="printable-poster"
        className="@container relative mx-auto aspect-[210/297] w-full max-w-[440px] overflow-hidden rounded-2xl bg-[#101014] text-[#FAFAFA] shadow-[var(--shadow-card)] select-none"
      >
        {/* Top violet geometric stripe */}
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[2.2cqw] bg-[#6C47FF]" />
        {/* Subtle geometric accent triangles */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 right-0 h-[32cqw] w-[36cqw] bg-[#6C47FF]/14"
          style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%)' }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 h-[22cqw] w-[34cqw] bg-[#6C47FF]/12"
          style={{ clipPath: 'polygon(0 0, 100% 100%, 0 100%)' }}
        />

        <div className="relative flex h-full flex-col px-[7.8cqw] pt-[7cqw] pb-[5.8cqw]">
          {/* Header row */}
          <div className="flex items-center justify-between gap-[2cqw] border-b border-white/10 pb-[3.2cqw]">
            <div className="inline-flex items-center gap-[1.4cqw]">
              <LogoMark
                size={36}
                className="h-[4.2cqw] w-[4.2cqw]"
              />
              <span className="font-[var(--font-heading)] text-[2.45cqw] font-extrabold tracking-[-0.03em] text-white">
                FingerSnap
              </span>
            </div>
            <span className="rounded-full border border-[#7D5CFF]/55 bg-[#6C47FF]/22 px-[2cqw] py-[0.65cqw] text-[1.45cqw] font-bold tracking-[0.12em] text-[#D7CCFF] uppercase">
              Event album
            </span>
          </div>

          {/* Center content */}
          <div className="flex flex-1 flex-col items-center justify-center py-[4cqw] text-center">
            {showTitle ? (
              <h2 className="max-w-full font-[var(--font-heading)] text-[5.3cqw] font-extrabold leading-[1.12] tracking-[-0.03em] text-[#FAFAFA] break-words [overflow-wrap:anywhere]">
                {title}
              </h2>
            ) : null}

            {metaLine ? (
              <p className="mt-[1.8cqw] max-w-full text-[2.25cqw] font-medium text-[#ABABB7] break-words">
                {metaLine}
              </p>
            ) : null}

            <div
              aria-hidden="true"
              className="mt-[2.8cqw] h-[0.65cqw] w-[7cqw] rounded-full bg-[#6C47FF]"
            />

            {/* Crisp white QR card */}
            <div className="mt-[4.8cqw] flex w-[52cqw] aspect-square items-center justify-center overflow-hidden rounded-[3cqw] border border-white/15 bg-white p-[1.4cqw] shadow-[0_18px_46px_-18px_rgba(108,71,255,0.45)]">
              <EventQRCode
                value={shareUrl}
                size={260}
                fgColor={fgColor}
                bgColor="#FFFFFF"
                showLogo={showLogo}
                includeMargin
                svgRef={qrRef}
                className="h-full w-full [&_svg]:h-full [&_svg]:w-full"
              />
            </div>

            <p className="mt-[4.4cqw] max-w-full font-[var(--font-heading)] text-[2.85cqw] font-bold leading-snug text-[#FAFAFA] break-words">
              {instruction}
            </p>
            <p className="mt-[0.8cqw] text-[1.95cqw] text-[#ABABB7]">
              Open your phone camera and point at the code above.
            </p>
          </div>

          <div className="border-t border-white/10 pt-[2.8cqw] text-center">
            <p className="text-[1.8cqw] font-medium text-[#8A8A96]">Made with FingerSnap</p>
          </div>
        </div>
      </div>
    )
  }

  // Default: `minimal`
  return (
    <div
      id="printable-poster"
      className="@container relative mx-auto aspect-[210/297] w-full max-w-[440px] overflow-hidden rounded-2xl border border-[#E6E6EC] bg-white text-[#111114] shadow-[var(--shadow-card)] select-none"
    >
      {/* Crisp top accent rule */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[1.15cqw]"
        style={{ backgroundColor: fgColor || '#111114' }}
      />
      {/* Inset hairline frame */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[4.2cqw] border border-[#E6E6EC]"
      />

      <div className="relative flex h-full flex-col items-center px-[9cqw] pt-[10cqw] pb-[7.2cqw] text-center">
        <div className="inline-flex items-center gap-[1.2cqw]">
          <LogoMark size={36} className="h-[3.8cqw] w-[3.8cqw]" />
          <span className="font-[var(--font-heading)] text-[2.55cqw] font-extrabold tracking-[-0.03em] text-[#111114]">
            FingerSnap
          </span>
        </div>

        <p className="mt-[3.4cqw] text-[1.55cqw] font-bold tracking-[0.18em] text-[#8A8A96] uppercase">
          Event album
        </p>

        <div className="flex w-full flex-1 flex-col items-center justify-center py-[3cqw]">
          {showTitle ? (
            <h2 className="max-w-full font-[var(--font-heading)] text-[5cqw] font-extrabold leading-[1.14] tracking-[-0.03em] text-[#111114] break-words [overflow-wrap:anywhere]">
              {title}
            </h2>
          ) : null}

          {metaLine ? (
            <p className="mt-[1.6cqw] max-w-full text-[2.25cqw] font-medium text-[#62626D] break-words">
              {metaLine}
            </p>
          ) : null}

          {/* Generous white quiet-zone QR box */}
          <div className="mt-[4.8cqw] flex w-[52cqw] aspect-square items-center justify-center overflow-hidden rounded-[2.6cqw] border border-[#E6E6EC] bg-white p-[1.4cqw] shadow-[0_12px_30px_-18px_rgba(17,17,20,0.2)]">
            <EventQRCode
              value={shareUrl}
              size={260}
              fgColor={fgColor}
              bgColor="#FFFFFF"
              showLogo={showLogo}
              includeMargin
              svgRef={qrRef}
              className="h-full w-full [&_svg]:h-full [&_svg]:w-full"
            />
          </div>

          <p className="mt-[4.4cqw] max-w-full font-[var(--font-heading)] text-[2.85cqw] font-bold leading-snug text-[#111114] break-words">
            {instruction}
          </p>
          <p className="mt-[0.8cqw] text-[1.95cqw] text-[#62626D]">
            Point your phone camera at the code above.
          </p>
        </div>

        <div className="w-[74cqw] border-t border-[#E6E6EC] pt-[2.8cqw] text-center">
          <p className="text-[1.8cqw] font-medium text-[#8A8A96]">Made with FingerSnap</p>
        </div>
      </div>
    </div>
  )
}
