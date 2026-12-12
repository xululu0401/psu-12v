'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../core.js');

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('1. Default scenario matches exact hand-derived 12V rail, peak excursion, and wall power numbers', () => {
  const res = Core.analyze(Core.DEFAULT_INPUT);
  assert.equal(res.ok, true);
  const c = res.current;
  assert.equal(c.infeasible, false);
  // 45A * 12V = 540W; cont12V = 290+150+40 = 480W; totalCont = 515W
  assert.equal(c.rail12VRatedW, 540);
  assert.equal(c.cont12VW, 480);
  assert.equal(c.totalContW, 515);
  assert.ok(Math.abs(c.load12VPct - (480 / 540 * 100)) < 1e-9);
  assert.ok(Math.abs(c.loadTotalPct - (515 / 650 * 100)) < 1e-9);
  // Peak: 290*1.7 + 150 + 40 = 683W vs 540*1.2 = 648W => peak_trip
  assert.ok(Math.abs(c.peak12VW - 683) < 1e-9);
  assert.ok(Math.abs(c.capPeak12VW - 648) < 1e-9);
  assert.equal(c.status, 'peak_trip');
  // Wall input: 515 / 0.87
  assert.ok(Math.abs(c.wallInputW - (515 / 0.87)) < 1e-9);
  assert.ok(Math.abs(c.psuHeatW - (515 / 0.87 - 515)) < 1e-9);
  // Required +12V: max(480/0.8=600, 683/1.2=569.17) = 600W => 50A
  assert.equal(c.req12VAmps, 50);
  // Max safe GPU TDP: min(540*0.8 - 190 = 242, (648 - 190)/1.7 = 269.41) = 242W
  assert.ok(Math.abs(c.maxGpuSafeW - 242) < 1e-9);
});

test('2. Contradictory nameplate (12V rated > total PSU rated) is flagged as infeasible and fixable', () => {
  const bad = { ...Core.DEFAULT_INPUT, psuRatedW: 500, rail12VAmps: 50 }; // 600W > 500W
  const res = Core.analyze(bad);
  assert.equal(res.ok, true);
  assert.equal(res.current.infeasible, true);
  assert.ok(res.suggestions.length >= 1);
  const fixed = Core.analyze({ ...bad, ...res.suggestions[0].patch });
  assert.equal(fixed.current.infeasible, false);
});

test('3. Exact threshold boundary tests for continuous target load and 100% peak excursion', () => {
  // 50A = 600W, target 80% => 480W continuous is safe, 480.1W is tight
  const atLimit = Core.evaluatePsu({ ...Core.DEFAULT_INPUT, psuRatedW: 700, rail12VAmps: 50, psuExcursionMult: 2.0, gpuTdpW: 290, cpuMaxW: 150, other12VW: 40 });
  assert.equal(atLimit.status, 'safe');
  const overTarget = Core.evaluatePsu({ ...Core.DEFAULT_INPUT, psuRatedW: 700, rail12VAmps: 50, psuExcursionMult: 2.0, gpuTdpW: 291, cpuMaxW: 150, other12VW: 40 });
  assert.equal(overTarget.status, 'tight');
  // Peak boundary: 540 * 1.2 = 648W; other=190 => GPU peak = 458W => GPU TDP = 458 / 2 = 229W safe, 230W peak_trip
  const peakSafe = Core.evaluatePsu({ ...Core.DEFAULT_INPUT, gpuTdpW: 229, gpuSpikeMult: 2.0, targetLoadPct: 95 });
  assert.equal(peakSafe.status, 'safe');
  const peakTrip = Core.evaluatePsu({ ...Core.DEFAULT_INPUT, gpuTdpW: 230, gpuSpikeMult: 2.0, targetLoadPct: 95 });
  assert.equal(peakTrip.status, 'peak_trip');
});

test('4. Applying each suggestion moves default scenario out of peak_trip as advertised', () => {
  const res = Core.analyze(Core.DEFAULT_INPUT);
  const up = res.suggestions.find(s => s.id === 'upgrade_psu_rail');
  const atx3 = res.suggestions.find(s => s.id === 'adopt_atx3_excursion');
  const cap = res.suggestions.find(s => s.id === 'cap_gpu_power_limit');
  assert.ok(up && atx3 && cap);

  const afterUp = Core.analyze({ ...Core.DEFAULT_INPUT, ...up.patch });
  assert.equal(afterUp.current.status, 'safe');

  const afterAtx3 = Core.analyze({ ...Core.DEFAULT_INPUT, ...atx3.patch });
  assert.ok(afterAtx3.current.peak12VPct <= 100);

  const afterCap = Core.analyze({ ...Core.DEFAULT_INPUT, ...cap.patch });
  assert.equal(afterCap.current.status, 'safe');
});

test('5. Zero GPU (integrated graphics) works cleanly with no NaN or divide-by-zero', () => {
  const res = Core.analyze(Core.PRESETS[3].input);
  assert.equal(res.ok, true);
  assert.equal(res.current.status, 'safe');
  assert.equal(res.current.gpuPeakW, 0);
  assert.ok(Number.isFinite(res.current.wallInputW));
});

test('6. Invalid inputs are rejected cleanly', () => {
  const bads = [
    null,
    { ...Core.DEFAULT_INPUT, psuRatedW: 100 },
    { ...Core.DEFAULT_INPUT, rail12VAmps: 5 },
    { ...Core.DEFAULT_INPUT, minorRailW: 10 },
    { ...Core.DEFAULT_INPUT, psuExcursionMult: 0.8 },
    { ...Core.DEFAULT_INPUT, effPct: 100 },
    { ...Core.DEFAULT_INPUT, gpuTdpW: -10 },
    { ...Core.DEFAULT_INPUT, gpuSpikeMult: 4 },
    { ...Core.DEFAULT_INPUT, cpuMaxW: 0 },
    { ...Core.DEFAULT_INPUT, other12VW: 5 },
    { ...Core.DEFAULT_INPUT, otherMinorW: 0 },
    { ...Core.DEFAULT_INPUT, targetLoadPct: 40 }
  ];
  for (const b of bads) {
    const r = Core.analyze(b);
    assert.equal(r.ok, false);
    assert.ok(Array.isArray(r.errors) && r.errors.length > 0);
  }
});

test('7. 300 randomized configurations crosschecked against independent electrical power & efficiency formulas', () => {
  const rnd = mulberry32(20261213237);
  let feasibleCount = 0;
  for (let i = 0; i < 300; i++) {
    const psuRatedW = Math.round((300 + rnd() * 1300) / 10) * 10;
    const maxA = Math.floor(psuRatedW / 12);
    const rail12VAmps = Math.max(10, Math.round(maxA * (0.65 + rnd() * 0.35)));
    const inp = {
      psuRatedW,
      rail12VAmps,
      minorRailW: Math.round(60 + rnd() * 100),
      psuExcursionMult: Math.round((1.0 + rnd() * 1.2) * 100) / 100,
      effPct: Math.round((72 + rnd() * 22) * 10) / 10,
      gpuTdpW: Math.round(rnd() * 600),
      gpuSpikeMult: Math.round((1.0 + rnd() * 1.5) * 100) / 100,
      cpuMaxW: Math.round(25 + rnd() * 280),
      other12VW: Math.round(15 + rnd() * 100),
      otherMinorW: Math.round(10 + rnd() * 80),
      targetLoadPct: Math.round(60 + rnd() * 30)
    };
    const res = Core.analyze(inp);
    assert.equal(res.ok, true);
    assert.equal(res.tierTable.length, 5);
    const c = res.current;
    if (!c.infeasible) {
      feasibleCount++;
      const p12 = 12 * inp.rail12VAmps;
      const cont12 = inp.gpuTdpW + inp.cpuMaxW + inp.other12VW;
      const tot = cont12 + inp.otherMinorW;
      const pk12 = inp.gpuTdpW * inp.gpuSpikeMult + inp.cpuMaxW + inp.other12VW;
      const wall = tot / (inp.effPct / 100);
      assert.ok(Math.abs(c.rail12VRatedW - p12) < 1e-9);
      assert.ok(Math.abs(c.cont12VW - cont12) < 1e-9);
      assert.ok(Math.abs(c.peak12VW - pk12) < 1e-9);
      assert.ok(Math.abs(c.wallInputW - wall) < 1e-9);
      assert.ok(Math.abs(c.psuHeatW - (wall - tot)) < 1e-9);
      // Energy conservation: total DC + heat == AC wall input
      assert.ok(Math.abs(c.totalContW + c.psuHeatW - c.wallInputW) < 1e-9);
    }
  }
  assert.ok(feasibleCount > 250);
});
