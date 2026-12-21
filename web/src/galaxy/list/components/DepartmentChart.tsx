import { BarChartOutlined } from '@ant-design/icons';
import { Button, Empty, Tag, theme } from 'antd';
import { Chart, type EChartsOption } from '@/components/Chart';
import { Panel } from '@/components/Panel';
import type { Department } from '@/organization/types';
import type { Project } from '../../../projects/types';
import styles from '../list.module.css';

type Props = {
  departments: Department[];
  matches: Project[];
  selected: number | undefined;
  onSelect: (team: number | undefined) => void;
};

export function DepartmentChart({ departments, matches, selected, onSelect }: Props) {
  const { token } = theme.useToken();
  const counts = new Map<number, number>();
  for (const p of matches) counts.set(p.departmentId, (counts.get(p.departmentId) ?? 0) + 1);
  const entries = departments
    .map((d) => ({
      ...d,
      label:
        departments.filter((other) => other.name === d.name).length > 1
          ? `${d.name} · ${d.id}`
          : d.name,
      count: counts.get(d.id) ?? 0,
    }))
    .sort((a, b) => b.count - a.count);
  const selectedName = entries.find((d) => d.id === selected)?.label;
  const option: EChartsOption = {
    animationDuration: 180,
    grid: { left: 96, right: 36, top: 7, bottom: 14 },
    xAxis: { type: 'value', minInterval: 1, splitLine: { show: false }, show: false },
    yAxis: {
      type: 'category',
      inverse: true,
      data: entries.map((entry) => entry.label),
      axisTick: { show: false },
      axisLine: { show: false },
      axisLabel: { color: token.colorTextSecondary, width: 89, overflow: 'truncate' },
      triggerEvent: true,
    },
    tooltip: { trigger: 'item', renderMode: 'richText', confine: true },
    series: {
      type: 'bar',
      name: '项目数',
      barWidth: 12,
      cursor: 'pointer',
      showBackground: true,
      backgroundStyle: { color: token.colorFillQuaternary, borderRadius: 6 },
      label: { show: true, position: 'right', color: token.colorText, fontWeight: 600 },
      data: entries.map(({ id, label, count }) => ({
        name: label,
        value: count,
        itemStyle: {
          color: !selected || selected === id ? token.colorPrimary : token.colorPrimaryBorder,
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
          <Tag color={token.colorPrimary} variant="filled">
            {matches.length} 个项目
          </Tag>
        )
      }
    >
      <p className={styles.chartHint}>
        按搜索和状态统计，不受分页影响。点击柱条筛选部门。
        {selected && <span>当前：{selectedName}</span>}
      </p>
      {matches.length ? (
        <Chart
          ariaLabel={`各部门项目数量：${entries.map(({ label, count }) => `${label} ${count} 项`).join('，')}`}
          height={Math.max(88, Math.min(220, 20 + entries.length * 30))}
          option={option}
          onClick={(event) => {
            const team =
              event.componentType === 'series'
                ? event.name
                : event.componentType === 'yAxis'
                  ? event.value
                  : undefined;
            const entry = entries.find((d) => d.label === team);
            if (entry) onSelect(selected === entry.id ? undefined : entry.id);
          }}
        />
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无匹配的项目" />
      )}
    </Panel>
  );
}
