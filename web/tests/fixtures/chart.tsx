import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Chart, useECharts } from '@/components/Chart';

const stats = { ready: 0, option: 0, resize: 0, dispose: 0, click: '' };
Object.assign(window, { chartStats: stats });

function Fixture() {
  const [renders, setRenders] = useState(0);
  const [value, setValue] = useState(2);
  const [wide, setWide] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [mounted, setMounted] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setRenders(renders + 1)}>
        Equal option
      </button>
      <button type="button" onClick={() => setValue(value + 1)}>
        Changed option
      </button>
      <button type="button" onClick={() => setWide(!wide)}>
        Resize
      </button>
      <button type="button" onClick={() => setHidden(!hidden)}>
        Visibility
      </button>
      <button type="button" onClick={() => setMounted(!mounted)}>
        Mount toggle
      </button>
      <div style={{ width: wide ? 480 : 280, display: hidden ? 'none' : 'block' }}>
        {mounted && (
          <Chart
            ariaLabel="Chart lifecycle fixture"
            option={{
              animation: false,
              xAxis: { type: 'category', data: ['Design'] },
              yAxis: { type: 'value' },
              series: {
                type: 'bar',
                itemStyle: { color: '#5070dd' },
                label: { show: true },
                data: [value],
              },
            }}
            onClick={(event) => {
              stats.click = `${renders}:${event.name}`;
            }}
            onReady={(chart) => {
              stats.ready++;
              chart.setOption = new Proxy(chart.setOption, {
                apply(target, self, args) {
                  stats.option++;
                  return Reflect.apply(target, self, args);
                },
              });
              const resize = chart.resize.bind(chart);
              chart.resize = (...args) => {
                stats.resize++;
                return resize(...args);
              };
              const dispose = chart.dispose.bind(chart);
              chart.dispose = () => {
                stats.dispose++;
                dispose();
              };
            }}
          />
        )}
      </div>
    </>
  );
}

// This component stays mounted while its container attaches, detaches and is replaced.
const delayedStats = { ready: 0, dispose: 0 };
Object.assign(window, { delayedChartStats: delayedStats });

function Delayed() {
  const [host, setHost] = useState(0);
  const { containerRef } = useECharts({
    option: {
      animation: false,
      xAxis: { type: 'category', data: ['Delayed'] },
      yAxis: { type: 'value' },
      series: { type: 'bar', label: { show: true }, data: [host * 10] },
    },
    onReady: (chart) => {
      delayedStats.ready++;
      const dispose = chart.dispose.bind(chart);
      chart.dispose = () => {
        delayedStats.dispose++;
        dispose();
      };
    },
  });
  return (
    <>
      <button type="button" onClick={() => setHost(host + 1)}>
        Attach or replace container
      </button>
      <button type="button" onClick={() => setHost(0)}>
        Detach container
      </button>
      {host ? (
        <div
          key={host}
          data-host={host}
          ref={containerRef}
          role="img"
          aria-label="Delayed chart fixture"
          style={{ width: 280, height: 240 }}
        />
      ) : (
        <span>Loading chart container</span>
      )}
    </>
  );
}

const mount = document.getElementById('root');
if (!mount) throw new Error('Missing fixture root');
createRoot(mount).render(
  <StrictMode>
    <Fixture />
    <Delayed />
  </StrictMode>,
);
