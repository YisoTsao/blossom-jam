/** The wall clock, plus a play speed, so tests can run a day quickly without touching the rules. */
let ahead = 0
export const clock = {
  /** How fast play time runs. 1 for players. */
  speed: 1,
  now: () => Date.now() + ahead,
  skip(ms: number) { ahead += ms },
}
