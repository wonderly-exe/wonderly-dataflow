/** ECharts draws on a canvas, so it needs resolved values and not CSS variables. */
export const CHART = {
  ink: '#e9eefc',
  soft: '#b4c0de',
  mute: '#8593b8',
  line: '#1c2743',
  axis: '#33426a',
  surface: '#121b33',
  series: '#38a3dc',
  previous: '#64739b',
  amber: '#ffcf8a',
}

export const baseChart = {
  animationDuration: 350,
  textStyle: { fontFamily: "'Mona Sans Variable', system-ui, sans-serif", color: CHART.soft },
  grid: { left: 8, right: 32, top: 16, bottom: 4, outerBoundsMode: 'same', outerBoundsContain: 'axisLabel' },
  aria: { enabled: true },
}

export const tooltip = {
  backgroundColor: CHART.surface,
  borderColor: CHART.axis,
  textStyle: { color: CHART.ink, fontSize: 13 },
  confine: true,
}

export const valueAxis = {
  type: 'value',
  splitNumber: 4,
  axisLabel: { color: CHART.mute, fontSize: 12 },
  splitLine: { lineStyle: { color: CHART.line } },
}

export const categoryAxis = {
  type: 'category',
  axisLabel: { color: CHART.mute, fontSize: 12, hideOverlap: true },
  axisLine: { lineStyle: { color: CHART.axis } },
  axisTick: { show: false },
}
