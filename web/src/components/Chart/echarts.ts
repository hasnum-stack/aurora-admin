import { BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import { init, use } from 'echarts/core';
import { SVGRenderer } from 'echarts/renderers';

// Add each new series and its components here, rather than importing all of ECharts.
use([BarChart, GridComponent, TooltipComponent, SVGRenderer]);

export function initChart(element: HTMLDivElement, theme?: string) {
  return init(element, theme, { renderer: 'svg' });
}
