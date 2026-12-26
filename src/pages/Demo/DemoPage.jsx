import { useMemo, useState } from 'react'
import {
  Calendar,
  Grid3x3,
  Heart,
  Image as ImageIcon,
  Info,
  LayoutDashboard,
  MapPin,
  QrCode,
  RotateCcw,
  Share2,
  Upload,
  Users,
} from 'lucide-react'
import { QRShareModal } from '@/components/events/QRShareModal'
import { ImageViewer } from '@/components/gallery/ImageViewer'
import { MediaCard } from '@/components/gallery/MediaCard'
import { DemoUploadModal } from '@/components/upload/DemoUploadModal'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Container } from '@/components/ui/Container'
import { Dropdown } from '@/components/ui/Dropdown'
import { EmptyState } from '@/components/ui/EmptyState'
import { GallerySkeleton } from '@/components/ui/LoadingSkeleton'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/hooks/useToast'
import { DEMO_EVENT } from '@/data/demoGallery'
import { useDemoGallery } from '@/hooks/useDemoGallery'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { cn } from '@/lib/cn'

const SORT_OPTIONS = [
  { value: 'latest', label: 'Latest' },
  { value: 'most-liked', label: 'Most liked' },
]

export function DemoPage() {
  useDocumentTitle(
    `${DEMO_EVENT.title} — Live Demo`,
    'Explore the interactive FingerSnap sample event gallery. Filter media, like moments, upload locally, and scan the QR code.',
  )

  const {
    items,
    stats,
    isHydrating,
    storageError,
    toggleLike,
    addLocalUploads,
    removeLocalUpload,
    resetDemo,
  } = useDemoGallery()
  const { addToast } = useToast()

  const [filter, setFilter] = useState('all')
  const [sortBy, setSortBy] = useState('latest')
  const [layout, setLayout] = useState('masonry')
  const [viewerIndex, setViewerIndex] = useState(null)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [qrOpen, setQrOpen] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)

  const filteredItems = useMemo(() => {
    let list = items
    if (filter === 'photos') list = list.filter((item) => item.type === 'photo')
    if (filter === 'videos') list = list.filter((item) => item.type === 'video')
    if (filter === 'favourites') list = list.filter((item) => item.isLiked)
    if (filter === 'my-uploads') list = list.filter((item) => item.isUserUpload)

    const sorted = [...list]
    if (sortBy === 'most-liked') {
      sorted.sort((a, b) => {
        if (b.likeCount !== a.likeCount) return b.likeCount - a.likeCount
        return new Date(b.capturedAt).getTime() - new Date(a.capturedAt).getTime()
      })
    } else {
      sorted.sort((a, b) => new Date(b.capturedAt).getTime() - new Date(a.capturedAt).getTime())
    }
    return sorted
  }, [items, filter, sortBy])

  const filterTabs = [
    { id: 'all', label: 'All media', count: stats.totalMedia },
    { id: 'photos', label: 'Photos', count: stats.photoCount },
    { id: 'videos', label: 'Videos', count: stats.videoCount },
    { id: 'favourites', label: 'Favourites', count: stats.favouritesCount },
    { id: 'my-uploads', label: 'My uploads', count: stats.myUploadsCount },
  ]

  const handleOpenMedia = (itemId) => {
    const idx = filteredItems.findIndex((item) => item.id === itemId)
    if (idx >= 0) setViewerIndex(idx)
  }

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}${DEMO_EVENT.sharePath}`
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${DEMO_EVENT.title} — FingerSnap Demo`,
          text: 'Explore the Sunset Sessions interactive event gallery preview.',
          url: shareUrl,
        })
        return
      } catch (err) {
        if (err?.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl)
      addToast({
        variant: 'success',
        title: 'Demo link copied',
        description: shareUrl,
      })
    } catch {
      setQrOpen(true)
    }
  }

  const handleDownload = (item) => {
    const link = document.createElement('a')
    link.href = item.src
    link.download = item.fileName || `fingersnap-${item.id}`
    document.body.appendChild(link)
    link.click()
    link.remove()
    addToast({
      variant: 'success',
      title: 'Download started',
      description: item.fileName || 'Saving file from demo gallery.',
    })
  }

  const handleUpload = async (payload) => {
    const saved = await addLocalUploads(payload)
    if (saved.length === 0) return
    setFilter('all')
    setSortBy('latest')
    addToast({
      variant: 'success',
      title:
        saved.length === 1
          ? 'Added to your local demo'
          : `${saved.length} files added to local demo`,
      description: 'Saved in this browser only via IndexedDB (not shared across devices).',
    })
  }

  const handleDelete = async (item) => {
    const wasOpen = viewerIndex !== null
    await removeLocalUpload(item.id)
    if (wasOpen) setViewerIndex(null)
    addToast({
      variant: 'info',
      title: 'Local upload removed',
      description: item.fileName,
    })
  }

  const handleResetConfirm = async () => {
    await resetDemo()
    setViewerIndex(null)
    setResetOpen(false)
    setFilter('all')
    setSortBy('latest')
    addToast({
      variant: 'info',
      title: 'Demo reset',
      description: 'Local likes and uploaded browser files have been cleared.',
    })
  }

  return (
    <div className="bg-bg pb-20">
      {/* Full-width photographic event cover */}
      <section className="relative overflow-hidden bg-[#101014]">
        <img
          src={DEMO_EVENT.coverImage}
          alt={DEMO_EVENT.coverAlt}
          className="h-[340px] w-full object-cover object-center sm:h-[400px] lg:h-[430px]"
          loading="eager"
          fetchPriority="high"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#101014]/92 via-[#101014]/45 to-[#101014]/30"
        />

        <Container className="absolute inset-0 flex flex-col justify-between py-6 sm:py-8">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="overlay">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
              Interactive sample event
            </Badge>
            <Badge variant="overlay">Demo mode · local storage only</Badge>
          </div>

          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h1 className="font-[var(--font-heading)] text-[clamp(2rem,4.4vw,3.35rem)] font-extrabold leading-[1.06] tracking-[-0.03em] text-white">
                {DEMO_EVENT.title}
              </h1>
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-white/85">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-4 w-4 text-white/70" aria-hidden="true" />
                  {DEMO_EVENT.displayDate}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-white/70" aria-hidden="true" />
                  {DEMO_EVENT.location}
                </span>
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Users className="h-4 w-4 text-white/70" aria-hidden="true" />
                  {stats.contributors} contributors
                </span>
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <ImageIcon className="h-4 w-4 text-white/70" aria-hidden="true" />
                  {stats.totalMedia} items
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button variant="outline-light" size="sm" onClick={handleShare}>
                <Share2 className="h-4 w-4" aria-hidden="true" />
                Share
              </Button>
              <Button variant="outline-light" size="sm" onClick={() => setQrOpen(true)}>
                <QrCode className="h-4 w-4" aria-hidden="true" />
                QR code
              </Button>
              <Button size="sm" onClick={() => setUploadOpen(true)}>
                <Upload className="h-4 w-4" aria-hidden="true" />
                Upload media
              </Button>
            </div>
          </div>
        </Container>
      </section>

      {/* Honest sample-event notice bar */}
      <div className="border-b border-line bg-bg-secondary/70">
        <Container className="flex flex-col gap-3 py-3 text-xs text-ink-secondary sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2 sm:items-center">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary sm:mt-0" aria-hidden="true" />
            <span>{DEMO_EVENT.note}</span>
          </p>
          <button
            type="button"
            onClick={() => setResetOpen(true)}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 self-start font-medium text-ink-secondary underline-offset-4 transition-colors hover:text-ink hover:underline sm:self-auto"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset demo
          </button>
        </Container>
      </div>

      {/* Gallery controls */}
      <Container className="pt-8">
        {storageError ? (
          <div className="mb-6 rounded-xl border border-warning/30 bg-[var(--color-warning-soft)] px-4 py-3 text-xs text-ink">
            {storageError} Sample gallery browsing and likes still work normally.
          </div>
        ) : null}

        <div className="flex flex-col gap-4 border-b border-line pb-5 lg:flex-row lg:items-center lg:justify-between">
          {/* Filter tabs */}
          <div
            role="tablist"
            aria-label="Filter gallery media"
            className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0"
          >
            {filterTabs.map((tab) => {
              const active = filter === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.id)}
                  className={cn(
                    'inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition-colors',
                    active
                      ? 'border-ink bg-ink text-bg'
                      : 'border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink',
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      'text-xs tabular-nums',
                      active ? 'text-bg/75' : 'text-ink-tertiary',
                    )}
                  >
                    {tab.count}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Sort & layout controls */}
          <div className="flex items-center justify-between gap-2.5 sm:justify-end">
            <Dropdown
              triggerLabel="Sort"
              value={sortBy}
              options={SORT_OPTIONS}
              onChange={setSortBy}
            />

            <div
              role="group"
              aria-label="Gallery layout"
              className="inline-flex h-10 items-center rounded-lg border border-line bg-surface p-1"
            >
              <button
                type="button"
                onClick={() => setLayout('grid')}
                aria-pressed={layout === 'grid'}
                aria-label="Uniform grid layout"
                title="Uniform grid"
                className={cn(
                  'inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md transition-colors',
                  layout === 'grid'
                    ? 'bg-surface-muted text-ink'
                    : 'text-ink-tertiary hover:text-ink',
                )}
              >
                <Grid3x3 className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setLayout('masonry')}
                aria-pressed={layout === 'masonry'}
                aria-label="Masonry layout"
                title="Masonry"
                className={cn(
                  'inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md transition-colors',
                  layout === 'masonry'
                    ? 'bg-surface-muted text-ink'
                    : 'text-ink-tertiary hover:text-ink',
                )}
              >
                <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Media grid / masonry / states */}
        <div className="mt-7">
          {isHydrating ? (
            <GallerySkeleton count={8} />
          ) : filteredItems.length === 0 ? (
            filter === 'favourites' ? (
              <EmptyState
                icon={Heart}
                title="No favourites yet"
                description="Tap the heart icon on any photo or video in Sunset Sessions to save it to your local favourites."
                action={
                  <Button variant="outline" onClick={() => setFilter('all')}>
                    Browse all media
                  </Button>
                }
              />
            ) : filter === 'my-uploads' ? (
              <EmptyState
                icon={Upload}
                title="No local uploads yet"
                description="Add a photo or short video clip from your device to test the gallery preview. It stays saved in this browser only."
                action={
                  <Button onClick={() => setUploadOpen(true)}>
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    Upload media
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={ImageIcon}
                title="No matching media"
                description="Try switching back to All media to view the full sample event."
                action={
                  <Button variant="outline" onClick={() => setFilter('all')}>
                    Show all media
                  </Button>
                }
              />
            )
          ) : layout === 'masonry' ? (
            <div className="masonry-grid">
              {filteredItems.map((item) => (
                <MediaCard
                  key={item.id}
                  item={item}
                  layout="masonry"
                  onOpen={handleOpenMedia}
                  onToggleLike={toggleLike}
                  onDownload={handleDownload}
                  onDelete={handleDelete}
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-5 xl:grid-cols-4">
              {filteredItems.map((item) => (
                <MediaCard
                  key={item.id}
                  item={item}
                  layout="grid"
                  onOpen={handleOpenMedia}
                  onToggleLike={toggleLike}
                  onDownload={handleDownload}
                  onDelete={handleDelete}
                />
              ))}
            </div>
          )}
        </div>
      </Container>

      {/* Modals & Full-screen viewer */}
      <ImageViewer
        items={filteredItems}
        activeIndex={viewerIndex}
        onClose={() => setViewerIndex(null)}
        onNavigate={setViewerIndex}
        onToggleLike={toggleLike}
        onDownload={handleDownload}
        onDelete={handleDelete}
      />

      <DemoUploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUpload={handleUpload}
      />

      <QRShareModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        eventTitle={DEMO_EVENT.title}
        eventLocation={DEMO_EVENT.location}
        sharePath={DEMO_EVENT.sharePath}
      />

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        size="sm"
        title="Reset Sunset Sessions demo?"
        description="This clears your local likes and deletes any temporary photos or videos you uploaded in this browser."
      >
        <div className="flex justify-end gap-2.5 pt-2">
          <Button variant="outline" onClick={() => setResetOpen(false)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleResetConfirm}>
            Reset demo
          </Button>
        </div>
      </Modal>
    </div>
  )
}
export default DemoPage
