import { useEffect, useLayoutEffect, useRef } from 'react';
import { initChart } from '../echarts';
import type { ChartClickEvent, ChartConfig, ChartInstance, EChartsOption } from '../types';
import { equalOption } from './equalOption';

export function useECharts({ option, theme, onClick, onReady }: ChartConfig) {
  const containerRef = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<ChartInstance | null>(null);
  const latest = useRef({ option, onClick, onReady });
  const syncRef = useRef<((next: EChartsOption) => void) | null>(null);

  useLayoutEffect(() => {
    latest.current = { option, onClick, onReady };
  }, [option, onClick, onReady]);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    let previous: EChartsOption | undefined;
    let chart: ChartInstance | undefined;
    let size = { width: 0, height: 0 };
    let frame = 0;

    function handleClick(event: ChartClickEvent) {
      latest.current.onClick?.(event);
    }

    function sync(next = latest.current.option) {
      if (!element) return;
      const width = element.clientWidth;
      const height = element.clientHeight;
      if (!width || !height) return;

      const first = !chart;
      if (!chart) {
        chart = initChart(element, theme);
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
    observer.observe(element);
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
  }, [theme]);

  useEffect(() => {
    syncRef.current?.(option);
  }, [option]);

  return { containerRef, instanceRef };
}
