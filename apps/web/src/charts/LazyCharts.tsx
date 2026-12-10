import { lazy } from 'react';

export const LazyBarChart = lazy(() =>
  import('./BarAndRankingCharts').then((m) => ({ default: m.BarChart })),
);
export const LazyStackedColumnChart = lazy(() =>
  import('./BarAndRankingCharts').then((m) => ({ default: m.StackedColumnChart })),
);
export const LazyHorizontalRankingChart = lazy(() =>
  import('./BarAndRankingCharts').then((m) => ({ default: m.HorizontalRankingChart })),
);
export const LazyDonutPieChart = lazy(() =>
  import('./RadialAndTrendCharts').then((m) => ({ default: m.DonutPieChart })),
);
export const LazyLineChart = lazy(() =>
  import('./RadialAndTrendCharts').then((m) => ({ default: m.LineChart })),
);
export const LazyAreaGradientChart = lazy(() =>
  import('./RadialAndTrendCharts').then((m) => ({ default: m.AreaGradientChart })),
);
export const LazyGoalGaugeChart = lazy(() =>
  import('./RadialAndTrendCharts').then((m) => ({ default: m.GoalGaugeChart })),
);
