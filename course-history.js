(function () {
  const history = window.COURSE_HISTORY_DATA;
  const dailyRender = window.renderMain;
  if (!history || typeof dailyRender !== 'function') return;

  const lifecycleHash = ['#lifecycleAnalysis', '#lifecycleCourseVolume'].includes(location.hash) ? location.hash : '';
  let project = lifecycleHash ? 'history' : 'daily';
  let lifecycleMetric = 'high_rate';
  const distColors = ['#168a5b', '#5fba7d', '#d8c85c', '#efb256', '#e78155', '#c94f4f'];
  const distLabels = ['15节及以上', '12-14节', '10-11节', '8-9节', '1-7节', '0节'];

  const pctH = (value, digits = 1) => value == null ? '-' : `${(value * 100).toFixed(digits)}%`;
  const numH = (value, digits = 2) => value == null ? '-' : Number(value).toFixed(digits);
  const ppH = value => `${value >= 0 ? '+' : ''}${(value * 100).toFixed(1)}pp`;
  const monthLabel = value => `${value.slice(0, 2)}.${value.slice(2)}`;

  function projectTabs() {
    return `<div class="course-project-tabs" role="tablist" aria-label="课耗运营子项目">
      <button class="course-project-tab ${project === 'daily' ? 'active' : ''}" data-course-project="daily">每日数据更新</button>
      <button class="course-project-tab ${project === 'history' ? 'active' : ''}" data-course-project="history">历史数据分析</button>
    </div>`;
  }

  function bindProjectTabs() {
    document.querySelectorAll('[data-course-project]').forEach(button => {
      button.onclick = () => {
        project = button.dataset.courseProject;
        renderMain();
      };
    });
  }

  function restoreDailyToolbar() {
    const update = document.querySelector('.tools > span');
    if (update) update.textContent = `更新：${DATA.currentDate}`;
    const filter = document.getElementById('filterBtn');
    const ai = document.getElementById('aiBtn');
    const scope = document.getElementById('scopeBtn');
    const importButton = document.getElementById('importBtn');
    if (filter) filter.onclick = () => document.getElementById('filters')?.scrollIntoView({ behavior: 'smooth' });
    if (ai) ai.onclick = () => document.getElementById('recommendations')?.scrollIntoView({ behavior: 'smooth' });
    if (scope) scope.onclick = () => alert('日常口径：先按课耗考核规则筛选，再保留核心6个SS小组；高课耗按月进度计算。');
    if (importButton) importButton.onclick = () => alert('将每日原始表放入 D:/codex数据/课耗 后运行更新脚本即可。');
  }

  function setHistoryToolbar() {
    const update = document.querySelector('.tools > span');
    if (update) update.textContent = `看板更新：${DATA.currentDate} · 生命周期：2025-01 至 ${lifecycle?.through ?? "2026-08"}`;
    const filter = document.getElementById('filterBtn');
    const ai = document.getElementById('aiBtn');
    const scope = document.getElementById('scopeBtn');
    const importButton = document.getElementById('importBtn');
    if (filter) filter.onclick = () => (document.getElementById('lifecycleCourseVolume') || document.getElementById('lifecycleAnalysis'))?.scrollIntoView({ behavior: 'smooth' });
    if (ai) ai.onclick = () => document.getElementById('historyActions')?.scrollIntoView({ behavior: 'smooth' });
    if (scope) scope.onclick = () => alert('生命周期口径：M1为首单次月，M12+为首单后第13个月起。人均课量按相同上课月份比较，使用总完课量除以学员月数。首单批次热力图按首单月份对比。');
    if (importButton) importButton.onclick = () => alert('数据源：既有付费明细、历史完课汇总、港澳月末结算明细及最新学员快照。');
  }

  function distributionChart() {
    const w = 1080, h = 330, left = 42, right = 14, top = 18, bottom = 42;
    const plotH = h - top - bottom;
    const step = (w - left - right) / history.months.length;
    const barW = Math.max(22, step * .62);
    let bars = '';
    history.months.forEach((month, i) => {
      let cursor = top + plotH;
      [...history.distribution.buckets].map((bucket, b) => ({ bucket, b })).reverse().forEach(({ bucket, b }) => {
        const value = bucket.values[i] || 0;
        const height = value * plotH;
        cursor -= height;
        const x = left + i * step + (step - barW) / 2;
        const textColor = b < 2 ? '#ffffff' : '#172033';
        bars += `<rect x="${x}" y="${cursor}" width="${barW}" height="${Math.max(height, .5)}" fill="${distColors[b]}"><title>${month} ${distLabels[b]}: ${pctH(value)}</title></rect>`;
        if (height >= 11) bars += `<text x="${x + barW / 2}" y="${cursor + height / 2 + 3}" text-anchor="middle" fill="${textColor}" font-size="8" font-weight="700">${(value * 100).toFixed(0)}%</text>`;
      });
      bars += `<text x="${left + i * step + step / 2}" y="${h - 15}" text-anchor="middle" fill="#667085" font-size="10">${monthLabel(month)}</text>`;
    });
    const grid = [0, .25, .5, .75, 1].map(v => {
      const y = top + plotH * (1 - v);
      return `<line x1="${left}" y1="${y}" x2="${w-right}" y2="${y}" stroke="#e4e8ee"/><text x="4" y="${y+4}" fill="#667085" font-size="10">${pctH(v,0)}</text>`;
    }).join('');
    return `<div class="history-chart-scroll"><svg class="history-chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-label="不同课耗区间占比">${grid}${bars}</svg></div>
      <div class="history-legend">${history.distribution.buckets.map((bucket, i) => `<span><i style="background:${distColors[i]}"></i>${distLabels[i]}</span>`).join('')}</div>`;
  }

  function completionChart() {
    const rows25 = history.monthly_summary.filter(row => row.month >= '2501' && row.month <= '2508');
    const rows26 = history.monthly_summary.filter(row => row.month >= '2601' && row.month <= '2608');
    const w = 920, h = 330, left = 44, right = 14, top = 30, bottom = 44;
    const max = 14, plotH = h - top - bottom, step = (w - left - right) / 8, barW = 34, gap = 5;
    const y = value => top + (max - value) * plotH / max;
    const grid = [0, 4, 8, 12, 14].map(v => `<line x1="${left}" y1="${y(v)}" x2="${w-right}" y2="${y(v)}" stroke="#e4e8ee"/><text x="8" y="${y(v)+4}" fill="#667085" font-size="10">${v}</text>`).join('');
    const bars = rows25.map((row25, i) => {
      const row26 = rows26[i];
      const center = left + i * step + step / 2;
      const x25 = center - barW - gap / 2;
      const x26 = center + gap / 2;
      const bar = (row, x, fill) => `<rect x="${x}" y="${y(row.avg_completion)}" width="${barW}" height="${h-bottom-y(row.avg_completion)}" rx="2" fill="${fill}"><title>${row.month}: ${numH(row.avg_completion)}节</title></rect><text x="${x + barW / 2}" y="${y(row.avg_completion) - 6}" text-anchor="middle" fill="#172033" font-size="10" font-weight="700">${numH(row.avg_completion)}</text>`;
      return `${bar(row25, x25, '#4169a1')}${bar(row26, x26, '#2f7f75')}<text x="${center}" y="${h-15}" text-anchor="middle" fill="#667085" font-size="10">${i + 1}月</text>`;
    }).join('');
    return `<div class="history-chart-scroll"><svg class="history-chart history-chart-compact" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-label="1-8月同期人均完课量">${grid}${bars}</svg></div><div class="history-legend"><span><i style="background:#4169a1"></i>2025同期</span><span><i style="background:#2f7f75"></i>2026同期</span></div>`;
  }

  function completionPeriodComparison() {
    const c = history.comparisons;
    const rows25 = history.monthly_summary.filter(row => row.month >= '2501' && row.month <= '2508');
    const rows26 = history.monthly_summary.filter(row => row.month >= '2601' && row.month <= '2608');
    const lift = c.avg_completion_2026_same_period - c.avg_completion_2025_jan_aug;
    const relativeLift = lift / c.avg_completion_2025_jan_aug;
    const betterMonths = rows26.map((row, i) => row.avg_completion > rows25[i].avg_completion ? `${i + 1}月` : null).filter(Boolean);
    const highLift = c.high_rate_2026_same_period - c.high_rate_2025_jan_aug;
    return `<div class="period-compare-grid"><article><span>2025年1-8月均值</span><b>${numH(c.avg_completion_2025_jan_aug)}节</b><p>同期高课耗达成率${pctH(c.high_rate_2025_jan_aug)}</p></article><article><span>2026年1-8月均值</span><b>${numH(c.avg_completion_2026_same_period)}节</b><p>同期高课耗达成率${pctH(c.high_rate_2026_same_period)}</p></article><article class="period-compare-result"><span>同期变化</span><b>+${numH(lift)}节 / +${(relativeLift * 100).toFixed(1)}%</b><p>${betterMonths.join('、')}共${betterMonths.length}/8个月高于去年同期；高课耗率提升${ppH(highLift)}，明显快于真实课量。</p></article></div>`;
  }

  function packageChart() {
    const rows = history.monthly_summary;
    const w = 920, h = 255, left = 40, right = 12, top = 18, bottom = 38;
    const x = i => left + i * (w - left - right) / (rows.length - 1);
    const y = v => top + (1 - v) * (h - top - bottom);
    const line = key => rows.map((row, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(row[key]).toFixed(1)}`).join(' ');
    const grid = [.25, .5, .75, 1].map(v => `<line x1="${left}" y1="${y(v)}" x2="${w-right}" y2="${y(v)}" stroke="#e4e8ee"/><text x="2" y="${y(v)+4}" fill="#667085" font-size="10">${pctH(v,0)}</text>`).join('');
    const labels = rows.map((row, i) => (i % 2 === 0 || i === rows.length - 1) ? `<text x="${x(i)}" y="${h-12}" text-anchor="middle" fill="#667085" font-size="10">${monthLabel(row.month)}</text>` : '').join('');
    return `<svg class="history-chart" style="height:255px;min-width:820px" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${grid}<path d="${line('package_15_share')}" fill="none" stroke="#b86614" stroke-width="3"/><path d="${line('low_consumption_package_share')}" fill="none" stroke="#2f7f75" stroke-width="3"/>${labels}</svg>
      <div class="history-legend"><span><i style="background:#b86614"></i>15节套餐</span><span><i style="background:#2f7f75"></i>12节及以下套餐</span></div>`;
  }

  function heatColor(value, metric) {
    if (value == null) return '';
    const normalized = metric === 'high_rate' ? Math.max(0, Math.min(1, (value - .4) / .5)) : Math.max(0, Math.min(1, (value - 8) / 9));
    const low = [239, 171, 164], mid = [244, 211, 118], high = [101, 185, 143];
    const start = normalized <= .5 ? low : mid;
    const end = normalized <= .5 ? mid : high;
    const ratio = normalized <= .5 ? normalized * 2 : (normalized - .5) * 2;
    const rgb = start.map((channel, index) => Math.round(channel + (end[index] - channel) * ratio));
    return `rgb(${rgb.join(',')})`;
  }

  function weightedLifecycle(metric, yearPrefix = '') {
    const metricRows = history.lifecycle[metric];
    const cohortRows = history.lifecycle.matched_counts;
    return history.lifecycle.columns.map((_, columnIndex) => {
      let numerator = 0, denominator = 0;
      metricRows.forEach((row, rowIndex) => {
        const value = row.values[columnIndex];
        if ((!yearPrefix || row.cohort.startsWith(yearPrefix)) && value != null) {
          const cohortStudents = cohortRows[rowIndex].cohort_students;
          numerator += value * cohortStudents;
          denominator += cohortStudents;
        }
      });
      return { value: denominator ? numerator / denominator : null, count: denominator };
    });
  }

  function weightedLifecycleOverall(metric, yearPrefix = '') {
    const stages = weightedLifecycle(metric, yearPrefix);
    const numerator = stages.reduce((sum, stage) => sum + (stage.value == null ? 0 : stage.value * stage.count), 0);
    const denominator = stages.reduce((sum, stage) => sum + stage.count, 0);
    return { value: denominator ? numerator / denominator : null, count: denominator };
  }

  const lifecycle = window.COURSE_LIFECYCLE_DATA;
  const lifecycleAges = Array.from({ length: 14 }, (_, age) => age);
  const lifecycleStage = age => age >= 13 ? 'M12+' : `M${age}`;
  const lifecycleCount = count => count.toLocaleString('zh-CN');
  const lifecycleCalendar = (cohort, age) => {
    const [year, month] = cohort.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1 + age, 1));
    return date.toISOString().slice(0, 7);
  };

  function lifecyclePoints(stages, age, metric) {
    const offset = metric === 'high_rate' ? 2 : 0;
    const entries = age === 13
      ? Object.entries(stages).filter(([month]) => Number(month) >= 13).map(([, value]) => value)
      : (stages[age] ? [stages[age]] : []);
    return entries.reduce((total, values) => ({
      sum: total.sum + values[offset],
      count: total.count + values[offset + 1],
    }), { sum: 0, count: 0 });
  }

  const lifecycleValue = point => point.count ? point.sum / point.count : null;

  function lifecycleYearComparison(cohorts, metric) {
    return lifecycleAges.map(age => {
      const year25 = { sum: 0, count: 0 };
      const year26 = { sum: 0, count: 0 };
      const months = [];
      for (let month = 1; month <= 12; month++) {
        const key = String(month).padStart(2, '0');
        const point25 = lifecyclePoints(cohorts[`2025-${key}`] || {}, age, metric);
        const point26 = lifecyclePoints(cohorts[`2026-${key}`] || {}, age, metric);
        if (!point25.count || !point26.count) continue;
        year25.sum += point25.sum;
        year25.count += point25.count;
        year26.sum += point26.sum;
        year26.count += point26.count;
        months.push(month);
      }
      const diff = months.length ? lifecycleValue(year26) - lifecycleValue(year25) : null;
      return { year25, year26, diff, months };
    });
  }

  function lifecycleSnapshot() {
    const { date, stages } = lifecycle.snapshot;
    const display = lifecycleAges.map(age => lifecyclePoints(stages, age, "avg_completion"));
    const [snapshotYear, snapshotMonth] = date.split("-");
    return `<details class="lifecycle-snapshot">
      <summary>${date} 导出快照 · ${Number(snapshotMonth)}月人均已完课量</summary>
      <p class="lifecycle-note">港澳地区、2025年起首单学员。CSV提供当月完课量，套餐低消和考核资格来自月末结算表。此处按当前月累计值展示。</p>
      <div class="lifecycle-wrap" tabindex="0"><table class="lifecycle-table" aria-label="${snapshotYear}年${Number(snapshotMonth)}月过程快照"><thead><tr><th scope="col">阶段</th>${lifecycleAges.map(age => `<th scope="col">${lifecycleStage(age)}</th>`).join('')}</tr></thead>
      <tbody><tr class="lifecycle-average-row"><td>人均课量</td>${display.map(({ sum, count }) => `<td><b>${count ? numH(sum / count) + '节' : '—'}</b><small>${count ? 'n=' + lifecycleCount(count) : ''}</small></td>`).join('')}</tr></tbody></table></div>
    </details>`;
  }

  function lifecycleCourseVolumePanel() {
    if (!lifecycle?.monthlyCourseVolume) return '';
    const ages = lifecycleAges.slice(1);
    const monthly = Object.entries(lifecycle.monthlyCourseVolume);
    const year26 = monthly.filter(([month]) => month.startsWith('2026-'));
    const year25 = monthly.filter(([month]) => month.startsWith('2025-'));
    const comparableMonths = new Set(year26.map(([month]) => month.slice(5)));
    const year25SamePeriod = year25.filter(([month]) => comparableMonths.has(month.slice(5)));
    const period = `1–${comparableMonths.size}月`;
    const rollup = (rows, age) => rows.reduce(([lessons, students], [, stages]) => {
      const [monthlyLessons, monthlyStudents] = stages[age] || [0, 0];
      return [lessons + monthlyLessons, students + monthlyStudents];
    }, [0, 0]);
    const mean = ([lessons, count]) => count ? lessons / count : null;
    const format = value => value == null ? '—' : numH(value);
    const delta = value => value == null ? '—' : `${value > 0 ? '+' : ''}${numH(value)}`;
    const countCell = ([lessons, count]) => count
      ? `<td title="${lifecycleCount(lessons)} 节 ÷ ${lifecycleCount(count)}"><b>${format(lessons / count)}</b><small>n=${lifecycleCount(count)}</small></td>`
      : '<td class="is-missing">—</td>';
    const stageHeaders = ages.map(age => `<th scope="col">${lifecycleStage(age)}</th>`).join('');
    const comparison = ages.map(age => {
      const y25 = rollup(year25SamePeriod, age);
      const y26 = rollup(year26, age);
      return { age, y25, y26, diff: y25[1] && y26[1] ? mean(y26) - mean(y25) : null };
    });
    const biggestChange = comparison.filter(row => row.diff != null)
      .reduce((max, row) => !max || Math.abs(row.diff) > Math.abs(max.diff) ? row : max, null);
    const highlight = (row, label) => row?.diff != null
      ? `<article><span>${label}</span><b>${format(mean(row.y25))} → ${format(mean(row.y26))} 节</b><p>同比 ${delta(row.diff)} 节</p></article>`
      : '';
    const higher = comparison.filter(row => row.diff > 0).length;
    const comparable = comparison.filter(row => row.diff != null).length;
    const earlyGrowth = comparison.slice(0, -1).every(row => row.diff > 0) && comparison.at(-1).diff < 0;
    const monthTable = (year, rows) => `<div class="lifecycle-wrap" tabindex="0"><table class="lifecycle-table" aria-label="${year}年月度人均完课量">
      <thead><tr><th scope="col">上课月份</th>${stageHeaders}</tr></thead>
      <tbody>${rows.map(([month, stages]) => `<tr><td>${month}</td>${ages.map(age => countCell(stages[age] || [0, 0])).join('')}</tr>`).join('')}
      <tr class="lifecycle-average-row"><td>${year}汇总</td>${ages.map(age => countCell(rollup(rows, age))).join('')}</tr></tbody>
    </table></div>`;

    return `<section class="panel history-section lifecycle-course-volume" id="lifecycleCourseVolume">
      <div class="panel-head"><div><div class="panel-title">人均完课量 · 2025 vs 2026</div>
        <div class="panel-sub">按上课月份比较 M1–M12+ · 月度结算更新至 ${lifecycle.through}</div></div></div>
      <div class="panel-body">
        <p class="lifecycle-intro">每月先按「上课月 − 首单月」确定阶段，再用该阶段总完课节数 ÷ 学员数。比如 2025 年 1 月的 M1，统计的是 2024 年 12 月首单学员在 2025 年 1 月的完课量。</p>
        <h3>${period}同期结论</h3>
        <p class="lifecycle-note">${earlyGrowth ? '2026 年 <strong>M1–M12 人均完课量全部上升</strong>，M12+ 小幅下降。' : `2026 年在 ${comparable} 个可比较阶段中，有 <strong>${higher} 个</strong>阶段的人均完课量高于 2025 年。`}</p>
        <div class="lifecycle-average-insights">
          ${highlight(comparison[0], 'M1 · 首单次月')}
          ${biggestChange && biggestChange.age > 1 && biggestChange.age < 13 ? highlight(biggestChange, `${lifecycleStage(biggestChange.age)} · 同比变化最大`) : ''}
          ${highlight(comparison.at(-1), 'M12+ · 首单后第 13 个月起')}
        </div>
        <div class="lifecycle-wrap" tabindex="0"><table class="lifecycle-table" aria-label="${period}同期人均完课量">
          <thead><tr><th scope="col">同期 · 节</th>${stageHeaders}</tr></thead>
          <tbody>
            <tr class="lifecycle-average-row"><td>2025 年</td>${comparison.map(row => countCell(row.y25)).join('')}</tr>
            <tr class="lifecycle-average-row"><td>2026 年</td>${comparison.map(row => countCell(row.y26)).join('')}</tr>
            <tr class="lifecycle-delta-row"><td>同比差值</td>${comparison.map(({ diff }) => `<td class="${diff == null ? 'is-missing' : diff > 0 ? 'is-up' : diff < 0 ? 'is-down' : ''}"><b>${delta(diff)}</b></td>`).join('')}</tr>
          </tbody>
        </table></div>
        <p class="lifecycle-note">同期人均 = 各月总完课节数之和 ÷ 各月学员数之和。n 为学员月数，同一学员跨月按各月各计一次，0 完课学员计入分母。M12+ 汇总月差 ≥13 的学员，包含 2025 年前已首单的学员。</p>
        <details class="lifecycle-snapshot">
          <summary>查看两年逐月人均课量和样本量</summary>
          <h3>2025 年 1–12 月</h3>${monthTable(2025, year25)}
          <h3>2026 年 ${period}</h3>${monthTable(2026, year26)}
        </details>
        <p class="lifecycle-note">数据覆盖逐月课耗明细中的学员。学员 ID 缺失、首单时间无法识别或完课量为空的记录不计入。2025 年 7 月补入了原始月末明细中的有效记录。2026 年 8 月起使用港澳月末明细。12 月过程快照见下方首单批次分析。</p>
      </div>
    </section>`;
  }

  function lifecyclePanel() {
    if (!lifecycle) return '';
    const metric = lifecycleMetric;
    const isRate = metric === 'high_rate';
    const label = isRate ? '高课耗达成率' : '人均完课量';
    const format = value => value == null ? '—' : (isRate ? pctH(value) : `${numH(value)}节`);
    const delta = value => value == null ? '—' : (isRate
      ? `${value >= 0 ? '+' : ''}${(value * 100).toFixed(1)}pp`
      : `${value >= 0 ? '+' : ''}${numH(value)}节`);
    const comparison = lifecycleYearComparison(lifecycle.cohorts, metric);
    const stageHeaders = lifecycleAges.map(age => `<th scope="col">${lifecycleStage(age)}</th>`).join('');
    const yearRows = [['2025年', 'year25'], ['2026年', 'year26']].map(([year, key]) =>
      `<tr class="lifecycle-average-row"><td>${year}</td>${comparison.map(stage => {
        const point = stage[key];
        return `<td><b>${format(lifecycleValue(point))}</b>${point.count ? `<small>n=${lifecycleCount(point.count)}</small>` : ''}</td>`;
      }).join('')}</tr>`
    ).join('');
    const deltaRow = `<tr class="lifecycle-delta-row"><td>同比</td>${comparison.map(stage => {
      if (stage.diff == null) return '<td class="is-missing">—</td>';
      const months = stage.months.map(month => `${month}月`).join('、');
      return `<td class="${stage.diff >= 0 ? 'is-up' : 'is-down'}" title="配对首单月 ${months}"><b>${delta(stage.diff)}</b><small>${stage.months.length}组首单月</small></td>`;
    }).join('')}</tr>`;

    const heatmapRows = Object.entries(lifecycle.cohorts).map(([month, stages]) => {
      const cells = lifecycleAges.map(age => {
        const point = lifecyclePoints(stages, age, metric);
        const value = lifecycleValue(point);
        const observation = lifecycleCalendar(month, age);
        const period = age === 13 && observation <= lifecycle.through ? `${observation}起` : observation;
        const note = value != null ? `n=${lifecycleCount(point.count)}` : (observation > lifecycle.through ? '等待月末结算' : '无有效记录');
        const color = value == null ? ' class="is-missing"' : ` style="background:${heatColor(value, metric)}"`;
        return `<td${color} title="${period} · ${note}"><b>${format(value)}</b></td>`;
      }).join('');
      return `<tr${month === '2026-01' ? ' class="lifecycle-year-start"' : ''}><td>${month}<small class="lifecycle-cohort-size">${lifecycleCount(lifecycle.firstOrderSizes[month] ?? 0)} 人</small></td>${cells}</tr>`;
    }).join('');

    return `<section class="panel history-section" id="lifecycleAnalysis">
      <div class="panel-head">
        <div><div class="panel-title">用户生命周期 · 2025 vs 2026</div>
        <div class="panel-sub">按首单自然月分组 · 月度结算更新至 ${lifecycle.through}</div></div>
        <div class="history-metric-switch" role="group" aria-label="生命周期指标">
          <button class="${isRate ? 'active' : ''}" aria-pressed="${isRate}" data-lifecycle-metric="high_rate">高课耗达成</button>
          <button class="${isRate ? '' : 'active'}" aria-pressed="${!isRate}" data-lifecycle-metric="avg_completion">人均完课量</button>
        </div>
      </div>
      <div class="panel-body">
        <p class="lifecycle-intro">M0 是首单当月，M1 是首单次月。例如 2025 年 1 月首单的学员，1 月是 M0，2 月是 M1，2026 年 1 月是 M12。</p>
        <h3>同阶段同比</h3>
        <div class="lifecycle-wrap" tabindex="0"><table class="lifecycle-table" aria-label="同阶段同比 · ${label}">
          <thead><tr><th scope="col">首单年份</th>${stageHeaders}</tr></thead><tbody>${yearRows}${deltaRow}</tbody>
        </table></div>
        <p class="lifecycle-note">每个阶段只比较两年均有观察值的相同首单月份，按该格有效观察人数加权。n 为人数，pp 为百分点。M12+ 为 M13 起的学员月数。各阶段的配对月份和样本量会变化。</p>
        ${lifecycleSnapshot()}
        <h3>首单月热力图</h3>
        <div class="heat-legend"><span>低</span><i></i><span>中</span><i></i><span>高</span></div>
        <div class="lifecycle-wrap" tabindex="0"><table class="lifecycle-table" aria-label="首单月热力图 · ${label}">
          <thead><tr><th scope="col">首单月<small class="lifecycle-cohort-size">港澳首单人数</small></th>${stageHeaders}</tr></thead><tbody>${heatmapRows}</tbody>
        </table></div>
        <p class="lifecycle-note">按学员 ID 匹配首付日期，同月重复记录的完课量求和，达标取最大值。2025-01 至 2026-07 沿用历史表达标标记，2026-08 起按港澳结算表的套餐低消与月初课时考核（低消为 0 时按 12 节）。首单人数来自最新 CSV 的港澳学员快照。历史考核表以首单次月起的学员为主，M0 缺少完整的月末完课和达标记录。“—”代表没有有效观察值。</p>
      </div>
    </section>`;
  }

  function lifecycleNodeAnalysis() {
    const high25 = weightedLifecycle('high_rate', '25');
    const high26 = weightedLifecycle('high_rate', '26');
    const avg25 = weightedLifecycle('avg_completion', '25');
    const avg26 = weightedLifecycle('avg_completion', '26');
    const highAll = weightedLifecycle('high_rate');
    const avgAll = weightedLifecycle('avg_completion');
    const highOverall = weightedLifecycleOverall('high_rate');
    const avgOverall = weightedLifecycleOverall('avg_completion');
    const stages = [
      ['M1-M2', '习惯建立', '固定计划覆盖、未来4周排课、首周未约与取消当日补位'],
      ['M3', '首个预警点', '检查未来14天预约、取消率和固定计划失效，形成风险学员池'],
      ['M4-M6', '重点防滑落', '连续两周低课耗、预约断档分因跟进，补约与改约必须闭环'],
      ['M7-M9', '老生唤醒', '结合家长反馈、可上课时段和历史偏好，优化固定时段并做阶段复盘'],
      ['M10-M12+', '续费联动', '联动剩余课量与续费窗口，按活跃度分层制定长期排课计划'],
    ];
    return `<section class="panel history-section lifecycle-node-panel"><div class="panel-head"><div><div class="panel-title">生命周期平均轨迹、衰减节点与运营动作</div><div class="panel-sub">平均轨迹与热力表最后一行一致，仅按各阶段非空 cohort 的学员数加权</div></div></div>
      <div class="panel-body"><div class="lifecycle-average-insights"><article><span>高课耗加权轨迹</span><b>M1 ${pctH(highAll[0].value)} → M12 ${pctH(highAll[11].value)}</b><p>M3为${pctH(highAll[2].value)}、M6为${pctH(highAll[5].value)}、M9为${pctH(highAll[8].value)}；M1到M12累计下降${((highAll[0].value-highAll[11].value)*100).toFixed(1)}pp，M1-M3是下降最快的阶段。</p></article><article><span>人均课量加权轨迹</span><b>M1 ${numH(avgAll[0].value)}节 → M12 ${numH(avgAll[11].value)}节</b><p>M3为${numH(avgAll[2].value)}节、M6为${numH(avgAll[5].value)}节、M9为${numH(avgAll[8].value)}节；M1到M12下降${numH(avgAll[0].value-avgAll[11].value)}节（${((avgAll[0].value-avgAll[11].value)/avgAll[0].value*100).toFixed(1)}%），M3-M6降幅最大。</p></article><article><span>非空观察单元均值</span><b>${pctH(highOverall.value)} / ${numH(avgOverall.value)}节</b><p>合计${highOverall.count.toLocaleString('zh-CN')}个 cohort-阶段加权样本；空白格不补0且不进入分母，因此反映的是已有数据 cohort 的实际表现。</p></article><article><span>M12+出现回升</span><b>${pctH(highAll[12].value)} / ${numH(avgAll[12].value)}节</b><p>较M12分别变化${ppH(highAll[12].value-highAll[11].value)}和${numH(avgAll[12].value-avgAll[11].value)}节；M12+每个非空 cohort 仅计一次，回升说明长期留存样本表现较稳定，但仍需结合样本规模解读。</p></article></div><div class="lifecycle-node-wrap"><table class="lifecycle-node-table"><thead><tr><th>指标</th><th>从哪里开始衰减</th><th>关键分节点</th><th>运营判断</th></tr></thead><tbody>
        <tr><td><b>高课耗占比</b></td><td><strong>2025：M1→M2</strong><br>${pctH(high25[0].value)}→${pctH(high25[1].value)}（-${((high25[0].value-high25[1].value)*100).toFixed(1)}pp）<br><strong>2026：M1→M2</strong><br>${pctH(high26[0].value)}→${pctH(high26[1].value)}（-${((high26[0].value-high26[1].value)*100).toFixed(1)}pp）</td><td><strong>M3首个预警：</strong>2025为${pctH(high25[2].value)}，2026为${pctH(high26[2].value)}<br><strong>M4-M6持续滑落：</strong>2026由${pctH(high26[3].value)}降至${pctH(high26[5].value)}<br><strong>M9后趋稳：</strong>加权均值由M9的${pctH(highAll[8].value)}到M12的${pctH(highAll[11].value)}</td><td>M1即开始监控未达标学员；M3结束前完成风险筛查；M4-M6专项防滑落；M7以后把断课召回和持续排课作为同一目标。</td></tr>
        <tr><td><b>人均课量</b></td><td><strong>2025：M1→M2</strong><br>${numH(avg25[0].value)}→${numH(avg25[1].value)}节（-${numH(avg25[0].value-avg25[1].value)}节）<br><strong>2026：M2→M3</strong><br>${numH(avg26[1].value)}→${numH(avg26[2].value)}节（-${numH(avg26[1].value-avg26[2].value)}节）</td><td><strong>M2是2026峰值：</strong>${numH(avg26[1].value)}节<br><strong>M3→M4明显断点：</strong>${numH(avg26[2].value)}→${numH(avg26[3].value)}节<br><strong>M6以后持续走低：</strong>全量M6为${numH(avgAll[5].value)}节、M9为${numH(avgAll[8].value)}节、M12为${numH(avgAll[11].value)}节</td><td>先用未来4周排课保证课量，再以M3为触发点干预预约断档；M4-M6追补约闭环；M7以后同时管理断课召回、剩余课量和续费节奏。</td></tr>
      </tbody></table></div>
      <div class="lifecycle-stage-grid">${stages.map(([month, title, action]) => `<article><span>${month}</span><b>${title}</b><p>${action}</p></article>`).join('')}</div>
      <div class="lifecycle-sample-warning"><b>解读提醒：</b>最后一行及本区分析直接按热力表非空格加权；空白 cohort 不进入分子和分母，M12+每个 cohort 只计一次。2026 M6仅覆盖已有该阶段数据的${high26[5].count.toLocaleString('zh-CN')}名学员，后段结论需随月份滚动复核。</div></div></section>`;
  }

  function highConsumptionDrivers() {
    const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
    const correlation = (left, right) => {
      const leftMean = mean(left);
      const rightMean = mean(right);
      const numerator = left.reduce((sum, value, i) => sum + (value - leftMean) * (right[i] - rightMean), 0);
      const leftVariance = left.reduce((sum, value) => sum + (value - leftMean) ** 2, 0);
      const rightVariance = right.reduce((sum, value) => sum + (value - rightMean) ** 2, 0);
      return numerator / Math.sqrt(leftVariance * rightVariance);
    };
    const samePeriod = values => ({ y25: mean(values.slice(0, 8)), y26: mean(values.slice(12, 20)) });
    const packages = Object.fromEntries(history.package_mix.series.map(series => [series.label, samePeriod(series.values)]));
    const distribution = Object.fromEntries(history.distribution.buckets.map(bucket => [bucket.label, samePeriod(bucket.values)]));
    const c = history.comparisons;
    const highLift = c.high_rate_2026_same_period - c.high_rate_2025_jan_aug;
    const avgLiftRate = (c.avg_completion_2026_same_period - c.avg_completion_2025_jan_aug) / c.avg_completion_2025_jan_aug;
    const completed12Lift = (distribution['>=15'].y26 + distribution['12<=x<15'].y26) - (distribution['>=15'].y25 + distribution['12<=x<15'].y25);
    const high25 = weightedLifecycle('high_rate', '25');
    const high26 = weightedLifecycle('high_rate', '26');
    const avg25 = weightedLifecycle('avg_completion', '25');
    const avg26 = weightedLifecycle('avg_completion', '26');
    const highStageLift = high26.slice(0, 6).map((stage, i) => stage.value - high25[i].value);
    const avgStageLift = avg26.slice(0, 6).map((stage, i) => stage.value - avg25[i].value);
    const rows25 = history.monthly_summary.filter(row => row.month >= '2501' && row.month <= '2508');
    const rows26 = history.monthly_summary.filter(row => row.month >= '2601' && row.month <= '2608');
    const betterHighMonths = rows26.map((row, i) => row.high_rate > rows25[i].high_rate ? `${i + 1}月` : null).filter(Boolean);
    const highDeltas = rows26.map((row, i) => row.high_rate - rows25[i].high_rate);
    const avgDeltas = rows26.map((row, i) => row.avg_completion - rows25[i].avg_completion);
    const packageDeltas = rows26.map((row, i) => row.package_12_share - rows25[i].package_12_share);
    const highAvgCorrelation = correlation(highDeltas, avgDeltas);
    const highPackageCorrelation = correlation(highDeltas, packageDeltas);
    return `<div class="driver-verdict"><span>综合判断</span><b>新生早期排课与激活质量提升是主因，套餐迁移是放大因素</b><p>2026年1-8月高课耗率提升${ppH(highLift)}，同期实际完成12节及以上占比提升${ppH(completed12Lift)}，两者方向和幅度接近；可比生命周期的人均课量也全面领先，更支持真实运营改善。</p></div>
      <div class="driver-evidence-list"><article class="is-positive"><span>主因 · 可比生命周期改善</span><b>M1-M6高课耗同比高${(Math.min(...highStageLift)*100).toFixed(1)}-${(Math.max(...highStageLift)*100).toFixed(1)}pp</b><p>更关键的是不受达标门槛影响的人均课量：2026 cohort M1-M6比2025高${Math.min(...avgStageLift).toFixed(2)}-${Math.max(...avgStageLift).toFixed(2)}节，M2提升${avgStageLift[1].toFixed(2)}节、M3提升${avgStageLift[2].toFixed(2)}节，说明新生排课、激活和早期承接质量更好。</p></article>
      <article class="is-primary"><span>核心验证 · 同期月度波动</span><b>高课耗变化与人均课量变化相关系数${highAvgCorrelation.toFixed(2)}</b><p>八个月同比变化中，高课耗与实际人均课量高度同向；与12节套餐占比变化的相关系数仅${highPackageCorrelation.toFixed(2)}。该检验仅有7个月，用于判断方向而非做因果估计；套餐迁移每月持续扩大，但高课耗2-4月仍同比下降，说明套餐变化不能单独解释结果。</p></article>
      <article class="is-structure"><span>结果验证 · 真实完课结构</span><b>完成12节及以上占比提升${ppH(completed12Lift)}</b><p>0课耗占比由${pctH(distribution['x=0'].y25)}降至${pctH(distribution['x=0'].y26)}；12-14节占比提升${ppH(distribution['12<=x<15'].y26 - distribution['12<=x<15'].y25)}，抵消15节以上下降${ppH(distribution['>=15'].y26 - distribution['>=15'].y25)}后，仍形成${ppH(completed12Lift)}的净增长，反映更多学员跨过了实际12节线。</p></article>
      <article class="is-risk"><span>放大因素与边界 · 套餐结构</span><b>12节套餐${pctH(packages['12'].y25)} → ${pctH(packages['12'].y26)}</b><p>门槛下降会放大达标率，可能解释高课耗率涨幅快于整体人均课量，也可能解释5月“达标率升、课量降”的背离。但当前套餐占比是月度汇总，未与学员达标结果逐人匹配，不能把它定为主因；${betterHighMonths.join('、')}共${betterHighMonths.length}/8个月高于去年，M3后防滑落仍是下一阶段重点。</p></article></div>`;
  }

  function historyActions() {
    const rows = [
      ['P0', 'M1-M3新生提频', '新生与首三月学员', '将固定计划覆盖、首周预约、次周补约拆成日/周动作；单独追踪M1-M3达标率与人均课量，避免只看全盘。', 'M1-M3达标率、人均课量、0课耗率'],
      ['P0', '达标率与实际课量双轨管理', '所有在读学员', '管理层看板同时保留“套餐门槛达标率”和“人均完课量/固定12节率”，防止套餐门槛下降掩盖真实运营效果。', '达标率、人均课量、固定12节率'],
      ['P1', 'M4-M8防滑落', '进入稳定期的学员', '在M4开始识别预约断档、连续两周低课耗和固定计划失效学员，按原因分池跟进。', 'M4-M8环比、断档率、补约完成率'],
      ['P1', '临界学员冲刺', '距套餐门槛1-2节学员', '月中开始滚动识别临界学员，优先完成补约与改约闭环，并按SS/LP/CC责任链复盘。', '临界转化率、取消改约率'],
      ['P1', 'M9+老生唤醒', 'M9及以后学员', '按M9-M12与M12+拆分老生池，结合续费节点、剩余课量和历史上课时段制定唤醒策略。', '唤醒率、恢复上课率、续费转化'],
      ['P2', '数据质量治理', '数据与运营团队', '修复2507空ID，并明确2603-2605重复记录的业务来源；在入仓层固化同月同学员聚合规则。', '空ID数、重复ID数、口径差异'],
    ];
    return `<section class="panel history-section" id="historyActions"><div class="panel-head"><div><div class="panel-title">下一步运营动作</div><div class="panel-sub">按优先级、目标人群、动作和复盘指标形成老板可追踪的执行清单</div></div></div><div class="table-wrap"><table class="action-table"><thead><tr><th>优先级</th><th>专项</th><th>目标人群</th><th>核心动作</th><th>复盘指标</th></tr></thead><tbody>${rows.map(row => `<tr><td><span class="tag ${row[0] === 'P0' ? 'tag-risk' : row[0] === 'P1' ? 'tag-warn' : 'tag-neutral'}">${row[0]}</span></td><td><b>${row[1]}</b></td><td>${row[2]}</td><td>${row[3]}</td><td>${row[4]}</td></tr>`).join('')}</tbody></table></div></section>`;
  }

  function renderHistory() {
    const c = history.comparisons;
    const avgLift = c.avg_completion_2026_same_period - c.avg_completion_2025_jan_aug;
    const highLift = c.high_rate_2026_same_period - c.high_rate_2025_jan_aug;
    const packageLift = c.low_package_share_2026_same_period - c.low_package_share_2025_jan_aug;
    const content = document.getElementById('content');
    content.innerHTML = `${projectTabs()}
      ${lifecycleCourseVolumePanel()}
      ${lifecyclePanel()}
      ${DATA.isSettlement ? renderSettlementReview() + renderCurrentLifecycle() : ''}
      ${renderHistoricalAnalysis()}
      <div class="panel history-section"><div class="panel-body"><b>历史 cohort 专题档案（观察截止2026年8月）</b><p>以下是原始付费与完课记录匹配的专题，保留其原观察期；最新月度结算及生命周期快照见上方。当前SS结算范围与历史全盘样本不同，同比环比用于描述趋势，不能直接归因为运营动作。</p><a href="november-course-review-2026.html">查看11月课耗复盘与行动计划</a></div></div>
      <section class="history-hero"><div><div class="kicker">COURSE CONSUMPTION REVIEW</div><h1>课耗历史数据分析</h1><p class="subtitle">从月度结构、首单cohort生命周期与套餐门槛三层拆解2025-01至2026-08的课耗表现</p></div><div class="history-scope"><div class="history-scope-row"><span>首单cohort</span><b>2501-2607</b></div><div class="history-scope-row"><span>观察月份</span><b>2501-2608（20个月）</b></div><div class="history-scope-row"><span>生命周期</span><b>M1-M12 / M12+</b></div><div class="history-scope-row"><span>核心判断</span><b>真实课量提升 + 达标门槛结构变化</b></div></div></section>
      <section class="history-kpis"><div class="history-kpi"><div class="history-kpi-label"><span>2026人均完课量</span><span>1-8月同期</span></div><div class="history-kpi-value">${numH(c.avg_completion_2026_same_period)}</div><div class="history-kpi-meta">2025年1-8月为${numH(c.avg_completion_2025_jan_aug)}，同比提升${numH(avgLift)}节（${(avgLift/c.avg_completion_2025_jan_aug*100).toFixed(1)}%）</div></div><div class="history-kpi"><div class="history-kpi-label"><span>2026高课耗达成</span><span>1-8月同期</span></div><div class="history-kpi-value">${pctH(c.high_rate_2026_same_period)}</div><div class="history-kpi-meta">较2025年1-8月${pctH(c.high_rate_2025_jan_aug)}提升${ppH(highLift)}</div></div><div class="history-kpi"><div class="history-kpi-label"><span>低消套餐占比</span><span>1-8月同期</span></div><div class="history-kpi-value">${pctH(c.low_package_share_2026_same_period)}</div><div class="history-kpi-meta">较2025年1-8月${pctH(c.low_package_share_2025_jan_aug)}提升${ppH(packageLift)}</div></div><div class="history-kpi"><div class="history-kpi-label"><span>覆盖cohort学员</span><span>去重ID</span></div><div class="history-kpi-value">${history.diagnostics.paid_cohort_students.toLocaleString('zh-CN')}</div><div class="history-kpi-meta">付费明细X列首单日期在2501-2608范围内</div></div></section>
      <section class="panel history-section"><div class="panel-head"><div><div class="panel-title">不同课耗区间占比分析</div><div class="panel-sub">按每个月sheet的完课量分层，100%堆叠展示结构变化</div></div></div><div class="panel-body">${distributionChart()}</div></section>
      <section class="history-grid-2 history-section"><div class="panel"><div class="panel-head"><div><div class="panel-title">1-8月同期人均完课量</div><div class="panel-sub">同一月份并排比较2025与2026；柱顶展示具体课量</div></div></div><div class="panel-body">${completionChart()}${completionPeriodComparison()}</div></div><div class="panel"><div class="panel-head"><div><div class="panel-title">趋势判断</div><div class="panel-sub">区分实际课量与达标门槛</div></div></div><div class="panel-body history-callouts"><div class="history-callout good"><b>同期实际课量小幅改善</b><p>2026年1-8月人均${numH(c.avg_completion_2026_same_period)}节，较2025同期${numH(c.avg_completion_2025_jan_aug)}节提升${numH(avgLift)}节（${(avgLift/c.avg_completion_2025_jan_aug*100).toFixed(1)}%）。1月、6月、7月、8月高于去年同期，2-5月仍有波动。</p></div><div class="history-callout"><b>新cohort早期质量更好</b><p>非空样本加权生命周期中，2026 cohort 的M1达标率${pctH(weightedLifecycle('high_rate','26')[0].value)}、人均${numH(weightedLifecycle('avg_completion','26')[0].value)}节，分别高于2025 cohort 的${pctH(weightedLifecycle('high_rate','25')[0].value)}和${numH(weightedLifecycle('avg_completion','25')[0].value)}节；M2-M6也保持领先。</p></div><div class="history-callout warn"><b>达标率涨幅仍大于实际课量</b><p>同期高课耗达成提升${ppH(highLift)}，而人均课量仅提升${(avgLift/c.avg_completion_2025_jan_aug*100).toFixed(1)}%。必须同步观察套餐门槛变化，不能把全部提升归因于运营。</p></div></div></div></section>
      ${lifecycleNodeAnalysis()}
      <section class="history-grid-2 history-section"><div class="panel"><div class="panel-head"><div><div class="panel-title">套餐结构变化（放大因素）</div><div class="panel-sub">港澳1-8月同期：用于解释门槛效应，不单独作为主因</div></div></div><div class="panel-body history-chart-scroll">${packageChart()}</div></div><div class="panel"><div class="panel-head"><div><div class="panel-title">港澳26年高课耗占比为何高于25年</div><div class="panel-sub">同期61.3% vs 57.2%；主看真实课量与可比生命周期改善</div></div></div><div class="panel-body">${highConsumptionDrivers()}</div></div></section>
      <section class="panel history-section"><div class="panel-head"><div><div class="panel-title">老板汇报结论</div><div class="panel-sub">建议按“结果、主因、风险”三句话呈现</div></div></div><div class="panel-body driver-grid"><article class="driver-card"><span class="driver-tag">结果</span><h3>高课耗率提升4.1pp，实际完成12节以上同步提升3.3pp</h3><p>2026年1-8月高课耗率为<strong>${pctH(c.high_rate_2026_same_period)}</strong>，高于2025同期<strong>${pctH(c.high_rate_2025_jan_aug)}</strong>；0课耗占比下降1.3pp，真实完课结构也在改善。</p></article><article class="driver-card"><span class="driver-tag">主因</span><h3>2026新生早期排课和激活质量更好</h3><p>非空样本加权生命周期中，2026 cohort M1-M6高课耗与人均课量均高于2025 cohort；八个月高课耗同比变化与人均课量变化高度同向。</p></article><article class="driver-card"><span class="driver-tag">风险</span><h3>套餐迁移会放大达标率，老生断课仍未解决</h3><p>套餐结构是放大因素而非当前证据下的主因；非空样本加权高课耗到M9、M12为${pctH(weightedLifecycle('high_rate')[8].value)}和${pctH(weightedLifecycle('high_rate')[11].value)}，需重点治理生命周期中段的持续衰减。</p></article></div></section>
      ${historyActions()}
      <div class="history-quality"><b>数据质量与口径：</b>2507 sheet 有1,223条空ID记录，保留在月度总体图中但无法进入生命周期匹配；2603-2605共2,001条重复学员记录，生命周期按同月同学员聚合（完课量求和、达标取最大值）。付费明细与完课sheet的首付月份在有效匹配记录中无差异。</div>`;
    bindProjectTabs();
    document.querySelectorAll('[data-lifecycle-metric]').forEach(button => {
      button.onclick = () => { lifecycleMetric = button.dataset.lifecycleMetric; renderHistory(); document.querySelector('[data-lifecycle-metric].active')?.focus({ preventScroll: true }); };
    });
    setHistoryToolbar();
  }

  function renderCourseMain() {
    const crumb = document.querySelector('.crumb span:last-child');
    if (crumb) crumb.textContent = TEXT.nav1;
    if (project === 'history') {
      renderHistory();
      return;
    }
    dailyRender();
    document.getElementById('content')?.insertAdjacentHTML('afterbegin', projectTabs());
    bindProjectTabs();
    restoreDailyToolbar();
  }

  window.renderMain = renderCourseMain;
  renderCourseMain();
  if (lifecycleHash) requestAnimationFrame(() => document.getElementById(lifecycleHash.slice(1))?.scrollIntoView());
})();
