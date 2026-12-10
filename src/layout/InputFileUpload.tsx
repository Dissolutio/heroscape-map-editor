import type React from 'react'
import { Button } from '@/components/ui/button'

type Props = {
  mainText: string
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void
  startIcon: React.ReactNode
}

/** A button that opens the file picker (a label wrapping a hidden input). */
export default function InputFileUpload({
  mainText,
  onChange,
  startIcon,
}: Props) {
  return (
    <Button
      // biome-ignore lint/a11y/noLabelWithoutControl: the hidden file input is inside
      render={<label />}
      nativeButton={false}
      variant="default"
      tabIndex={-1}
    >
      {startIcon}
      {mainText}
      <input
        type="file"
        accept=".png,.jpg,image"
        onChange={onChange}
        multiple
        className="sr-only"
      />
    </Button>
  )
}
