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
      'Every event gets a dedicated QR code and short album link. Print it on table cards, project it on stage, or share it in an invite — guests scan and land straight inside the gallery.',
    status: 'demo',
    statusLabel: 'Available in demo',
    icon: QrCode,
    visual: 'qr',
  },
  {
    id: 'no-registration',
    title: 'No mandatory guest registration',
    description:
      'Nobody wants to create an account or verify an email just to upload three photos from a friend’s wedding. Guests open the link, optionally enter their name, and contribute in seconds.',
    status: 'demo',
    statusLabel: 'Available in demo',
    icon: Smartphone,
    visual: 'upload-flow',
  },
  {
    id: 'collaborative-albums',
    title: 'Collaborative photo and video albums',
    description:
      'Collect photographs and video clips from every attendee in one chronological and masonry gallery instead of scattered WhatsApp forwards and expiring drive links.',
    status: 'demo',
    statusLabel: 'Available in demo',
    icon: Images,
    visual: 'collage',
  },
  {
    id: 'like-discover',
    title: 'Like and discover favourite moments',
    description:
      'Guests tap to like standout frames, filter by Photos, Videos, or Favourites, and surface the most-loved shots instantly without social clutter or follower feeds.',
    status: 'demo',
    statusLabel: 'Available in demo',
    icon: Heart,
    visual: 'likes',
  },
]

export const UPCOMING_FEATURES = [
  {
    id: 'live-slideshow',
    title: 'Live event slideshow',
    description:
      'Project new guest photos onto venue TVs or stage screens in real time as memories arrive throughout the evening.',
    status: 'planned',
    statusLabel: 'Planned for launch',
    icon: MonitorPlay,
  },
  {
    id: 'private-galleries',
    title: 'Private and controlled galleries',
    description:
      'Choose link-and-QR access, passcode protection, or approval-before-publish so only invited guests see your event.',
    status: 'planned',
    statusLabel: 'Planned for launch',
    icon: Lock,
  },
  {
    id: 'bulk-download',
    title: 'Bulk album downloads',
    description:
      'Organisers can export the entire event gallery in a single organised ZIP archive without clicking files one by one.',
    status: 'planned',
    statusLabel: 'Planned for launch',
    icon: Download,
  },
  {
    id: 'moderation',
    title: 'Organiser moderation',
    description:
      'Review, hide, or remove uploads before they appear in the shared gallery or venue slideshow with simple one-tap controls.',
    status: 'planned',
    statusLabel: 'Planned for launch',
    icon: ShieldCheck,
  },
]
