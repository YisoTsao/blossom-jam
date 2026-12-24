/** Single source of time, so tests can run a day quickly without touching the rules. */
let base = Date.now(), virt = base, speed = 1
export const clock = {
  now: () => virt + (Date.now() - base) * speed,
  setSpeed(k: number) { virt = clock.now(); base = Date.now(); speed = k },
  skip(ms: number) { virt += ms },
}
