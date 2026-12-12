(function () {
  'use strict';

  var Core = window.AppCore;
  var STORAGE_KEY = 'psu_12v_v1_state';

  var state = Core.cloneInput(Core.DEFAULT_INPUT);
  var lastUndoSnapshot = null;
  var lastUndoLabel = '';
  var lastResult = null;

  var els = {
    presetBar: document.getElementById('presetBar'),
    errorBanner: document.getElementById('errorBanner'),
    errorList: document.getElementById('errorList'),
    npModel: document.getElementById('npModel'),
    npVerdict: document.getElementById('npVerdict'),
    np12vRated: document.getElementById('np12vRated'),
    npMinorRated: document.getElementById('npMinorRated'),
    npTotalRated: document.getElementById('npTotalRated'),
    np12vCont: document.getElementById('np12vCont'),
    npMinorCont: document.getElementById('npMinorCont'),
    npTotalCont: document.getElementById('npTotalCont'),
    np12vPct: document.getElementById('np12vPct'),
    npMinorPct: document.getElementById('npMinorPct'),
    npTotalPct: document.getElementById('npTotalPct'),
    np12vPeak: document.getElementById('np12vPeak'),
    npShortChange: document.getElementById('npShortChange'),
    gContVal: document.getElementById('gContVal'),
    gContFill: document.getElementById('gContFill'),
    gContMark: document.getElementById('gContMark'),
    gContLeft: document.getElementById('gContLeft'),
    gContRight: document.getElementById('gContRight'),
    gPeakVal: document.getElementById('gPeakVal'),
    gPeakFill: document.getElementById('gPeakFill'),
    gPeakLeft: document.getElementById('gPeakLeft'),
    gPeakRight: document.getElementById('gPeakRight'),
    wkReq: document.getElementById('wkReq'),
    wkReqSub: document.getElementById('wkReqSub'),
    wkMaxGpu: document.getElementById('wkMaxGpu'),
    wkMaxGpuSub: document.getElementById('wkMaxGpuSub'),
    wkWall: document.getElementById('wkWall'),
    wkWallSub: document.getElementById('wkWallSub'),
    wkHeat: document.getElementById('wkHeat'),
    wkHeatSub: document.getElementById('wkHeatSub'),
    inpRated: document.getElementById('inpRated'),
    inpAmps: document.getElementById('inpAmps'),
    inpMinor: document.getElementById('inpMinor'),
    inpExc: document.getElementById('inpExc'),
    inpEff: document.getElementById('inpEff'),
    inpTarget: document.getElementById('inpTarget'),
    inpGpu: document.getElementById('inpGpu'),
    inpSpike: document.getElementById('inpSpike'),
    inpCpu: document.getElementById('inpCpu'),
    inpOther12: document.getElementById('inpOther12'),
    inpOtherMin: document.getElementById('inpOtherMin'),
    undoBar: document.getElementById('undoBar'),
    undoText: document.getElementById('undoText'),
    btnUndo: document.getElementById('btnUndo'),
    sugList: document.getElementById('sugList'),
    tierBody: document.getElementById('tierBody'),
    btnReset: document.getElementById('btnReset'),
    btnImportJson: document.getElementById('btnImportJson'),
    fileImport: document.getElementById('fileImport'),
    btnCsv: document.getElementById('btnCsv'),
    btnMd: document.getElementById('btnMd'),
    btnJson: document.getElementById('btnJson'),
    btnPng: document.getElementById('btnPng'),
    statusMsg: document.getElementById('statusMsg')
  };

  function setStatus(m) { els.statusMsg.textContent = m; }
  function fmt(n, d) { return (typeof n === 'number' && Number.isFinite(n)) ? n.toFixed(d) : '—'; }
  function escHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function saveLocal() {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
  }

  function loadLocal() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      var parsed = JSON.parse(raw);
      var chk = Core.validateInput(parsed);
      if (chk.ok) { state = Core.cloneInput(chk.input); return true; }
    } catch (e) {}
    return false;
  }

  function syncInputs() {
    els.inpRated.value = String(state.psuRatedW);
    els.inpAmps.value = String(state.rail12VAmps);
    els.inpMinor.value = String(state.minorRailW);
    els.inpExc.value = String(state.psuExcursionMult);
    els.inpEff.value = String(state.effPct);
    els.inpTarget.value = String(state.targetLoadPct);
    els.inpGpu.value = String(state.gpuTdpW);
    els.inpSpike.value = String(state.gpuSpikeMult);
    els.inpCpu.value = String(state.cpuMaxW);
    els.inpOther12.value = String(state.other12VW);
    els.inpOtherMin.value = String(state.otherMinorW);
  }

  function readRawInputs() {
    function p(el) { var s = String(el.value).trim(); return s === '' ? NaN : Number(s); }
    return {
      psuRatedW: p(els.inpRated),
      rail12VAmps: p(els.inpAmps),
      minorRailW: p(els.inpMinor),
      psuExcursionMult: p(els.inpExc),
      effPct: p(els.inpEff),
      targetLoadPct: p(els.inpTarget),
      gpuTdpW: p(els.inpGpu),
      gpuSpikeMult: p(els.inpSpike),
      cpuMaxW: p(els.inpCpu),
      other12VW: p(els.inpOther12),
      otherMinorW: p(els.inpOtherMin)
    };
  }

  function setExportsEnabled(on) {
    els.btnCsv.disabled = !on;
    els.btnMd.disabled = !on;
    els.btnJson.disabled = !on;
    els.btnPng.disabled = !on;
  }

  function clearNameplate(msg) {
    els.npVerdict.className = 'np-verdict danger';
    els.npVerdict.textContent = msg;
    els.np12vRated.textContent = '—'; els.npMinorRated.textContent = '—'; els.npTotalRated.textContent = '—';
    els.np12vCont.textContent = '—'; els.npMinorCont.textContent = '—'; els.npTotalCont.textContent = '—';
    els.np12vPct.textContent = '—'; els.npMinorPct.textContent = '—'; els.npTotalPct.textContent = '—';
    els.np12vPeak.textContent = '—'; els.npShortChange.textContent = '—';
    els.gContVal.textContent = '—'; els.gContFill.style.width = '0%'; els.gContLeft.textContent = '—'; els.gContRight.textContent = '';
    els.gPeakVal.textContent = '—'; els.gPeakFill.style.width = '0%'; els.gPeakLeft.textContent = '—'; els.gPeakRight.textContent = '';
    els.wkReq.textContent = '—'; els.wkReqSub.textContent = '';
    els.wkMaxGpu.textContent = '—'; els.wkMaxGpuSub.textContent = '';
    els.wkWall.textContent = '—'; els.wkWallSub.textContent = '';
    els.wkHeat.textContent = '—'; els.wkHeatSub.textContent = '';
  }

  function renderError(errors) {
    lastResult = null;
    els.errorBanner.classList.add('show');
    els.errorList.innerHTML = errors.map(function (e) { return '<li>' + escHtml(e) + '</li>'; }).join('');
    clearNameplate('参数无效，已暂停校核');
    els.sugList.innerHTML = '<div class="sug-item"><p>请修正输入参数后查看改法。</p></div>';
    els.tierBody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--muted);">参数无效，对照表已清空</td></tr>';
    setExportsEnabled(false);
  }

  function renderSuggestions(sugs, cur) {
    if (!sugs || sugs.length === 0) {
      if (cur && cur.status !== 'safe') {
        els.sugList.innerHTML = '<div class="sug-item"><h4>当前负载超出常见单电源规格</h4><p>硬件持续或瞬时功耗极高，常规微调无法压回上限，请降低整机功耗或检查电源额定。</p></div>';
      } else {
        els.sugList.innerHTML = '<div class="sug-item"><h4>当前电源 +12V 持续与瞬时余量充足</h4><p>持续负载未超目标上限且显卡尖峰未越界；可点击下方不同标称档位或调高显卡功耗测试极限。</p></div>';
      }
      return;
    }
    els.sugList.innerHTML = sugs.map(function (s, idx) {
      return '<div class="sug-item"><h4>' + escHtml(s.title) + '</h4><p>' + escHtml(s.summary) + '</p>' +
        '<button type="button" class="btn primary" data-sug-idx="' + idx + '">采用此改法</button></div>';
    }).join('');
  }

  function renderTierTable(res) {
    var inp = res.input;
    els.tierBody.innerHTML = res.tierTable.map(function (t) {
      var isCur = Math.abs(t.ratedW - inp.psuRatedW) < 1 && Math.abs(t.amps - inp.rail12VAmps) < 1;
      var stText = t.status === 'safe' ? '安全达标'
        : (t.status === 'tight' ? '余量偏紧'
        : (t.status === 'peak_trip' ? '尖峰越线' : '持续过载'));
      return '<tr class="click-row' + (isCur ? ' cur-row' : '') + '" data-rated="' + t.ratedW + '" data-amps="' + t.amps + '">' +
        '<td>' + escHtml(t.label) + '</td>' +
        '<td>' + fmt(t.load12VPct, 1) + '%</td>' +
        '<td>' + fmt(t.peak12VPct, 1) + '%</td>' +
        '<td><span class="b-pill ' + t.tone + '">' + stText + '</span></td>' +
        '</tr>';
    }).join('');
  }

  function renderResult(res) {
    lastResult = res;
    var inp = res.input;
    var c = res.current;

    els.npModel.textContent = 'PSU ' + inp.psuRatedW + 'W  |  +12V ' + inp.rail12VAmps + 'A  |  EXCURSION ' + inp.psuExcursionMult.toFixed(1) + '×';

    if (c.infeasible) {
      els.errorBanner.classList.add('show');
      els.errorList.innerHTML = '<li>' + escHtml(c.reason) + '</li>';
      clearNameplate('铭牌参数自相矛盾（+12V 大于标称总瓦数）');
      els.np12vRated.textContent = c.rail12VAmps + 'A / ' + fmt(c.rail12VRatedW, 0) + 'W';
      els.npTotalRated.textContent = fmt(c.psuRatedW, 0) + 'W';
      renderSuggestions(res.suggestions, c);
      renderTierTable(res);
      setExportsEnabled(false);
      return;
    }

    els.errorBanner.classList.remove('show');
    els.errorList.innerHTML = '';
    setExportsEnabled(true);

    els.npVerdict.className = 'np-verdict ' + c.tone;
    els.npVerdict.textContent = c.verdictTitle;

    els.np12vRated.textContent = c.rail12VAmps + 'A / ' + fmt(c.rail12VRatedW, 0) + 'W';
    els.npMinorRated.textContent = fmt(inp.minorRailW, 0) + 'W';
    els.npTotalRated.textContent = fmt(c.psuRatedW, 0) + 'W';

    els.np12vCont.textContent = fmt(c.cont12VW, 0) + 'W';
    els.npMinorCont.textContent = fmt(inp.otherMinorW, 0) + 'W';
    els.npTotalCont.textContent = fmt(c.totalContW, 0) + 'W';

    els.np12vPct.textContent = fmt(c.load12VPct, 1) + '%';
    els.npMinorPct.textContent = fmt(c.loadMinorPct, 1) + '%';
    els.npTotalPct.textContent = fmt(c.loadTotalPct, 1) + '%';

    els.np12vPeak.textContent = fmt(c.peak12VW, 0) + 'W / ' + fmt(c.capPeak12VW, 0) + 'W';
    els.npShortChange.textContent = '+12V占比 ' + fmt(c.rail12VSharePct, 1) + '% (差 ' + fmt(c.shortChangeW, 0) + 'W)';

    // Gauge 1: continuous +12V
    var contTone = c.load12VPct > 100 ? 'danger' : (c.load12VPct > inp.targetLoadPct ? 'warn' : 'safe');
    els.gContVal.textContent = fmt(c.cont12VW, 0) + ' W / ' + fmt(c.rail12VRatedW, 0) + ' W (' + fmt(c.load12VPct, 1) + '%)';
    els.gContFill.className = 'g-fill ' + contTone;
    els.gContFill.style.width = Math.min(100, c.load12VPct).toFixed(1) + '%';
    els.gContMark.style.left = inp.targetLoadPct + '%';
    els.gContLeft.textContent = 'GPU ' + inp.gpuTdpW + 'W + CPU ' + inp.cpuMaxW + 'W + 其余 ' + inp.other12VW + 'W';
    els.gContRight.textContent = '目标上限线 ' + inp.targetLoadPct + '%';

    // Gauge 2: peak excursion +12V
    var peakTone = c.peak12VPct > 100 ? 'danger' : (c.peak12VPct > 90 ? 'warn' : 'safe');
    els.gPeakVal.textContent = fmt(c.peak12VW, 0) + ' W / ' + fmt(c.capPeak12VW, 0) + ' W (' + fmt(c.peak12VPct, 1) + '%)';
    els.gPeakFill.className = 'g-fill ' + peakTone;
    els.gPeakFill.style.width = Math.min(100, c.peak12VPct).toFixed(1) + '%';
    els.gPeakLeft.textContent = '显卡尖峰 ' + fmt(c.gpuPeakW, 0) + 'W（' + inp.gpuSpikeMult.toFixed(1) + '×）';
    els.gPeakRight.textContent = '电源瞬时上限 ' + inp.psuExcursionMult.toFixed(1) + '×';

    // Wall strip KPIs
    els.wkReq.textContent = c.req12VAmps + ' A (' + (c.req12VAmps * 12) + ' W)';
    els.wkReqSub.textContent = '瓶颈：' + c.bottleneck + ' · 建议总瓦 ≥ ' + c.reqTotalW + 'W';

    els.wkMaxGpu.textContent = c.maxGpuSafeW >= 0 ? (Math.floor(c.maxGpuSafeW) + ' W') : '已无空间';
    els.wkMaxGpuSub.textContent = c.maxGpuSafeW >= 0 ? '现有电源不越线最大显卡持续TDP' : 'CPU与主板已占满该电源+12V';

    els.wkWall.textContent = fmt(c.wallInputW, 1) + ' W';
    els.wkWallSub.textContent = '按 ' + inp.effPct + '% 效率从墙插拉取';

    els.wkHeat.textContent = fmt(c.psuHeatW, 1) + ' W';
    els.wkHeatSub.textContent = '由电源风扇排出的转换废热';

    renderSuggestions(res.suggestions, c);
    renderTierTable(res);
  }

  function recompute(persist) {
    var raw = readRawInputs();
    var res = Core.analyze(raw);
    if (!res.ok) { renderError(res.errors); return; }
    state = Core.cloneInput(res.input);
    if (persist !== false) saveLocal();
    renderResult(res);
  }

  // Exports
  function triggerDownload(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }
  function csvSafe(v) {
    var s = String(v == null ? '' : v);
    if (/^[=+@\t\r]/.test(s)) s = "'" + s;
    if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function exportCsv() {
    if (!lastResult || !lastResult.ok || lastResult.current.infeasible) return;
    var lines = [['电源档位', '标称总瓦(W)', '+12V电流(A)', '+12V功率(W)', '持续负载率(%)', '瞬时尖峰率(%)', '状态'].map(csvSafe).join(',')];
    lastResult.tierTable.forEach(function (t) {
      lines.push([t.label, t.ratedW, t.amps, t.railW, t.load12VPct.toFixed(2), t.peak12VPct.toFixed(2), t.status].map(csvSafe).join(','));
    });
    triggerDownload(new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' }), 'psu-12v-tiers.csv');
    setStatus('已导出 CSV（常见足额电源档位对照表）。');
  }

  function exportMd() {
    if (!lastResult || !lastResult.ok || lastResult.current.infeasible) return;
    var inp = lastResult.input;
    var c = lastResult.current;
    var md = [
      '# 电源贴纸那行12V — 装机电源 +12V 与尖峰体检单',
      '',
      '> 提示：默认参数为虚构工程示例，不代表特定电源或显卡品牌实测；不含多路 OCP 分路或线材端子温升校核。',
      '',
      '## 当前铭牌与整机校核',
      '- 电源铭牌：标称 ' + inp.psuRatedW + ' W · +12V ' + inp.rail12VAmps + ' A（' + fmt(c.rail12VRatedW, 0) + ' W，占 ' + fmt(c.rail12VSharePct, 1) + '%）· 瞬时 ' + inp.psuExcursionMult + '× · 效率 ' + inp.effPct + '%',
      '- 硬件负载：GPU ' + inp.gpuTdpW + ' W（尖峰 ' + inp.gpuSpikeMult + '× = ' + fmt(c.gpuPeakW, 0) + ' W）+ CPU ' + inp.cpuMaxW + ' W + 其余12V ' + inp.other12VW + ' W + 辅路 ' + inp.otherMinorW + ' W',
      '- **结论**：' + c.verdictTitle,
      '- **+12V 持续负载**：' + fmt(c.cont12VW, 0) + ' W / ' + fmt(c.rail12VRatedW, 0) + ' W（' + fmt(c.load12VPct, 1) + '%）· 总瓦数负载 ' + fmt(c.loadTotalPct, 1) + '%',
      '- **+12V 瞬时尖峰**：' + fmt(c.peak12VW, 0) + ' W / ' + fmt(c.capPeak12VW, 0) + ' W（' + fmt(c.peak12VPct, 1) + '%）',
      '- **墙壁实耗与发热**：墙壁输入 ' + fmt(c.wallInputW, 1) + ' W，电源自身废热 ' + fmt(c.psuHeatW, 1) + ' W',
      '- **反推规格**：最小达标 +12V ' + c.req12VAmps + ' A（' + (c.req12VAmps * 12) + ' W，瓶颈：' + c.bottleneck + '）；现有电源安全显卡上限 ' + (c.maxGpuSafeW >= 0 ? Math.floor(c.maxGpuSafeW) + ' W' : '无空间'),
      '',
      '## 常见足额电源档位对照',
      '| 档位 | +12V 持续 | 瞬时尖峰 | 状态 |',
      '|---|---|---|---|'
    ];
    lastResult.tierTable.forEach(function (t) {
      md.push('| ' + t.label + ' | ' + fmt(t.load12VPct, 1) + '% | ' + fmt(t.peak12VPct, 1) + '% | ' + t.status + ' |');
    });
    triggerDownload(new Blob([md.join('\n')], { type: 'text/markdown;charset=utf-8' }), 'psu-12v-report.md');
    setStatus('已导出 Markdown 体检单。');
  }

  function exportJson() {
    if (!lastResult || !lastResult.ok || lastResult.current.infeasible) return;
    var c = lastResult.current;
    var payload = {
      app: 'psu-12v',
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      input: lastResult.input,
      summary: {
        rail12VRatedW: c.rail12VRatedW,
        cont12VW: c.cont12VW,
        load12VPct: Number(c.load12VPct.toFixed(2)),
        peak12VW: Number(c.peak12VW.toFixed(2)),
        peak12VPct: Number(c.peak12VPct.toFixed(2)),
        wallInputW: Number(c.wallInputW.toFixed(2)),
        req12VAmps: c.req12VAmps,
        status: c.status
      }
    };
    triggerDownload(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }), 'psu-12v-backup.json');
    setStatus('已导出 JSON 备份。');
  }

  function wrapText(ctx, text, maxW) {
    var lines = [], cur = '';
    for (var i = 0; i < text.length; i++) {
      var t = cur + text[i];
      if (ctx.measureText(t).width > maxW && cur.length > 0) { lines.push(cur); cur = text[i]; } else { cur = t; }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function exportPng() {
    if (!lastResult || !lastResult.ok || lastResult.current.infeasible) return;
    var inp = lastResult.input;
    var c = lastResult.current;
    var W = 1080, H = 1350;
    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = '#eceef1';
    ctx.fillRect(0, 0, W, H);

    // Header
    ctx.fillStyle = '#1f2429';
    ctx.fillRect(0, 0, W, 224);
    ctx.fillStyle = '#fcd34d';
    ctx.font = 'bold 24px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('装机电源 +12V 直流轨与瞬时尖峰体检卡', 64, 72);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('电源贴纸那行12V', 64, 144);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '23px monospace';
    ctx.fillText('标称 ' + inp.psuRatedW + 'W  |  +12V ' + inp.rail12VAmps + 'A (' + c.rail12VRatedW + 'W)  |  GPU ' + inp.gpuTdpW + 'W (' + inp.gpuSpikeMult + '×) + CPU ' + inp.cpuMaxW + 'W', 64, 192);

    // Verdict strip
    var vBg = c.tone === 'danger' ? '#fee2e2' : (c.tone === 'warn' ? '#fef3c7' : '#dcfce7');
    var vInk = c.tone === 'danger' ? '#b91c1c' : (c.tone === 'warn' ? '#b45309' : '#15803d');
    ctx.fillStyle = vBg;
    ctx.fillRect(64, 254, W - 128, 94);
    ctx.fillStyle = vInk;
    ctx.font = 'bold 27px -apple-system, "PingFang SC", sans-serif';
    wrapText(ctx, c.verdictTitle, W - 176).slice(0, 2).forEach(function (ln, idx) {
      ctx.fillText(ln, 88, 294 + idx * 34);
    });

    // Dual gauge bars in dark chassis card
    ctx.fillStyle = '#14181c';
    ctx.fillRect(64, 374, W - 128, 226);
    var gauges = [
      { t: '① +12V 持续负载：' + fmt(c.cont12VW, 0) + 'W / ' + fmt(c.rail12VRatedW, 0) + 'W (' + fmt(c.load12VPct, 1) + '%)', pct: c.load12VPct, col: c.load12VPct > 100 ? '#ef4444' : (c.load12VPct > inp.targetLoadPct ? '#f59e0b' : '#22c55e') },
      { t: '② +12V 瞬时尖峰：' + fmt(c.peak12VW, 0) + 'W / ' + fmt(c.capPeak12VW, 0) + 'W (' + fmt(c.peak12VPct, 1) + '%)', pct: c.peak12VPct, col: c.peak12VPct > 100 ? '#ef4444' : (c.peak12VPct > 90 ? '#f59e0b' : '#22c55e') }
    ];
    gauges.forEach(function (g, i) {
      var gy = 418 + i * 96;
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 22px monospace';
      ctx.fillText(g.t, 96, gy);
      ctx.fillStyle = '#27303a';
      ctx.fillRect(96, gy + 16, W - 192, 26);
      ctx.fillStyle = g.col;
      ctx.fillRect(96, gy + 16, (W - 192) * Math.min(1, g.pct / 100), 26);
    });

    // 4 KPI boxes
    var kpis = [
      { l: '最小达标 +12V 规格', v: c.req12VAmps + ' A (' + (c.req12VAmps * 12) + 'W)', s: '瓶颈：' + c.bottleneck + ' · 建议 ≥ ' + c.reqTotalW + 'W' },
      { l: '现有电源安全显卡上限', v: c.maxGpuSafeW >= 0 ? (Math.floor(c.maxGpuSafeW) + ' W') : '无空间', s: '维持持续与尖峰均不越线' },
      { l: '墙壁交流电实耗', v: fmt(c.wallInputW, 1) + ' W', s: '总直流 ' + fmt(c.totalContW, 0) + 'W ÷ 效率 ' + inp.effPct + '%' },
      { l: '电源自身转换废热', v: fmt(c.psuHeatW, 1) + ' W', s: '+12V 占标称总瓦 ' + fmt(c.rail12VSharePct, 1) + '%' }
    ];
    for (var i = 0; i < 4; i++) {
      var bx = 64 + (i % 2) * 488;
      var by = 626 + Math.floor(i / 2) * 140;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bx, by, 464, 122);
      ctx.strokeStyle = '#cfd5dc';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, 464, 122);
      ctx.fillStyle = '#5a636e';
      ctx.font = '21px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(kpis[i].l, bx + 22, by + 36);
      ctx.fillStyle = '#181c20';
      ctx.font = 'bold 36px monospace';
      ctx.fillText(kpis[i].v, bx + 22, by + 82);
      ctx.fillStyle = '#64748b';
      ctx.font = '18px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(kpis[i].s, bx + 22, by + 110);
    }

    // Tier table summary
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(64, 926, W - 128, 286);
    ctx.strokeStyle = '#cfd5dc';
    ctx.strokeRect(64, 926, W - 128, 286);
    ctx.fillStyle = '#181c20';
    ctx.font = 'bold 24px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('常见足额电源档位带这套配置的表现', 90, 968);

    lastResult.tierTable.forEach(function (t, idx) {
      var ry = 1012 + idx * 40;
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 20px monospace';
      ctx.fillText(t.label, 90, ry);
      ctx.fillStyle = '#181c20';
      ctx.font = '20px monospace';
      ctx.fillText('持续 ' + fmt(t.load12VPct, 1) + '%  |  尖峰 ' + fmt(t.peak12VPct, 1) + '%', 410, ry);
      var col = t.tone === 'safe' ? '#15803d' : (t.tone === 'warn' ? '#b45309' : '#b91c1c');
      var st = t.status === 'safe' ? '安全达标' : (t.status === 'tight' ? '余量偏紧' : (t.status === 'peak_trip' ? '尖峰越线' : '持续过载'));
      ctx.fillStyle = col;
      ctx.textAlign = 'right';
      ctx.fillText(st, W - 90, ry);
      ctx.textAlign = 'left';
    });

    // Footer
    ctx.fillStyle = '#5a636e';
    ctx.font = '19px -apple-system, "PingFang SC", sans-serif';
    var foot = '声明：默认数值为虚构工程示例，不代表特定电源/显卡品牌实测；不含多路 OCP 分路或线材端子温升。';
    wrapText(ctx, foot, W - 128).slice(0, 2).forEach(function (ln, li) {
      ctx.fillText(ln, 64, 1256 + li * 28);
    });

    canvas.toBlob(function (blob) {
      if (!blob) return;
      triggerDownload(blob, 'psu-12v-card.png');
      setStatus('已导出 1080×1350 铭牌体检卡 PNG。');
    }, 'image/png');
  }

  // Presets
  Core.PRESETS.forEach(function (p) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset-btn';
    btn.textContent = p.label;
    btn.title = p.note;
    btn.addEventListener('click', function () {
      lastUndoSnapshot = null;
      els.undoBar.classList.remove('show');
      state = Core.cloneInput(p.input);
      syncInputs();
      recompute(true);
      setStatus('已切换配置：' + p.label);
    });
    els.presetBar.appendChild(btn);
  });

  [els.inpRated, els.inpAmps, els.inpMinor, els.inpExc, els.inpEff, els.inpTarget,
   els.inpGpu, els.inpSpike, els.inpCpu, els.inpOther12, els.inpOtherMin].forEach(function (el) {
    el.addEventListener('input', function () { recompute(true); });
    el.addEventListener('change', function () { recompute(true); });
  });

  els.sugList.addEventListener('click', function (ev) {
    var btn = ev.target.closest('button[data-sug-idx]');
    if (!btn || !lastResult || !lastResult.ok) return;
    var sug = lastResult.suggestions[Number(btn.getAttribute('data-sug-idx'))];
    if (!sug || !sug.patch) return;
    lastUndoSnapshot = Core.cloneInput(state);
    lastUndoLabel = sug.title;
    Object.keys(sug.patch).forEach(function (k) { state[k] = sug.patch[k]; });
    syncInputs();
    recompute(true);
    els.undoText.textContent = '已采用：' + lastUndoLabel;
    els.undoBar.classList.add('show');
    setStatus('已采用改法并重新校核。');
  });

  els.btnUndo.addEventListener('click', function () {
    if (!lastUndoSnapshot) return;
    state = Core.cloneInput(lastUndoSnapshot);
    lastUndoSnapshot = null;
    els.undoBar.classList.remove('show');
    syncInputs();
    recompute(true);
    setStatus('已撤销上次采用，恢复修改前参数。');
  });

  els.tierBody.addEventListener('click', function (ev) {
    var tr = ev.target.closest('tr[data-rated]');
    if (!tr) return;
    els.inpRated.value = tr.getAttribute('data-rated');
    els.inpAmps.value = tr.getAttribute('data-amps');
    recompute(true);
    setStatus('已切换至 ' + tr.getAttribute('data-rated') + 'W / +12V ' + tr.getAttribute('data-amps') + 'A 足额档位。');
  });

  els.btnReset.addEventListener('click', function () {
    lastUndoSnapshot = null;
    els.undoBar.classList.remove('show');
    state = Core.cloneInput(Core.DEFAULT_INPUT);
    syncInputs();
    recompute(true);
    setStatus('已恢复默认虚构工程示例。');
  });

  els.btnImportJson.addEventListener('click', function () {
    els.fileImport.value = '';
    els.fileImport.click();
  });

  els.fileImport.addEventListener('change', function () {
    var f = els.fileImport.files && els.fileImport.files[0];
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result || ''));
        var cand = parsed && parsed.input ? parsed.input : parsed;
        var chk = Core.validateInput(cand);
        if (!chk.ok) {
          setStatus('导入失败：JSON 参数无效（' + chk.errors[0] + '），已保留当前输入。');
          return;
        }
        state = Core.cloneInput(chk.input);
        lastUndoSnapshot = null;
        els.undoBar.classList.remove('show');
        syncInputs();
        recompute(true);
        setStatus('已导入 JSON 备份并重新校核。');
      } catch (e) {
        setStatus('导入失败：文件不是合法的 JSON 格式，已保留当前输入。');
      }
    };
    reader.readAsText(f, 'utf-8');
  });

  els.btnCsv.addEventListener('click', exportCsv);
  els.btnMd.addEventListener('click', exportMd);
  els.btnJson.addEventListener('click', exportJson);
  els.btnPng.addEventListener('click', exportPng);

  var restored = loadLocal();
  syncInputs();
  recompute(false);
  setStatus(restored ? '已从本机浏览器恢复上次保存的电源配置。' : '当前加载默认虚构工程示例（老 650W 电源 +12V 仅 45A 带 290W 显卡）。');
})();
