type ScreenshotCapture = () => Promise<Blob>

let captureScreenshot: ScreenshotCapture | null = null

export function registerFeedbackScreenshot(
  capture: ScreenshotCapture,
): () => void {
  captureScreenshot = capture
  return () => {
    if (captureScreenshot === capture) captureScreenshot = null
  }
}

export function canCaptureFeedbackScreenshot() {
  return captureScreenshot !== null
}

export function captureFeedbackScreenshot() {
  if (!captureScreenshot) {
    return Promise.reject(new Error('Screenshot capture is unavailable'))
  }
  return captureScreenshot()
}
