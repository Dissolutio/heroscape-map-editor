import { MdAutorenew } from 'react-icons/md'
import { IconButton } from '@/components/ui/button'
import { TextField } from '@/components/ui/input'
import { genRandomMapName } from '../utils/genRandomMapName'

export function MapNameField({
  value,
  onChange,
}: {
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div className="flex w-full items-center gap-1 px-1 py-4">
      <TextField
        id="newMapName"
        // biome-ignore lint/a11y/noAutofocus: the dialog opens to name the map
        autoFocus
        required
        value={value}
        name="newMapName"
        onChange={(event) => onChange(event.target.value)}
        label="Map Title"
        type="text"
        className="flex-1"
      />
      <IconButton
        title="Generate new random map name"
        aria-label="Generate new random map name"
        className="mt-5"
        onClick={() => onChange(genRandomMapName())}
      >
        <MdAutorenew />
      </IconButton>
    </div>
  )
}
