import { Avatar } from 'antd';

export function Person({
  name,
  color,
  size = 28,
}: {
  name: string;
  color?: string;
  size?: number;
}) {
  return (
    <Avatar
      size={size}
      style={{ background: color ?? '#68819c', fontWeight: 600, fontSize: size < 32 ? 11 : 14 }}
    >
      {name.slice(0, 1)}
    </Avatar>
  );
}
