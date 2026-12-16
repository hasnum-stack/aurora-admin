import type { BarSeriesOption } from 'echarts/charts';
import type { GridComponentOption, TooltipComponentOption } from 'echarts/components';
import type { ComposeOption, ECElementEvent, EChartsType } from 'echarts/core';

export type EChartsOption = ComposeOption<
  BarSeriesOption | GridComponentOption | TooltipComponentOption
>;
export type ChartInstance = EChartsType;
export type ChartClickEvent = ECElementEvent;

export type ChartConfig = {
  option: EChartsOption;
  theme?: string;
  onClick?: (event: ChartClickEvent) => void;
  onReady?: (chart: ChartInstance) => void;
};

export type ChartProps = ChartConfig & {
  height?: number | string;
  className?: string;
  ariaLabel: string;
};
