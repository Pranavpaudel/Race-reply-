/**
 * Calls `onFrame` before every repaint, and stops completely while the tab is
 * hidden. Returns a function that ends the loop.
 */
export function startFrameLoop(onFrame: (now: number) => void): () => void {
  let request = 0
  const run = (now: number) => {
    request = requestAnimationFrame(run)
    onFrame(now)
  }
  const onVisibilityChange = () => {
    cancelAnimationFrame(request)
    if (!document.hidden) request = requestAnimationFrame(run)
  }
  document.addEventListener('visibilitychange', onVisibilityChange)
  onVisibilityChange()
  return () => {
    cancelAnimationFrame(request)
    document.removeEventListener('visibilitychange', onVisibilityChange)
  }
}
