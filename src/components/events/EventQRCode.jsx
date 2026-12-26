import { useMemo } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { BRAND_LOGO_SRC } from '@/components/common/BrandLogo'
import { cn } from '@/lib/cn'

export function EventQRCode({
  value,
  size = 200,
  fgColor = '#111114',
  bgColor = '#FFFFFF',
  showLogo = false,
  includeMargin = true,
  svgRef,
  className,
}) {
  const safeValue = String(value || '').trim() || 'https://fingersnap.app'
  const logoSize = useMemo(() => Math.round(size * 0.18), [size])

  const imageSettings = useMemo(() => {
    if (!showLogo) return undefined
    return {
      src: BRAND_LOGO_SRC,
      height: logoSize,
      width: logoSize,
      excavate: true,
    }
  }, [logoSize, showLogo])

  return (
    <div
      ref={svgRef}
      className={cn('inline-flex items-center justify-center leading-none', className)}
    >
      <QRCodeSVG
        value={safeValue}
        size={size}
        level={showLogo ? 'H' : 'M'}
        boostLevel
        fgColor={fgColor}
        bgColor={bgColor}
        marginSize={includeMargin ? 4 : 0}
        title="QR code to open the event album"
        imageSettings={imageSettings}
      />
    </div>
  )
}
