import { useRequest } from 'ahooks';
import { ConfigProvider, Timeline } from 'antd';
import { LoadError, Loading, PageHeader, Panel, Person } from '@/components/Shared';
import { isMock } from '@/services/client';
import { getActivity } from './service';

const avatarSize = 32;

export default function Activity() {
  const { data, loading, error, refresh } = useRequest(getActivity);
  if (error) return <LoadError error={error} retry={refresh} />;
  return (
    <>
      <PageHeader
        title="动态记录"
        subtitle={isMock ? '近期团队动态，内容为模拟记录。' : '近期团队动态。'}
      />
      <Panel title="近期活动">
        {loading ? (
          <Loading />
        ) : (
          <ConfigProvider
            theme={{
              // Timeline treats its last item as the active Step; reserve the same space for both.
              components: {
                Timeline: { dotSize: avatarSize },
                Steps: { dotCurrentSize: avatarSize },
              },
            }}
          >
            <Timeline
              style={{ paddingInlineStart: 18, paddingTop: 16 }}
              items={data?.map((item) => ({
                icon: <Person name={item.name} color={item.color} size={avatarSize} />,
                content: (
                  <div style={{ marginInlineStart: 15, paddingBottom: 18 }}>
                    <strong>{item.name}</strong> {item.action}
                    <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                      {item.time}
                    </div>
                  </div>
                ),
              }))}
            />
          </ConfigProvider>
        )}
      </Panel>
    </>
  );
}
