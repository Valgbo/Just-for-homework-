#!/usr/bin/env node
/* Headless checks for the Cannae simulation.
   Usage: node test/headless.js [runs]
   Runs the battle with historical settings over many seeds, then a few
   what-ifs, and fails (exit code 1) if the history stops emerging. */
'use strict';
const path = require('path');
const Sim = require(path.join(__dirname, '..', 'sim.js'));

const RUNS = +process.argv[2] || 20;
const fmtT = (t) => (t == null ? '   -  ' : `${Math.floor(t / 3600)}h${String(Math.floor((t % 3600) / 60)).padStart(2, '0')}m`);
const k = (n) => (n / 1000).toFixed(1).padStart(5) + 'k';
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

function batch(label, params, runs, verbose) {
  const rows = [];
  const t0 = Date.now();
  for (let i = 0; i < runs; i++) {
    const b = new Sim.Battle(Object.assign({}, params, { seed: 1000 + i }));
    b.runToEnd();
    const r = b.result, f = b.fired;
    rows.push({ r, f });
    if (verbose) {
      console.log(
        `  seed ${1000 + i}  cav ${fmtT(f.cavalry)}  inf ${fmtT(f.infantry)}  rcBroken ${fmtT(f.romCavBroken ?? f.romCavBrokenNoRide)}` +
        `  allied ${fmtT(f.alliedBroken)}  wheel ${fmtT(f.wheel)}  rear ${fmtT(f.rear)}  collapse ${fmtT(f.collapse)}  end ${fmtT(r.t)}` +
        `  | R killed ${k(r.romanKilled)} esc ${k(r.romanEscaped)} trapped ${k(r.romanTrapped + r.romanStanding)} | C killed ${k(r.carthKilled)}  win ${r.winner}`
      );
    }
  }
  const ms = Date.now() - t0;
  const s = {
    label,
    envelop: rows.filter((x) => x.f.wheel != null && x.f.rear != null).length / runs,
    cWins: rows.filter((x) => x.r.winner === 'C').length / runs,
    romanKilled: median(rows.map((x) => x.r.romanKilled)),
    carthKilled: median(rows.map((x) => x.r.carthKilled)),
    msPerRun: Math.round(ms / runs),
  };
  console.log(`${label.padEnd(36)} envelopment ${(s.envelop * 100).toFixed(0).padStart(3)}%  Carthage wins ${(s.cWins * 100).toFixed(0).padStart(3)}%` +
    `  median Roman dead ${k(s.romanKilled)}  Carthaginian dead ${k(s.carthKilled)}  (${s.msPerRun} ms/run)`);
  return s;
}

const verbose = process.argv.includes('-v');
const hist = batch('Historical', {}, RUNS, verbose);
const noCav = batch('Roman cavalry edge (R 9k vs C 5k)', { carthCavalry: 5000, romanCavalry: 9000 }, Math.ceil(RUNS / 2), verbose);
const rigid = batch('Rigid centre', { centreYield: 0 }, Math.ceil(RUNS / 2), verbose);
const normal = batch('Normal Roman depth (3 ranks)', { romanDepth: 3 }, Math.ceil(RUNS / 2), verbose);
batch('No ride around', { hasdrubalRide: false }, Math.ceil(RUNS / 2), verbose);

const fails = [];
if (hist.envelop < 0.9) fails.push(`historical envelopment in only ${(hist.envelop * 100).toFixed(0)}% of runs (want >= 90%)`);
if (hist.romanKilled < 45000 || hist.romanKilled > 72000) fails.push(`historical Roman dead ${hist.romanKilled} outside 45k-72k`);
if (hist.carthKilled < 3500 || hist.carthKilled > 12000) fails.push(`historical Carthaginian dead ${hist.carthKilled} outside 3.5k-12k`);
if (noCav.envelop > hist.envelop - 0.3) fails.push('removing the cavalry advantage should make the envelopment much rarer');

if (fails.length) { console.log('\nFAIL\n - ' + fails.join('\n - ')); process.exit(1); }
console.log('\nPASS');
