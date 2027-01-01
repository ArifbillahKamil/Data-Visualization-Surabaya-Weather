const byId = (id) => document.getElementById(id);
const monthNames = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const numberFormatters = [0, 1, 2].map((digits) => new Intl.NumberFormat("id-ID", {
  minimumFractionDigits: digits,
  maximumFractionDigits: digits,
}));
const format = (value, digits = 0) => numberFormatters[digits].format(value);
const axisFormat = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });
const monthName = (month) => monthNames[Number(month) - 1];
const shortMonth = (key) => `${monthName(key.slice(5, 7)).slice(0, 3)} '${key.slice(2, 4)}`;
const fullMonth = (key) => `${monthName(key.slice(5, 7))} ${key.slice(0, 4)}`;
const fullDate = (key) => `${Number(key.slice(8, 10))} ${fullMonth(key)}`;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const color = {
  blue: "#5874c5", deepBlue: "#344b9c", paleBlue: "#becbf0",
  purple: "#7460b4", palePurple: "#ded9f0", amber: "#a55f32",
  grid: "#e1e5ee", text: "#526078",
};
const pendingAnimations = new Map();

function totalRain(rows) {
  return rows.reduce((sum, row) => sum + Math.round(row.rain * 100), 0) / 100;
}

function groupBy(rows, property) {
  const groups = new Map();
  for (const row of rows) {
    const key = row[property];
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return groups;
}

function meanTemperature(rows) {
  return rows.reduce((sum, row) => sum + row.temp, 0) / rows.length;
}

function pearson(rows) {
  const meanX = meanTemperature(rows);
  const meanY = totalRain(rows) / rows.length;
  let sumXX = 0;
  let sumYY = 0;
  let sumXY = 0;
  for (const row of rows) {
    const x = row.temp - meanX;
    const y = row.rain - meanY;
    sumXX += x * x;
    sumYY += y * y;
    sumXY += x * y;
  }
  return sumXX && sumYY ? sumXY / Math.sqrt(sumXX * sumYY) : null;
}

function rainPattern({ year, month, rows, annual, wettest, rainTotal }) {
  if (year && month) {
    const peers = annual.filter((entry) => entry.key !== year);
    const peerMean = peers.reduce((sum, entry) => sum + entry.rain, 0) / peers.length;
    const sameAtDisplayPrecision = format(rainTotal, 1) === format(peerMean, 1);
    const comparison = sameAtDisplayPrecision ? "setara dengan" : rainTotal > peerMean ? "di atas" : "di bawah";
    return [
      `${fullMonth(wettest.key)} ${comparison} rata-rata`,
      `Curah hujan mencapai ${format(rainTotal, 1)} mm. Rata-rata ${monthName(month)} di ${format(peers.length)} tahun lain adalah ${format(peerMean, 1)} mm.`,
    ];
  }
  if (year) {
    if (rainTotal === 0) return [`Tanpa curah hujan pada ${year}`, "Akumulasi curah hujan tercatat 0 mm pada semua bulan."];
    return [
      `${fullMonth(wettest.key)} paling basah`,
      `Curah hujan bulan itu mencapai ${format(wettest.rain, 1)} mm, atau ${format(100 * wettest.rain / rainTotal, 1)}% dari total tahun ${year}.`,
    ];
  }

  const comparison = month ? annual : [...groupBy(rows, "month")].map(([key, days]) => ({
    key, rain: totalRain(days) / annual.length,
  }));
  const high = comparison.reduce((a, b) => b.rain > a.rain ? b : a);
  const low = comparison.reduce((a, b) => b.rain < a.rain ? b : a);
  if (high.rain === low.rain) {
    return ["Curah hujan setara", `Setiap periode yang dibandingkan mencatat ${format(high.rain, 1)} mm.`];
  }
  if (month) {
    const name = monthName(month);
    return [
      `${name} ${high.key} paling basah`,
      `Di antara ${format(annual.length)} tahun, total ${name} tertinggi mencapai ${format(high.rain, 1)} mm pada ${high.key}, dan terendah ${format(low.rain, 1)} mm pada ${low.key}.`,
    ];
  }
  return [
    `${monthName(high.key)} paling basah secara rata-rata`,
    `Dari ${format(annual.length)} tahun data, rata-rata total ${monthName(high.key)} mencapai ${format(high.rain, 1)} mm, sedangkan ${monthName(low.key)} terendah (${format(low.rain, 1)} mm).`,
  ];
}

function rainFrequency(rainy, days, threshold) {
  let title = "Hujan pada kurang dari separuh hari";
  if (rainy === 0) title = "Tidak ada hari yang mencapai ambang hujan";
  else if (rainy === days) title = "Semua hari tergolong hari hujan";
  else if (rainy * 2 === days) title = "Separuh hari tergolong hari hujan";
  else if (rainy * 2 > days) title = "Hujan pada lebih dari separuh hari";
  return [title, `${format(rainy)} dari ${format(days)} hari (${format(100 * rainy / days, 1)}%) mencatat curah hujan minimal ${axisFormat.format(threshold)} mm.`];
}

function temperatureInsight(rows, rainyRows, threshold, coefficient) {
  if (rainyRows.length && rainyRows.length < rows.length) {
    const rainyMean = meanTemperature(rainyRows);
    const belowMean = meanTemperature(rows.filter((row) => row.rain < threshold));
    let title = "Rata-rata suhu kedua kelompok berdekatan";
    if (Math.abs(rainyMean - belowMean) >= 0.1) {
      title = rainyMean < belowMean ? "Hari hujan rata-rata lebih sejuk" : "Hari hujan rata-rata lebih hangat";
    }
    return [title, `Suhu rata-rata hari hujan ${format(rainyMean, 1)} °C, dibanding ${format(belowMean, 1)} °C pada hari di bawah ambang ${axisFormat.format(threshold)} mm.`];
  }
  if (coefficient === null) {
    return ["Hubungan suhu dan hujan belum terlihat", "Suhu atau curah hujan tidak bervariasi pada periode ini, sehingga korelasi harian tidak dapat dihitung."];
  }
  let title = "Korelasi suhu dan hujan mendekati nol";
  if (Math.abs(coefficient) >= 0.1) {
    title = coefficient < 0 ? "Hari yang lebih hangat cenderung lebih kering" : "Hari yang lebih hangat cenderung lebih basah";
  }
  return [title, `Korelasi suhu dan curah hujan sebesar ${format(coefficient, 2)} dari ${format(rows.length)} pasangan data harian.`];
}

function setInsight(id, [title, description]) {
  byId(`insight-${id}-title`).textContent = title;
  byId(`insight-${id}-text`).textContent = description;
}

function animateNumber(id, target, suffix, digits) {
  const node = byId(id);
  const from = Number(node.dataset.value || 0);
  cancelAnimationFrame(pendingAnimations.get(id));
  const render = (value) => {
    node.dataset.value = value;
    node.textContent = `${format(value, digits)}${suffix}`;
  };
  if (reduceMotion.matches || from === target) {
    render(target);
    pendingAnimations.delete(id);
    return;
  }
  const start = performance.now();
  const frame = (now) => {
    const progress = Math.min(Math.max((now - start) / 460, 0), 1);
    render(from + (target - from) * (1 - (1 - progress) ** 3));
    if (progress < 1) pendingAnimations.set(id, requestAnimationFrame(frame));
    else pendingAnimations.delete(id);
  };
  pendingAnimations.set(id, requestAnimationFrame(frame));
}

function baseOptions() {
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: reduceMotion.matches ? false : { duration: 430, easing: "easeOutQuart" },
    plugins: {
      legend: { display: false },
      tooltip: { backgroundColor: "#252d49", padding: 10, displayColors: false },
    },
  };
}

function cartesian(unit) {
  const options = baseOptions();
  options.interaction = { mode: "index", intersect: false };
  options.scales = {
    x: { grid: { display: false }, ticks: { color: color.text, maxRotation: 0, maxTicksLimit: 9 } },
    y: { grid: { color: color.grid }, border: { display: false }, ticks: { color: color.text, maxTicksLimit: 6, callback: (value) => `${axisFormat.format(value)} ${unit}` } },
  };
  options.plugins.tooltip.callbacks = { label: ({ parsed }) => `${format(parsed.y, 1)} ${unit}` };
  return options;
}

function createCharts(Chart) {
  Chart.defaults.font.family = getComputedStyle(document.documentElement).getPropertyValue("--font").trim();
  Chart.defaults.font.size = 11;
  const make = (id, type, options, dataset) => new Chart(byId(id), {
    type, options, data: { labels: [], datasets: [{ data: [], ...dataset }] },
  });

  const temp = cartesian("°C");
  temp.scales.y.suggestedMin = 25;
  temp.scales.y.suggestedMax = 30;
  temp.plugins.tooltip.callbacks.title = ([item]) => fullMonth(item.chart.data.monthKeys[item.dataIndex]);
  const month = cartesian("mm");
  month.scales.y.beginAtZero = true;
  month.plugins.tooltip.callbacks.title = temp.plugins.tooltip.callbacks.title;
  for (const options of [temp, month]) {
    options.scales.x.beforeBuildTicks = (scale) => {
      scale.options.ticks.maxTicksLimit = Math.max(3, Math.min(9, Math.floor(scale.width / 52)));
    };
  }
  const year = cartesian("mm");
  year.scales.y.beginAtZero = true;

  const share = baseOptions();
  share.cutout = "72%";
  share.layout = { padding: 4 };
  share.plugins.tooltip.callbacks = {
    label: ({ label, raw, dataset }) => {
      const total = dataset.data.reduce((sum, value) => sum + value, 0);
      return `${label} · ${format(raw)} hari (${format(100 * raw / total, 1)}%)`;
    },
  };

  const relationship = cartesian("mm");
  relationship.interaction = { mode: "nearest", intersect: true };
  relationship.scales.x.title = { display: true, text: "Suhu rata-rata harian (°C)", color: color.text };
  relationship.scales.x.ticks.callback = (value) => format(value, Number.isInteger(value) ? 0 : 1);
  relationship.scales.y.beginAtZero = true;
  relationship.plugins.tooltip.callbacks = {
    title: ([item]) => fullDate(item.raw.date),
    label: ({ parsed }) => `${format(parsed.x, 1)} °C · ${format(parsed.y, 1)} mm`,
  };

  const bars = { backgroundColor: color.blue, hoverBackgroundColor: color.deepBlue, borderRadius: 6, maxBarThickness: 46 };
  return {
    temperature: make("temperature", "line", temp, {
      borderColor: color.amber, backgroundColor: "rgba(194, 125, 81, .11)",
      borderWidth: 2, pointRadius: 1.8, pointHoverRadius: 5, pointBackgroundColor: color.amber,
      fill: "start", tension: 0,
    }),
    monthly: make("monthly-rain", "bar", month, bars),
    share: make("rainy-share", "doughnut", share, { backgroundColor: [color.purple, color.palePurple], borderWidth: 0, borderRadius: 3, hoverOffset: 5 }),
    relationship: make("relationship", "scatter", relationship, { backgroundColor: "rgba(62, 89, 164, .36)", pointRadius: 2.5, pointHoverRadius: 5, pointHitRadius: 5 }),
    yearly: make("yearly-rain", "bar", year, bars),
  };
}

function updateChart(chart, labels, data, monthKeys = []) {
  chart.data.labels = labels;
  chart.data.monthKeys = monthKeys;
  chart.data.datasets[0].data = data;
  chart.options.animation = reduceMotion.matches ? false : { duration: 430, easing: "easeOutQuart" };
  chart.update();
}

function updateTable(months) {
  const rows = months.map((item) => {
    const row = document.createElement("tr");
    const values = [fullMonth(item.key), format(item.temp, 1), format(item.rain, 1), format(item.rainy), format(item.days)];
    for (const value of values) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.append(cell);
    }
    return row;
  });
  byId("monthly-table").replaceChildren(...rows);
}

function updateDashboard(daily, threshold, charts) {
  const year = byId("year").value;
  const month = byId("month").value;
  const rowsForMonth = daily.filter((row) => !month || row.month === month);
  const rows = rowsForMonth.filter((row) => !year || row.year === year);
  const monthText = month ? monthName(month) : "Semua bulan";
  const rainTotal = totalRain(rows);
  const rainyRows = rows.filter((row) => row.rain >= threshold);
  const rainy = rainyRows.length;
  const percent = 100 * rainy / rows.length;
  const months = [...groupBy(rows, "yearMonth")].map(([key, records]) => ({
    key, temp: meanTemperature(records), rain: totalRain(records),
    rainy: records.filter((row) => row.rain >= threshold).length, days: records.length,
  }));
  const annual = [...groupBy(rowsForMonth, "year")].map(([key, records]) => ({ key, rain: totalRain(records) }));
  const wettest = months.reduce((a, b) => b.rain > a.rain ? b : a);
  const coolest = months.reduce((a, b) => b.temp < a.temp ? b : a);
  const warmest = months.reduce((a, b) => b.temp > a.temp ? b : a);
  const wettestYear = annual.reduce((a, b) => b.rain > a.rain ? b : a);
  const wettestDay = rows.reduce((a, b) => b.rain > a.rain ? b : a);
  const warmestDay = rows.reduce((a, b) => b.temp > a.temp ? b : a);
  const zeroRainDays = rows.filter((row) => row.rain === 0).length;
  const coefficient = pearson(rows);

  byId("selection-status").textContent = `${monthText} · ${year || "2021–2025"} · ${format(rows.length)} hari`;
  byId("reset").disabled = !year && !month;
  animateNumber("kpi-temp", meanTemperature(rows), " °C", 1);
  animateNumber("kpi-rain", rainTotal, " mm", 1);
  animateNumber("kpi-rainy", percent, "%", 1);
  animateNumber("kpi-days", rows.length, "", 0);
  byId("kpi-rainy-note").textContent = `${format(rainy)} hari dengan ≥ ${format(threshold)} mm`;
  byId("highlight-wettest").textContent = `${format(wettestDay.rain, 1)} mm`;
  byId("highlight-wettest-date").textContent = wettestDay.rain > 0 ? fullDate(wettestDay.date) : "Semua hari dalam pilihan";
  byId("highlight-warmest").textContent = `${format(warmestDay.temp, 1)} °C`;
  byId("highlight-warmest-date").textContent = fullDate(warmestDay.date);
  byId("highlight-dry").textContent = `${format(zeroRainDays)} hari`;
  byId("donut-percent").textContent = `${format(percent, 1)}%`;
  byId("correlation").textContent = coefficient === null ? "r tidak terdefinisi" : `r = ${format(coefficient, 2)}`;
  byId("temperature-summary").textContent = months.length === 1
    ? `Rerata ${fullMonth(warmest.key)} sebesar ${format(warmest.temp, 1)} °C.`
    : `Terendah ${fullMonth(coolest.key)} (${format(coolest.temp, 1)} °C) dan tertinggi ${fullMonth(warmest.key)} (${format(warmest.temp, 1)} °C).`;
  byId("monthly-rain-summary").textContent = `${months.length === 1 ? "Total" : "Puncak"} ${fullMonth(wettest.key)} sebesar ${format(wettest.rain, 1)} mm.`;
  byId("rainy-summary").textContent = `${format(rainy)} hari hujan dan ${format(rows.length - rainy)} hari di bawah ambang.`;
  byId("relationship-summary").textContent = coefficient === null
    ? `${format(rows.length)} pasangan harian. Korelasi tidak terdefinisi jika salah satu variabel konstan.`
    : `${format(rows.length)} pasangan harian dengan korelasi Pearson ${format(coefficient, 2)}.`;
  byId("yearly-description").textContent = `${month ? `Total ${monthText} tiap tahun` : "Total 12 bulan tiap tahun"}${year ? ` · ${year} disorot` : ""}`;
  byId("yearly-rain-summary").textContent = `Curah hujan tertinggi pada ${wettestYear.key}, sebesar ${format(wettestYear.rain, 1)} mm.`;
  setInsight("pattern", rainPattern({ year, month, rows, annual, wettest, rainTotal }));
  setInsight("frequency", rainFrequency(rainy, rows.length, threshold));
  setInsight("temperature", temperatureInsight(rows, rainyRows, threshold, coefficient));
  byId("insight").hidden = false;
  updateTable(months);

  if (!charts) return;
  const monthKeys = months.map((item) => item.key);
  const labels = monthKeys.map(shortMonth);
  updateChart(charts.temperature, labels, months.map((item) => item.temp), monthKeys);
  updateChart(charts.monthly, labels, months.map((item) => item.rain), monthKeys);
  updateChart(charts.share, ["Hari hujan", "Di bawah ambang"], [rainy, rows.length - rainy]);
  updateChart(charts.relationship, [], rows.map((row) => ({ x: row.temp, y: row.rain, date: row.date })));
  charts.yearly.data.datasets[0].backgroundColor = annual.map((item) => item.key === (year || wettestYear.key) ? color.deepBlue : color.paleBlue);
  updateChart(charts.yearly, annual.map((item) => item.key), annual.map((item) => item.rain));
}

async function loadChartLibrary() {
  if (!window.Chart) {
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "vendor/chart.umd.js";
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
  }
  return window.Chart;
}

async function init() {
  const response = await fetch("data/weather.json");
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload = await response.json();
  const threshold = payload.source.rainy_day_threshold_mm;
  const daily = payload.daily.map(([date, temp, rain]) => ({ date, temp, rain, year: date.slice(0, 4), month: date.slice(5, 7), yearMonth: date.slice(0, 7) }));
  if (!daily.length || !Number.isFinite(threshold)) throw new Error("Data harian atau ambang hari hujan tidak valid");

  let charts;
  try {
    charts = createCharts(await loadChartLibrary());
  } catch (error) {
    console.error(error);
    byId("load-error").textContent = "Grafik gagal dimuat. Ikhtisar dan tabel tetap tersedia.";
    byId("load-error").hidden = false;
    document.querySelectorAll(".plot").forEach((plot) => { plot.hidden = true; });
  }

  const year = byId("year");
  const month = byId("month");
  for (const value of new Set(daily.map((row) => row.year))) year.add(new Option(value, value));
  monthNames.forEach((name, index) => month.add(new Option(name, String(index + 1).padStart(2, "0"))));
  year.disabled = false;
  month.disabled = false;
  const render = () => updateDashboard(daily, threshold, charts);
  byId("filters").addEventListener("change", render);
  byId("filters").addEventListener("submit", (event) => event.preventDefault());
  byId("filters").addEventListener("reset", (event) => {
    event.preventDefault();
    year.value = "";
    month.value = "";
    render();
  });
  render();
  if (window.location.hash === "#insight") byId("insight").scrollIntoView({ behavior: "instant" });
}

init().catch((error) => {
  console.error(error);
  byId("selection-status").textContent = "Data belum tersedia";
  byId("load-error").textContent = "Data cuaca gagal dimuat. Buka dashboard melalui server HTTP dan muat ulang halaman.";
  byId("load-error").hidden = false;
});
