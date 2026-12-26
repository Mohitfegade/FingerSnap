import {
  Download,
  Heart,
  Images,
  Lock,
  MonitorPlay,
  QrCode,
  ShieldCheck,
  Smartphone,
} from 'lucide-react'

export const CORE_FEATURES = [
  {
    id: 'qr-sharing',
    title: 'Instant QR sharing',
    description:
      'Every published event gets a dedicated link, scannable QR code, and printable A4 poster. Place it on table cards, project it on stage, or share it in an invite — guests scan and land straight inside the album.',
    status: 'live',
    statusLabel: 'Live now',
    icon: QrCode,
    visual: 'qr',
  },
  {
    id: 'no-registration',
    title: 'No mandatory guest registration',
    description:
      'Nobody wants to create an account or verify an email just to upload three photos from a friend’s wedding. Guests open the link, optionally enter their name, and join in seconds.',
    status: 'live',
    statusLabel: 'Live now',
    icon: Smartphone,
    visual: 'upload-flow',
  },
  {
    id: 'collaborative-albums',
    title: 'Collaborative cloud albums',
    description:
      'Collect photos and permitted video clips from every attendee in one shared gallery (Free plan: 30 photos, 0 videos) instead of scattered WhatsApp forwards and expiring drive links.',
    status: 'live',
    statusLabel: 'Live now',
    icon: Images,
    visual: 'collage',
  },
  {
    id: 'moderation',
    title: 'Organiser moderation',
    description:
      'Hold new guest uploads for approval before they go public, and approve, reject, or remove submissions from your event Media dashboard. Guests can track their status under My uploads.',
    status: 'live',
    statusLabel: 'Live now',
    icon: ShieldCheck,
    visual: 'moderation',
  },
]

export const UPCOMING_FEATURES = [
  {
    id: 'like-discover',
    title: 'Likes and favourites on live albums',
    description:
      'Try liking photos and filtering by Favourites inside the Sunset Sessions demo today. Production likes and favourites are not yet available on live event albums.',
    status: 'planned',
    statusLabel: 'Demo preview only',
    icon: Heart,
  },
  {
    id: 'live-slideshow',
    title: 'Live event slideshow',
    description:
      'Project new guest photos onto venue TVs or stage screens in real time as memories arrive throughout the evening.',
    status: 'planned',
    statusLabel: 'Not yet available',
    icon: MonitorPlay,
  },
  {
    id: 'private-galleries',
    title: 'Passcode & approval-to-join access',
    description:
      'Live events support link-and-QR access today. Optional passcode gates and approval-before-joining privacy modes are not yet available.',
    status: 'planned',
    statusLabel: 'Not yet available',
    icon: Lock,
  },
  {
    id: 'bulk-download',
    title: 'Bulk ZIP downloads',
    description:
      'Individual downloads work on live albums today when enabled by the organiser. One-click bulk ZIP archive exports are not yet available.',
    status: 'planned',
    statusLabel: 'Not yet available',
    icon: Download,
  },
]
