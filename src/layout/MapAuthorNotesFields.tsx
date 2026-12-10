import type React from 'react'
import { TextField } from '@/components/ui/input'

export const MAP_AUTHOR_FIELD_NAME = 'newAuthorName'
export const MAP_NOTES_FIELD_NAME = 'mapNotes'

type Props = {
  authorName: string
  onAuthorNameChange: (value: string) => void
  mapNotes: string
  onMapNotesChange: (value: string) => void
  authorControl?: React.ReactNode
}

export function MapAuthorNotesFields({
  authorName,
  onAuthorNameChange,
  mapNotes,
  onMapNotesChange,
  authorControl,
}: Props) {
  return (
    <>
      <div className="px-1 py-4">
        <TextField
          id={MAP_AUTHOR_FIELD_NAME}
          name={MAP_AUTHOR_FIELD_NAME}
          value={authorName}
          onChange={(event) => onAuthorNameChange(event.target.value)}
          label="Map Author"
          type="text"
        />
        {authorControl}
      </div>
      <div className="px-1 py-4">
        <TextField
          id={MAP_NOTES_FIELD_NAME}
          name={MAP_NOTES_FIELD_NAME}
          label="Map Notes"
          value={mapNotes}
          onChange={(event) => onMapNotesChange(event.target.value)}
          placeholder="Your notes here..."
          multiline
          rows={4}
        />
      </div>
    </>
  )
}
