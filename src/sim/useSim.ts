import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { Sim } from './engine'

export const SPEEDS = [
  { label: '1ヶ月/秒', wps: 4 },
  { label: '1四半期/秒', wps: 13 },
  { label: '半年/秒', wps: 26 },
  { label: '1年/秒', wps: 52 },
  { label: '2年/秒', wps: 104 },
  { label: '最速', wps: 400 },
]

export function useSim() {
  const simRef = useRef<Sim | null>(null)
  if (!simRef.current) simRef.current = new Sim(20250401)
  const [, force] = useReducer((x: number) => x + 1, 0)
  const [playing, setPlaying] = useState(false)
  const [speedIdx, setSpeedIdx] = useState(2)
  const [epoch, setEpoch] = useState(0)
  const pRef = useRef(playing); pRef.current = playing
  const sRef = useRef(speedIdx); sRef.current = speedIdx

  useEffect(() => {
    let raf = 0
    let last = performance.now()
    let acc = 0
    let lastUi = 0
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const sim = simRef.current!
      if (pRef.current && !sim.finished) {
        acc += dt * SPEEDS[sRef.current].wps
        let n = Math.floor(acc)
        acc -= n
        const t0 = performance.now()
        while (n-- > 0 && !sim.finished) {
          sim.step()
          if (performance.now() - t0 > 12) { acc = 0; break }
        }
        if (sim.finished) setPlaying(false)
      }
      if (now - lastUi > 120) { lastUi = now; force() }
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])

  const reset = useCallback((newSeed: boolean) => {
    const seed = newSeed ? Math.floor(Math.random() * 1e9) : 20250401
    simRef.current = new Sim(seed)
    setEpoch((e) => e + 1)
    setPlaying(false)
  }, [])

  return { sim: simRef.current!, playing, setPlaying, speedIdx, setSpeedIdx, epoch, reset }
}
