import { CalendarOutlined } from '@ant-design/icons';
import { useRequest } from 'ahooks';
import dayjs from 'dayjs';
import { LoadError } from '@/components/LoadError';
import { Loading } from '@/components/Loading';
import { PageHeader } from '@/components/PageHeader';
import { can, type User, useWorkspace } from '@/store';
import { QuickAccess } from './components/QuickAccess';
import { RecentVisits } from './components/RecentVisits';
import { TodoList } from './components/TodoList';
import { Welcome } from './components/Welcome';
import { WorkActivity } from './components/WorkActivity';
import styles from './index.module.css';
import { getWorkbench } from './services';

function WorkbenchContent({ user }: { user: User }) {
  const { data, error, loading, refresh } = useRequest(() => getWorkbench());
  const week = ['日', '一', '二', '三', '四', '五', '六'][dayjs().day()];
  return (
    <>
      <PageHeader title="工作台" subtitle="聚合与你相关的任务、应用与动态。">
        <span className={styles.date}>
          <CalendarOutlined /> {dayjs().format('YYYY.MM.DD')} · 星期{week}
        </span>
      </PageHeader>
      {error ? (
        <LoadError error={error} retry={refresh} />
      ) : !data && loading ? (
        <Loading />
      ) : (
        data && (
          <div className={styles.stack}>
            <Welcome name={user.name} avatar={user.avatar} todos={data.todos} />
            <QuickAccess user={user} selected={data.shortcuts} onChanged={refresh} />
            <section className={styles.columns}>
              <TodoList userId={user.id} todos={data.todos} onChanged={refresh} />
              <RecentVisits user={user} />
            </section>
            {can(user, 'activity.read') && can(user, 'menu.activity') && <WorkActivity />}
          </div>
        )
      )}
    </>
  );
}
export default function Workbench() {
  const user = useWorkspace((state) => state.user);
  return user ? <WorkbenchContent key={user.id} user={user} /> : null;
}
