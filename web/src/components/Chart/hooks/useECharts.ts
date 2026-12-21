import { type RefCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ChartClickEvent, ChartConfig, ChartInstance, EChartsOption } from '../types';
import { initChart } from '../utils/echarts';
import { equalOption } from '../utils/equalOption';

export function useECharts({ option, theme, onClick, onReady }: ChartConfig) {
  // Keep the chart tied to the actual DOM node, even when the caller remains mounted.
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const containerRef: RefCallback<HTMLDivElement> = setElement;
  const instanceRef = useRef<ChartInstance | null>(null);
  const latest = useRef({ option, onClick, onReady });
  const syncRef = useRef<((next: EChartsOption) => void) | null>(null);

  useLayoutEffect(() => {
    latest.current = { option, onClick, onReady };
  }, [option, onClick, onReady]);

  useEffect(() => {
    if (!element) return;
    const node = element;

    let previous: EChartsOption | undefined;
    let chart: ChartInstance | undefined;
    let size = { width: 0, height: 0 };
    let frame = 0;

    function handleClick(event: ChartClickEvent) {
      latest.current.onClick?.(event);
    }

    function sync(next = latest.current.option) {
      const width = node.clientWidth;
      const height = node.clientHeight;
      if (!width || !height) return;

      const first = !chart;
      if (!chart) {
        chart = initChart(node, theme);
        instanceRef.current = chart;
        chart.on('click', handleClick);
      } else if (size.width !== width || size.height !== height) {
        chart.resize({ width, height });
      }
      size = { width, height };

      if (!equalOption(previous, next)) {
        // The prop is a complete description, so removed series don't linger.
        chart.setOption(next, { notMerge: true });
        previous = next;
      }
      if (first) latest.current.onReady?.(chart);
    }

    syncRef.current = sync;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => sync());
    });
    observer.observe(node);
    function cleanup() {
      observer.disconnect();
      cancelAnimationFrame(frame);
      chart?.off('click', handleClick);
      chart?.dispose();
      instanceRef.current = null;
      syncRef.current = null;
    }
    try {
      sync();
    } catch (error) {
      cleanup();
      throw error;
    }
    return cleanup;
  }, [element, theme]);

  useEffect(() => {
    syncRef.current?.(option);
  }, [option]);

  return { containerRef, instanceRef };
}
