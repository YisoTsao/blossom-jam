// Prints what tests/phase-d.mjs needs: a save on the morning of day n, and what the simulation earns that day from the very same save.
import { Game } from '../src/core/game'
import { newGame, parseSave } from '../src/core/save'
import { playDay } from './bot'
const day = Number(process.argv[2] ?? 3), g = new Game(newGame(Date.now(), 7919 * 5), { today: () => 'd' })
while (g.s.day < day) { playDay(g, 2500); g.closeShop(); g.takeTip(); if (g.town.next) g.town.build(g.town.next); g.nextDay() }
g.save.seen = ['opening', 'item', 'mood', 'big', 'gift', 'wish', 'pal']; g.save.visit = { day: 1e6, step: 1 }; g.s.tutorial = 9; g.s.town.visited = true
const save = JSON.stringify(g.save), p = parseSave(save, Date.now()); if (p.state !== 'ok') throw new Error(p.state)
const h = new Game(p.save, { today: () => 'd' }), from = h.s.coins; const sec = playDay(h, 2500); h.closeShop(); h.takeTip()
console.log(JSON.stringify({ save, from, net: h.s.coins - from, coins: h.s.stats.coins, sec }))
