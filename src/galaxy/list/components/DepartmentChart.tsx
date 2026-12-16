import { BarChartOutlined } from '@ant-design/icons';
import { Button, Empty, Tag } from 'antd';
import { Chart, type EChartsOption } from '@/components/Chart';
import { Panel } from '@/components/Shared';
import styles from '../list.module.css';
import type { Project } from '../types';

type Props = {
  departments: string[];
  matches: Project[];
  selected: string | undefined;
  onSelect: (team: string | undefined) => void;
};

export function DepartmentChart({ departments, matches, selected, onSelect }: Props) {
  const counts = new Map(departments.map((team) => [team, 0]));
  for (const { team } of matches) counts.set(team, (counts.get(team) ?? 0) + 1);
  const entries = [...counts].sort((a, b) => b[1] - a[1]);
  const option: EChartsOption = {
    animationDuration: 180,
    grid: { left: 96, right: 36, top: 7, bottom: 14 },
    xAxis: { type: 'value', minInterval: 1, splitLine: { show: false }, show: false },
    yAxis: {
      type: 'category',
      inverse: true,
      data: entries.map(([team]) => team),
      axisTick: { show: false },
      axisLine: { show: false },
      axisLabel: { color: '#51617a', width: 89, overflow: 'truncate' },
      triggerEvent: true,
    },
    tooltip: { trigger: 'item', renderMode: 'richText', confine: true },
    series: {
      type: 'bar',
      name: '项目数',
      barWidth: 12,
      cursor: 'pointer',
      showBackground: true,
      backgroundStyle: { color: '#eff3fb', borderRadius: 6 },
      label: { show: true, position: 'right', color: '#405171', fontWeight: 600 },
      data: entries.map(([name, value]) => ({
        name,
        value,
        itemStyle: {
          color: !selected || selected === name ? '#4568f2' : '#b8c7f3',
          borderRadius: 6,
        },
      })),
    },
  };
  return (
    <Panel
      title={
        <span className={styles.chartTitle}>
          <BarChartOutlined /> 部门项目分布
        </span>
      }
      extra={
        selected ? (
          <Button type="link" size="small" onClick={() => onSelect(undefined)}>
            清除部门筛选
          </Button>
        ) : (
          <Tag color="blue" variant="filled">
            {matches.length} 个项目
          </Tag>
        )
      }
    >
      <p className={styles.chartHint}>
        按搜索和状态统计，不受分页影响。点击柱条筛选部门。
        {selected && <span>当前：{selected}</span>}
      </p>
      {matches.length ? (
        <Chart
          ariaLabel={`各部门项目数量：${entries.map(([team, count]) => `${team} ${count} 项`).join('，')}`}
          height={Math.max(88, Math.min(220, 20 + entries.length * 30))}
          option={option}
          onClick={(event) => {
            const team =
              event.componentType === 'series'
                ? event.name
                : event.componentType === 'yAxis'
                  ? event.value
                  : undefined;
            if (typeof team === 'string' && counts.has(team))
              onSelect(selected === team ? undefined : team);
          }}
        />
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无匹配的项目" />
      )}
    </Panel>
  );
}
