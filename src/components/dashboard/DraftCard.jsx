import { EventCard } from '@/components/dashboard/EventCard'

export function DraftCard({ draft, onDuplicate, onDelete, isDuplicating = false }) {
  return (
    <EventCard
      event={draft}
      viewMode="grid"
      onDuplicate={onDuplicate}
      onDelete={onDelete}
      isDuplicating={isDuplicating}
    />
  )
}
