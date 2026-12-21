import { useRequest } from 'ahooks';
import { Segmented, theme } from 'antd';
import { useState } from 'react';
import { LoadError } from '@/components/LoadError';
import { Loading } from '@/components/Loading';
import { Panel } from '@/components/Panel';
import { isMock } from '@/services/client';
import styles from '../dashboard.module.css';
import { getTrend } from '../services';
import type { TrendPoint } from '../types';

const x = (i: number) => 43 + i * 92;

function Plot({ data }: { data: TrendPoint[] }) {
  const [active, setActive] = useState<TrendPoint>();
  const { token } = theme.useToken();
  const unit = isMock ? '任务' : '项目';
  const peak = Math.max(0, ...data.flatMap(({ created, completed }) => [created, completed]));
  const ceiling = isMock ? 100 : Math.max(4, Math.ceil(peak / 4) * 4);
  const y = (n: number) => 184 - (n / ceiling) * 156;
  const line = (key: 'created' | 'completed') =>
    data.map((p, i) => `${x(i)},${y(p[key])}`).join(' ');
  const index = active ? data.indexOf(active) : -1;
  return (
    <>
      <div className={styles.legend}>
        <span>
          <i style={{ background: token.colorPrimary }} />
          新增{unit}
        </span>
        <span>
          <i style={{ background: '#37b497' }} />
          完成{unit}
        </span>
        <small>{isMock && '模拟数据 · '}单位：项</small>
      </div>
      <svg
        className={styles.plot}
        viewBox="0 0 634 216"
        aria-label={`新增和完成${unit}趋势`}
        onMouseLeave={() => setActive(undefined)}
      >
        <title>{unit}趋势折线图</title>
        <defs>
          <linearGradient id="line-fill" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor={token.colorPrimary} stopOpacity=".22" />
            <stop offset="1" stopColor={token.colorPrimary} stopOpacity=".015" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3, 4]
          .map((i) => (i / 4) * ceiling)
          .map((v) => (
            <g key={v}>
              <text x="27" y={y(v) + 4} textAnchor="end">
                {v}
              </text>
              <line x1="39" x2="615" y1={y(v)} y2={y(v)} stroke="#dee5ef" strokeDasharray="4 4" />
            </g>
          ))}
        <polygon points={`43,184 ${line('created')} 595,184`} fill="url(#line-fill)" />
        <polyline
          points={line('completed')}
          fill="none"
          stroke="#37b497"
          strokeWidth="2.7"
          strokeLinejoin="round"
        />
        <polyline
          points={line('created')}
          fill="none"
          stroke={token.colorPrimary}
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
        {data.map((p, i) => (
          <g key={p.date}>
            <text x={x(i)} y="208" textAnchor="middle">
              {p.date}
            </text>
            <circle
              cx={x(i)}
              cy={y(p.created)}
              r={p === active ? 5 : 3.7}
              fill="white"
              stroke={token.colorPrimary}
              strokeWidth="2.4"
            />
            <circle
              cx={x(i)}
              cy={y(p.completed)}
              r="3.7"
              fill="white"
              stroke="#37b497"
              strokeWidth="2.4"
            />
            <rect
              x={x(i) - 45}
              y="10"
              width="90"
              height="180"
              fill="transparent"
              onPointerEnter={() => setActive(p)}
            >
              <title>
                {p.date} 新增 {p.created}，完成 {p.completed}
              </title>
            </rect>
          </g>
        ))}
        {active && index >= 0 && (
          <g pointerEvents="none">
            <line
              x1={x(index)}
              x2={x(index)}
              y1="15"
              y2="184"
              stroke="#a0aecf"
              strokeDasharray="4 4"
            />
            <g
              transform={`translate(${Math.min(x(index) + 8, 480)} ${Math.max(1, y(active.created) - 48)})`}
            >
              <rect width="145" height="43" fill="#192943" rx="8" />
              <text x="12" y="17" fill="#fff">
                {active.date}
              </text>
              <text x="12" y="34" fill="#fff">
                新增 {active.created} / 完成 {active.completed}
              </text>
            </g>
          </g>
        )}
      </svg>
    </>
  );
}
export function TrendChart() {
  const [days, setDays] = useState(7);
  const { data, error, refresh } = useRequest(() => getTrend(days), { refreshDeps: [days] });
  return (
    <Panel
      title={isMock ? '任务趋势' : '项目趋势'}
      extra={
        <Segmented<number>
          size="small"
          value={days}
          onChange={setDays}
          options={[
            { value: 7, label: '近 7 天' },
            { value: 30, label: '近 30 天' },
          ]}
        />
      }
    >
      {error ? (
        <LoadError error={error} retry={refresh} />
      ) : data ? (
        <Plot data={data} />
      ) : (
        <Loading />
      )}
    </Panel>
  );
}
