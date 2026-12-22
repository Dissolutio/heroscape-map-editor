import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'

export function configurePdfWorker(options: { workerSrc: string }) {
  options.workerSrc = workerUrl
}
