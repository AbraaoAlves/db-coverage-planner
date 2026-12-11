import { useEffect, useRef, useState } from 'react'
import type { Coverage } from '../geo/coverage'
import type { CoverageReply, CoverageRequest } from './coverage.worker'

const TRACTS_URL = `${import.meta.env.BASE_URL}data/tracts.bin`

/**
 * Runs the coverage worker: loads the tract file once, then recomputes the
 * distance to the nearest selected site whenever the selection changes.
 */
export function useCoverage(siteIds: readonly string[]) {
  const [coverage, setCoverage] = useState<Coverage>()
  const [positions, setPositions] = useState<Float32Array>()
  const [error, setError] = useState<string>()
  const worker = useRef<Worker>(undefined)
  const latestRequest = useRef(0)

  useEffect(() => {
    const coverageWorker = new Worker(new URL('./coverage.worker.ts', import.meta.url), { type: 'module' })
    coverageWorker.addEventListener('message', ({ data }: MessageEvent<CoverageReply>) => {
      if (data.kind === 'error') setError(data.message)
      else if (data.kind === 'positions') setPositions(data.positions)
      else if (data.requestId === latestRequest.current) setCoverage(data.coverage)
    })
    const load: CoverageRequest = { kind: 'load', url: TRACTS_URL }
    coverageWorker.postMessage(load)
    worker.current = coverageWorker
    return () => coverageWorker.terminate()
  }, [])

  useEffect(() => {
    latestRequest.current += 1
    const select: CoverageRequest = { kind: 'select', requestId: latestRequest.current, siteIds }
    worker.current?.postMessage(select)
  }, [siteIds])

  return { coverage, positions, error }
}
