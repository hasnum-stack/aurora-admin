import { useECharts } from '../hooks/useECharts';
import type { ChartProps } from '../types';

export function Chart({ className, height = 240, ariaLabel, ...config }: ChartProps) {
  const { containerRef } = useECharts(config);
  return (
    <div
      className={className}
      ref={containerRef}
      role="img"
      aria-label={ariaLabel}
      style={{ width: '100%', minWidth: 0, height }}
    />
  );
}
