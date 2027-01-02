/**
 * Lets the browser's Back button close things that are open over the map. Each
 * open thing gets one history entry. The entries are matched to what is open in
 * a microtask, so swapping one thing for another in the same render, or a
 * StrictMode remount, leaves history alone.
 */
type BackStackWindow = Pick<Window, 'history' | 'location' | 'addEventListener'>

const STATE_KEY = 'hexoBack'

export function createBackStack(win: BackStackWindow) {
  const open: { close: () => void; reopen?: () => void }[] = []
  // set by returnOnBack(), taken by the next thing that opens
  let pending: (() => void) | undefined
  // StrictMode closes and reopens a dialog as it mounts; it keeps its reopen
  let released: { close: () => void; reopen?: () => void } | undefined
  const levelOf = (state: unknown): number =>
    (state as { [STATE_KEY]?: number } | null)?.[STATE_KEY] ?? 0
  // history entries of ours at or below the current one (survives a reload)
  let depth = levelOf(win.history.state)
  let isGoingBack = false
  let href = win.location.href

  // The entry we land on can hold an older URL, so keep the one on screen.
  const keepUrl = () => {
    if (win.location.href !== href) {
      win.history.replaceState(win.history.state, '', href)
    }
  }

  const sync = () => {
    released = undefined
    if (isGoingBack) return
    if (open.length > depth) {
      while (depth < open.length) {
        depth++
        win.history.pushState({ [STATE_KEY]: depth }, '')
      }
    } else if (open.length < depth) {
      isGoingBack = true
      href = win.location.href
      win.history.go(open.length - depth)
    }
  }

  // wouter announces these two, see its use-browser-location
  for (const type of ['pushState', 'replaceState']) {
    win.addEventListener(type, () => {
      href = win.location.href
    })
  }
  // whatever the person does next is not what returnOnBack() was about
  for (const type of ['pointerdown', 'keydown']) {
    win.addEventListener(
      type,
      () => {
        pending = undefined
      },
      true,
    )
  }
  win.addEventListener('popstate', (event) => {
    depth = levelOf((event as PopStateEvent).state)
    keepUrl()
    if (isGoingBack) {
      isGoingBack = false
    } else {
      // the person pressed Back (or Forward, which sync() undoes)
      for (const entry of open.splice(depth).reverse()) {
        entry.close()
        entry.reopen?.()
      }
    }
    sync()
  })

  return {
    /**
     * The next thing opened calls `reopen` if Back is what closes it: for a
     * menu that closes itself to open a dialog. It has to open before the
     * person's next press or key, though it may load first.
     */
    returnOnBack(reopen: () => void) {
      pending = reopen
    },
    /** Returns the function to call when it is closed by any other way. */
    add(close: () => void) {
      const reopen = released?.close === close ? released.reopen : pending
      const entry = { close, reopen }
      if (released?.close !== close) pending = undefined
      open.push(entry)
      queueMicrotask(sync)
      return () => {
        const index = open.indexOf(entry)
        if (index < 0) return
        open.splice(index, 1)
        released = entry
        queueMicrotask(sync)
      }
    },
  }
}
