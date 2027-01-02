import * as React from 'react'

type Props = {
  title: string
  description?: string
  children: React.ReactNode
}

/** A titled box, so it's clear where one part of a map form ends. */
export const FormSection = React.forwardRef<HTMLElement, Props>(
  function FormSection({ title, description, children }, ref) {
    const headingId = React.useId()
    return (
      <section
        ref={ref}
        aria-labelledby={headingId}
        className="mb-4 rounded-lg border border-border bg-background/40"
      >
        <header className="border-border border-b bg-accent/40 px-3 py-2">
          <h3 id={headingId} className="m-0 font-semibold text-base">
            {title}
          </h3>
          {description && (
            <p className="m-0 text-muted-foreground text-sm">{description}</p>
          )}
        </header>
        <div className="p-3">{children}</div>
      </section>
    )
  },
)
