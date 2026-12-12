(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AppCore = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DEFAULT_INPUT = {
    psuRatedW: 650,
    rail12VAmps: 45,
    minorRailW: 110,
    psuExcursionMult: 1.2,
    effPct: 87,
    gpuTdpW: 290,
    gpuSpikeMult: 1.7,
    cpuMaxW: 150,
    other12VW: 40,
    otherMinorW: 35,
    targetLoadPct: 80
  };

  var PRESETS = [
    {
      id: 'old_650w_trap',
      label: '默认虚构示例（老650W电源 +12V仅45A 带290W显卡）',
      note: '虚构示例：标称650W但+12V只有540W，总瓦数看似够，实则瞬时尖峰越线',
      input: Object.assign({}, DEFAULT_INPUT)
    },
    {
      id: 'atx3_750w_clean',
      label: '足额ATX3.0示例（750W +12V 62A · 2.0×瞬时）',
      note: '虚构示例：足额+12V与高瞬时冗余，持续与尖峰双双在绿区',
      input: Object.assign({}, DEFAULT_INPUT, {
        psuRatedW: 750, rail12VAmps: 62, psuExcursionMult: 2.0, effPct: 90
      })
    },
    {
      id: 'flagship_gpu_spike',
      label: '高功耗旗舰卡示例（450W卡 · 1.8×尖峰 · 220W CPU）',
      note: '虚构示例：双高功耗烤机加瞬时尖峰，测试850W电源承压边界',
      input: {
        psuRatedW: 850, rail12VAmps: 70, minorRailW: 120, psuExcursionMult: 1.3, effPct: 90,
        gpuTdpW: 450, gpuSpikeMult: 1.8, cpuMaxW: 220, other12VW: 50, otherMinorW: 40, targetLoadPct: 80
      }
    },
    {
      id: 'office_igpu',
      label: '核显轻负载办公机（400W +12V 30A · 无独显）',
      note: '虚构示例：无独立显卡的轻载配置，观察低负载效率与余量',
      input: {
        psuRatedW: 400, rail12VAmps: 30, minorRailW: 100, psuExcursionMult: 1.2, effPct: 85,
        gpuTdpW: 0, gpuSpikeMult: 1.0, cpuMaxW: 65, other12VW: 25, otherMinorW: 20, targetLoadPct: 80
      }
    }
  ];

  function cloneInput(inp) {
    return {
      psuRatedW: inp.psuRatedW,
      rail12VAmps: inp.rail12VAmps,
      minorRailW: inp.minorRailW,
      psuExcursionMult: inp.psuExcursionMult,
      effPct: inp.effPct,
      gpuTdpW: inp.gpuTdpW,
      gpuSpikeMult: inp.gpuSpikeMult,
      cpuMaxW: inp.cpuMaxW,
      other12VW: inp.other12VW,
      otherMinorW: inp.otherMinorW,
      targetLoadPct: inp.targetLoadPct
    };
  }

  function isNum(v) {
    return typeof v === 'number' && Number.isFinite(v);
  }

  function validateInput(raw) {
    if (!raw || typeof raw !== 'object') {
      return { ok: false, errors: ['输入对象为空或格式不正确'] };
    }
    var errors = [];
    var psuRatedW = Number(raw.psuRatedW);
    if (!isNum(psuRatedW) || psuRatedW < 200 || psuRatedW > 2000) {
      errors.push('电源标称总瓦数需在 200 到 2,000 W 之间');
    }
    var rail12VAmps = Number(raw.rail12VAmps);
    if (!isNum(rail12VAmps) || rail12VAmps < 10 || rail12VAmps > 170) {
      errors.push('贴纸 +12V 额定电流需在 10 到 170 A 之间');
    }
    var minorRailW = Number(raw.minorRailW);
    if (!isNum(minorRailW) || minorRailW < 40 || minorRailW > 200) {
      errors.push('+3.3V/+5V 联合上限需在 40 到 200 W 之间');
    }
    var psuExcursionMult = Number(raw.psuExcursionMult);
    if (!isNum(psuExcursionMult) || psuExcursionMult < 1.0 || psuExcursionMult > 2.5) {
      errors.push('电源瞬时承压倍率需在 1.0 到 2.5 倍之间');
    }
    var effPct = Number(raw.effPct);
    if (!isNum(effPct) || effPct < 65 || effPct > 96) {
      errors.push('满载转换效率需在 65% 到 96% 之间');
    }
    var gpuTdpW = Number(raw.gpuTdpW);
    if (!isNum(gpuTdpW) || gpuTdpW < 0 || gpuTdpW > 800) {
      errors.push('显卡持续功耗需在 0 到 800 W 之间');
    }
    var gpuSpikeMult = Number(raw.gpuSpikeMult);
    if (!isNum(gpuSpikeMult) || gpuSpikeMult < 1.0 || gpuSpikeMult > 3.0) {
      errors.push('显卡瞬时尖峰倍率需在 1.0 到 3.0 倍之间');
    }
    var cpuMaxW = Number(raw.cpuMaxW);
    if (!isNum(cpuMaxW) || cpuMaxW < 15 || cpuMaxW > 400) {
      errors.push('CPU 满载功耗需在 15 到 400 W 之间');
    }
    var other12VW = Number(raw.other12VW);
    if (!isNum(other12VW) || other12VW < 10 || other12VW > 200) {
      errors.push('其余 +12V 负载需在 10 到 200 W 之间');
    }
    var otherMinorW = Number(raw.otherMinorW);
    if (!isNum(otherMinorW) || otherMinorW < 5 || otherMinorW > 150) {
      errors.push('+3.3V/+5V 辅路负载需在 5 到 150 W 之间');
    }
    var targetLoadPct = Number(raw.targetLoadPct);
    if (!isNum(targetLoadPct) || targetLoadPct < 50 || targetLoadPct > 95) {
      errors.push('持续负载率目标上限需在 50% 到 95% 之间');
    }

    if (errors.length > 0) {
      return { ok: false, errors: errors };
    }
    return {
      ok: true,
      errors: [],
      input: {
        psuRatedW: psuRatedW,
        rail12VAmps: rail12VAmps,
        minorRailW: minorRailW,
        psuExcursionMult: psuExcursionMult,
        effPct: effPct,
        gpuTdpW: gpuTdpW,
        gpuSpikeMult: gpuSpikeMult,
        cpuMaxW: cpuMaxW,
        other12VW: other12VW,
        otherMinorW: otherMinorW,
        targetLoadPct: targetLoadPct
      }
    };
  }

  function evaluatePsu(inp, overrides) {
    var psuRatedW = (overrides && overrides.psuRatedW != null) ? overrides.psuRatedW : inp.psuRatedW;
    var rail12VAmps = (overrides && overrides.rail12VAmps != null) ? overrides.rail12VAmps : inp.rail12VAmps;
    var psuExcursionMult = (overrides && overrides.psuExcursionMult != null) ? overrides.psuExcursionMult : inp.psuExcursionMult;
    var gpuTdpW = (overrides && overrides.gpuTdpW != null) ? overrides.gpuTdpW : inp.gpuTdpW;

    var rail12VRatedW = 12 * rail12VAmps;
    if (rail12VRatedW > psuRatedW + 1e-6) {
      return {
        infeasible: true,
        psuRatedW: psuRatedW,
        rail12VAmps: rail12VAmps,
        rail12VRatedW: rail12VRatedW,
        reason: '贴纸 +12V 功率（' + rail12VRatedW.toFixed(0) + ' W）大于电源标称总瓦数（' + psuRatedW.toFixed(0) + ' W），铭牌参数自相矛盾。'
      };
    }

    var rail12VSharePct = (rail12VRatedW / psuRatedW) * 100;
    var shortChangeW = psuRatedW - rail12VRatedW;

    var cont12VW = gpuTdpW + inp.cpuMaxW + inp.other12VW;
    var totalContW = cont12VW + inp.otherMinorW;
    var gpuPeakW = gpuTdpW * inp.gpuSpikeMult;
    var peak12VW = gpuPeakW + inp.cpuMaxW + inp.other12VW;
    var capPeak12VW = rail12VRatedW * psuExcursionMult;

    var load12VPct = (cont12VW / rail12VRatedW) * 100;
    var loadTotalPct = (totalContW / psuRatedW) * 100;
    var loadMinorPct = (inp.otherMinorW / inp.minorRailW) * 100;
    var peak12VPct = (peak12VW / capPeak12VW) * 100;

    var wallInputW = totalContW / (inp.effPct / 100);
    var psuHeatW = wallInputW - totalContW;

    // Required minimum +12V power & Amps to satisfy both targetLoadPct and peak excursion
    var req12WByCont = cont12VW / (inp.targetLoadPct / 100);
    var req12WByPeak = peak12VW / psuExcursionMult;
    var req12VW = Math.max(req12WByCont, req12WByPeak);
    var req12VAmps = Math.ceil(req12VW / 12);
    var reqTotalW = Math.max(Math.ceil(totalContW / (inp.targetLoadPct / 100)), req12VAmps * 12);
    var bottleneck = req12WByPeak > req12WByCont ? '瞬时尖峰' : '持续满载';

    // Max safe GPU continuous TDP under current PSU
    var maxGpuByCont = rail12VRatedW * (inp.targetLoadPct / 100) - inp.cpuMaxW - inp.other12VW;
    var maxGpuByPeak = (capPeak12VW - inp.cpuMaxW - inp.other12VW) / inp.gpuSpikeMult;
    var maxGpuSafeW = Math.min(maxGpuByCont, maxGpuByPeak);

    // Overall status
    var status;
    var tone;
    var verdictTitle;
    if (load12VPct > 100 + 1e-6 || loadTotalPct > 100 + 1e-6 || loadMinorPct > 100 + 1e-6) {
      status = 'cont_overload';
      tone = 'danger';
      verdictTitle = '持续满载已超电源额定：存在直接保护断电风险';
    } else if (peak12VPct > 100 + 1e-6) {
      status = 'peak_trip';
      tone = 'danger';
      verdictTitle = '瞬时尖峰越线（' + peak12VW.toFixed(0) + ' W > ' + capPeak12VW.toFixed(0) + ' W）：游戏切换易黑屏重启';
    } else if (load12VPct > inp.targetLoadPct + 1e-6 || loadTotalPct > inp.targetLoadPct + 1e-6) {
      status = 'tight';
      tone = 'warn';
      verdictTitle = '勉强扛住但余量偏紧：+12V 持续已达 ' + load12VPct.toFixed(1) + '%（超 ' + inp.targetLoadPct + '% 目标线）';
    } else {
      status = 'safe';
      tone = 'safe';
      verdictTitle = '持续与瞬时均在安全区：+12V 持续 ' + load12VPct.toFixed(1) + '%，尖峰 ' + peak12VPct.toFixed(1) + '%';
    }

    return {
      infeasible: false,
      psuRatedW: psuRatedW,
      rail12VAmps: rail12VAmps,
      rail12VRatedW: rail12VRatedW,
      rail12VSharePct: rail12VSharePct,
      shortChangeW: shortChangeW,
      cont12VW: cont12VW,
      totalContW: totalContW,
      gpuPeakW: gpuPeakW,
      peak12VW: peak12VW,
      capPeak12VW: capPeak12VW,
      load12VPct: load12VPct,
      loadTotalPct: loadTotalPct,
      loadMinorPct: loadMinorPct,
      peak12VPct: peak12VPct,
      wallInputW: wallInputW,
      psuHeatW: psuHeatW,
      req12VW: req12VW,
      req12VAmps: req12VAmps,
      reqTotalW: reqTotalW,
      bottleneck: bottleneck,
      maxGpuSafeW: maxGpuSafeW,
      status: status,
      tone: tone,
      verdictTitle: verdictTitle
    };
  }

  function buildSuggestions(inp, cur) {
    var list = [];
    if (cur.infeasible) {
      var fixedRated = Math.min(2000, Math.ceil((12 * inp.rail12VAmps) / 50) * 50);
      list.push({
        id: 'fix_rated_w',
        title: '将电源标称总瓦数修正为 ' + fixedRated + ' W（覆盖 +12V 额定）',
        summary: '+12V 单独额定功率已达 ' + cur.rail12VRatedW.toFixed(0) + ' W，标称总瓦数不能低于此值。',
        patch: { psuRatedW: fixedRated }
      });
      return list;
    }

    // 1. Upgrade PSU +12V & rated W to meet both continuous target and peak
    if (cur.status !== 'safe') {
      var targetA = Math.min(170, Math.max(inp.rail12VAmps, cur.req12VAmps));
      var targetRated = Math.min(2000, Math.max(inp.psuRatedW, Math.ceil(cur.reqTotalW / 50) * 50));
      if (targetA > inp.rail12VAmps || targetRated > inp.psuRatedW) {
        var afterUp = evaluatePsu(inp, { psuRatedW: targetRated, rail12VAmps: targetA });
        if (!afterUp.infeasible) {
          list.push({
            id: 'upgrade_psu_rail',
            title: '换用足额 +12V 电源（' + targetRated + ' W / +12V ' + targetA + ' A = ' + (targetA * 12) + ' W）',
            summary: '升级后 +12V 持续负载率降至 ' + afterUp.load12VPct.toFixed(1) + '%、瞬时尖峰占上限 ' + afterUp.peak12VPct.toFixed(1) + '%，双双回到绿区。',
            patch: { psuRatedW: targetRated, rail12VAmps: targetA }
          });
        }
      }
    }

    // 2. Switch to ATX 3.0/3.1 excursion spec (2.0x) if peak is tripping or tight
    if (cur.status === 'peak_trip' && inp.psuExcursionMult < 2.0) {
      var afterAtx3 = evaluatePsu(inp, { psuExcursionMult: 2.0 });
      if (!afterAtx3.infeasible && afterAtx3.peak12VPct <= 100) {
        list.push({
          id: 'adopt_atx3_excursion',
          title: '换用 ATX 3.0/3.1 规范电源（瞬时承压提至 2.0×）',
          summary: '同等 +12V 额定下，ATX 3.0 的 2.0× 瞬时余量可把尖峰上限拉到 ' + afterAtx3.capPeak12VW.toFixed(0) + ' W（瞬时负载率降至 ' + afterAtx3.peak12VPct.toFixed(1) + '%）。',
          patch: { psuExcursionMult: 2.0 }
        });
      }
    }

    // 3. Cap GPU Power Limit if user wants to keep current PSU
    if (cur.status !== 'safe' && inp.gpuTdpW > 0 && cur.maxGpuSafeW >= 30 && cur.maxGpuSafeW < inp.gpuTdpW - 1) {
      var capW = Math.floor(cur.maxGpuSafeW);
      var afterCap = evaluatePsu(inp, { gpuTdpW: capW });
      if (!afterCap.infeasible && afterCap.status === 'safe') {
        list.push({
          id: 'cap_gpu_power_limit',
          title: '暂不换电源：把显卡功耗墙压至 ' + capW + ' W（降 ' + Math.round((1 - capW / inp.gpuTdpW) * 100) + '%）',
          summary: '保持现有 ' + inp.psuRatedW + ' W（+12V ' + inp.rail12VAmps + ' A）电源不变，将显卡持续功耗压到 ' + capW + ' W 后，持续 ' + afterCap.load12VPct.toFixed(1) + '%、尖峰 ' + afterCap.peak12VPct.toFixed(1) + '% 均达标。',
          patch: { gpuTdpW: capW }
        });
      }
    }

    return list;
  }

  function analyze(rawInput) {
    var val = validateInput(rawInput);
    if (!val.ok) {
      return { ok: false, errors: val.errors };
    }
    var inp = val.input;
    var cur = evaluatePsu(inp);

    // Standard PSU wattage tiers (assuming genuine full +12V rails, ~99% of rated)
    var tiers = [
      { ratedW: 550, amps: 45, label: '550 W（足额 45A）' },
      { ratedW: 650, amps: 54, label: '650 W（足额 54A）' },
      { ratedW: 750, amps: 62, label: '750 W（足额 62A）' },
      { ratedW: 850, amps: 70, label: '850 W（足额 70A）' },
      { ratedW: 1000, amps: 83, label: '1000 W（足额 83A）' }
    ];
    var tierTable = tiers.map(function (t) {
      var r = evaluatePsu(inp, { psuRatedW: t.ratedW, rail12VAmps: t.amps });
      return {
        ratedW: t.ratedW,
        amps: t.amps,
        railW: t.amps * 12,
        label: t.label,
        load12VPct: r.load12VPct,
        peak12VPct: r.peak12VPct,
        status: r.status,
        tone: r.tone
      };
    });

    var suggestions = buildSuggestions(inp, cur);

    return {
      ok: true,
      input: inp,
      current: cur,
      tierTable: tierTable,
      suggestions: suggestions
    };
  }

  return {
    DEFAULT_INPUT: DEFAULT_INPUT,
    PRESETS: PRESETS,
    cloneInput: cloneInput,
    validateInput: validateInput,
    evaluatePsu: evaluatePsu,
    analyze: analyze
  };
}));
