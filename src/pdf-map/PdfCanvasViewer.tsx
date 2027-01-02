import { saveFile } from '../utils/saveFile'
import { Button, IconButton } from '@/components/ui/button'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import {
  MdChevronLeft,
  MdChevronRight,
  MdDownload,
  MdFitScreen,
  MdOpenInNew,
  MdZoomIn,
  MdZoomOut,
} from 'react-icons/md'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { configurePdfWorker } from '../pdf-import/pdfWorker'
import { isDesktop } from '../platform'

const MAX_CANVAS_EDGE = 4096
const MAX_CANVAS_PIXELS = 8_000_000
/** Around a page that fits, in px. */
const PAGE_MARGIN = 48

/** Zooming keeps what is in the middle of the view there. */
function holdScrollCenter(view: HTMLElement | null) {
  if (!view) return () => undefined
  const x = (view.scrollLeft + view.clientWidth / 2) / view.scrollWidth
  const y = (view.scrollTop + view.clientHeight / 2) / view.scrollHeight
  return () => {
    view.scrollLeft = x * view.scrollWidth - view.clientWidth / 2
    view.scrollTop = y * view.scrollHeight - view.clientHeight / 2
  }
}

export function PdfCanvasViewer({
  url,
  filename,
  downloadName,
  loading,
  error,
  onRetry,
}: {
  url: string | null
  filename: string
  downloadName: string
  loading: boolean
  error: string | null
  onRetry: () => void
}) {
  const viewportRef = useRef<HTMLElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const renderTaskRef = useRef<
    import('pdfjs-dist/legacy/build/pdf.mjs').RenderTask | null
  >(null)
  const [pdfDocumentState, setPdfDocumentState] = useState<{
    url: string
    document: import('pdfjs-dist/legacy/build/pdf.mjs').PDFDocumentProxy
  } | null>(null)
  const [pageCount, setPageCount] = useState(0)
  const [pageNumber, setPageNumber] = useState(1)
  const [zoomFactor, setZoomFactor] = useState(1)
  const [viewerSize, setViewerSize] = useState({ width: 0, height: 0 })
  const [loadError, setLoadError] = useState<string | null>(null)
  const [renderError, setRenderError] = useState<string | null>(null)
  const isDesktopScreen = useMediaQuery('(min-width: 801px)')
  const pdfDocument =
    pdfDocumentState?.url === url ? pdfDocumentState.document : null
  const activeError = error ?? loadError ?? renderError
  const isLoading = !activeError && (loading || !url || !pdfDocument)
  const canDownload = Boolean(url) && !loading && !error

  useEffect(() => {
    const element = viewportRef.current
    if (!element) return
    // The whole box: a scrollbar that comes with zooming must not change the
    // size of the page, which could make the scrollbar come and go.
    const observer = new ResizeObserver(() => {
      setViewerSize({
        width: element.offsetWidth,
        height: element.offsetHeight,
      })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    let cancelled = false
    let loadingTask:
      | import('pdfjs-dist/legacy/build/pdf.mjs').PDFDocumentLoadingTask
      | undefined
    setPdfDocumentState(null)
    setPageCount(0)
    setLoadError(null)
    setRenderError(null)
    if (!url) return

    const loadPdf = async () => {
      const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
      if (cancelled) return
      configurePdfWorker(pdfjs.GlobalWorkerOptions)
      loadingTask = pdfjs.getDocument({ url })
      const document = await loadingTask.promise
      if (cancelled) {
        await loadingTask.destroy()
        return
      }
      setPdfDocumentState({ url, document })
      setPageCount(document.numPages)
      setPageNumber((currentPage) =>
        Math.min(Math.max(currentPage, 1), document.numPages),
      )
    }

    void loadPdf().catch((loadFailure: unknown) => {
      if (cancelled) return
      setLoadError(
        loadFailure instanceof Error
          ? loadFailure.message
          : 'Unable to open the PDF.',
      )
    })

    return () => {
      cancelled = true
      renderTaskRef.current?.cancel()
      renderTaskRef.current = null
      if (loadingTask) void loadingTask.destroy().catch(() => undefined)
    }
  }, [url])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!pdfDocument || !canvas || !viewerSize.width || !viewerSize.height)
      return

    let cancelled = false
    let renderTask:
      | import('pdfjs-dist/legacy/build/pdf.mjs').RenderTask
      | undefined
    canvas.dataset.rendered = 'false'
    setRenderError(null)

    const renderPage = async () => {
      try {
        const page = await pdfDocument.getPage(pageNumber)
        if (cancelled) return
        const originalViewport = page.getViewport({ scale: 1 })
        const fitScale = Math.min(
          (viewerSize.width - PAGE_MARGIN) / originalViewport.width,
          (viewerSize.height - PAGE_MARGIN) / originalViewport.height,
        )
        const cssScale = Math.max(0.1, fitScale) * zoomFactor
        const cssWidth = originalViewport.width * cssScale
        const cssHeight = originalViewport.height * cssScale
        const pixelRatio = Math.min(
          window.devicePixelRatio || 1,
          2,
          MAX_CANVAS_EDGE / cssWidth,
          MAX_CANVAS_EDGE / cssHeight,
          Math.sqrt(MAX_CANVAS_PIXELS / (cssWidth * cssHeight)),
        )
        canvas.width = Math.max(1, Math.floor(cssWidth * pixelRatio))
        canvas.height = Math.max(1, Math.floor(cssHeight * pixelRatio))
        const keepCenter = holdScrollCenter(viewportRef.current)
        canvas.style.width = `${cssWidth}px`
        canvas.style.height = `${cssHeight}px`
        keepCenter()
        const context = canvas.getContext('2d', { alpha: false })
        if (!context) throw new Error('Unable to draw the PDF page.')
        renderTask = page.render({
          canvas,
          canvasContext: context,
          viewport: page.getViewport({ scale: cssScale * pixelRatio }),
        })
        renderTaskRef.current = renderTask
        await renderTask.promise
        if (!cancelled) {
          canvas.dataset.rendered = 'true'
          canvas.dataset.renderedUrl = url ?? ''
        }
      } catch (renderFailure: unknown) {
        if (
          cancelled ||
          (renderFailure instanceof Error &&
            renderFailure.name === 'RenderingCancelledException')
        )
          return
        setRenderError(
          renderFailure instanceof Error
            ? renderFailure.message
            : 'Unable to draw the PDF page.',
        )
      }
    }

    void renderPage()
    return () => {
      cancelled = true
      renderTask?.cancel()
      if (renderTaskRef.current === renderTask) renderTaskRef.current = null
    }
  }, [pageNumber, pdfDocument, url, viewerSize, zoomFactor])

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.target !== event.currentTarget) return
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      setPageNumber((currentPage) => Math.max(1, currentPage - 1))
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      setPageNumber((currentPage) => Math.min(pageCount, currentPage + 1))
    }
  }

  const downloadPdf = async () => {
    if (!url || loading || error) return
    await saveFile(filename, await (await fetch(url)).blob())
  }

  const openInNewTab = () => {
    if (url && !loading && !error)
      window.open(url, '_blank', 'noopener,noreferrer')
  }

  const retry = () => {
    setRenderError(null)
    onRetry()
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background">
      <div
        aria-label="PDF controls"
        className="flex shrink-0 flex-wrap items-center justify-center gap-1 border-b border-border bg-background px-2 py-1"
        role="toolbar"
      >
        <IconButton
          aria-label="Previous page"
          disabled={pageNumber <= 1}
          onClick={() => setPageNumber((currentPage) => currentPage - 1)}
          className="size-11"
        >
          <MdChevronLeft />
        </IconButton>
        <span
          aria-live="polite"
          className="min-w-[5.5rem] text-center text-sm tabular-nums"
          data-testid="pdf-page-count"
        >
          Page {pageNumber} of {pageCount || '…'}
        </span>
        <IconButton
          aria-label="Next page"
          disabled={!pageCount || pageNumber >= pageCount}
          onClick={() => setPageNumber((currentPage) => currentPage + 1)}
          className="size-11"
        >
          <MdChevronRight />
        </IconButton>
        <IconButton
          aria-label="Zoom out"
          disabled={zoomFactor <= 0.25}
          onClick={() =>
            setZoomFactor((currentZoom) => Math.max(0.25, currentZoom / 1.25))
          }
          className="size-11"
        >
          <MdZoomOut />
        </IconButton>
        <IconButton
          aria-label="Zoom in"
          disabled={zoomFactor >= 4}
          onClick={() =>
            setZoomFactor((currentZoom) => Math.min(4, currentZoom * 1.25))
          }
          className="size-11"
        >
          <MdZoomIn />
        </IconButton>
        <IconButton
          aria-label="Fit"
          onClick={() => setZoomFactor(1)}
          className="size-11"
        >
          <MdFitScreen />
        </IconButton>
        <Button
          aria-label={downloadName}
          disabled={!canDownload}
          onClick={downloadPdf}
          className="min-h-11 px-3"
          variant="default"
        >
          <MdDownload aria-hidden="true" />
          {isDesktopScreen && 'Download PDF'}
        </Button>
        {isDesktopScreen && !isDesktop && (
          <Button
            disabled={!canDownload}
            onClick={openInNewTab}
            className="min-h-11 px-3"
            variant="outline"
          >
            <MdOpenInNew aria-hidden="true" />
            Open in new tab
          </Button>
        )}
      </div>
      <section
        ref={viewportRef}
        aria-label="PDF page viewer"
        className="min-h-0 flex-1 cursor-default overflow-auto border-0 bg-muted/40 p-2 text-current focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
        data-pdf-url={url ?? ''}
        data-testid="pdf-canvas-viewer"
        onKeyDown={handleKeyDown}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: focus enables arrow-key paging
        tabIndex={0}
      >
        {/* As large as the page: centering a page in a smaller box would put its
            left and top where no scrolling reaches. */}
        <span className="flex h-max min-h-full w-max min-w-full items-center justify-center p-2">
          <canvas
            ref={canvasRef}
            aria-label={`Rendered PDF page ${pageNumber}`}
            className="bg-white shadow-md"
            data-rendered="false"
            data-rendered-url=""
            data-testid="pdf-page-canvas"
          />
        </span>
      </section>
      {isLoading && (
        <div
          aria-live="polite"
          className="shrink-0 border-t border-border px-3 py-1 text-center text-sm text-muted-foreground"
          role="status"
        >
          {url ? 'Updating PDF…' : 'Generating PDF…'}
        </div>
      )}
      {activeError && (
        <div
          className="flex shrink-0 flex-wrap items-center justify-center gap-2 border-t border-border p-2 text-sm text-destructive"
          role="alert"
        >
          <span>{activeError}</span>
          <Button
            className="min-h-11 px-3"
            onClick={retry}
            variant="destructive-outline"
          >
            Retry
          </Button>
        </div>
      )}
    </div>
  )
}
