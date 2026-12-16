export type Status = '进行中' | '已完成' | '待启动' | '已暂停';
export type Project = { id: string; name: string; code: string; owner: string; team: string; progress: number; status: Status; deadline: string; color: string };
export const initialProjects: Project[] = [
  { id:'1', name:'企业运营平台升级', code:'PRJ-2026-001', owner:'林晓', team:'前端研发', progress:86, status:'进行中', deadline:'2026-12-22', color:'#567af3' },
  { id:'2', name:'智能客服工作台', code:'PRJ-2026-002', owner:'陈宇', team:'产品设计', progress:100, status:'已完成', deadline:'2026-12-16', color:'#36a98a' },
  { id:'3', name:'数据分析看板', code:'PRJ-2026-003', owner:'王可', team:'数据平台', progress:64, status:'进行中', deadline:'2026-12-25', color:'#8c73e6' },
  { id:'4', name:'合同审批流程重构', code:'PRJ-2026-004', owner:'赵宁', team:'业务研发', progress:35, status:'进行中', deadline:'2026-12-28', color:'#e4a04d' },
  { id:'5', name:'客户关系管理系统', code:'PRJ-2026-005', owner:'刘洋', team:'业务研发', progress:0, status:'待启动', deadline:'2027-01-10', color:'#71839b' },
  { id:'6', name:'移动端体验优化', code:'PRJ-2026-006', owner:'许佳', team:'产品设计', progress:52, status:'已暂停', deadline:'2026-12-30', color:'#ec7896' },
  { id:'7', name:'部署自动化', code:'PRJ-2026-007', owner:'陈宇', team:'前端研发', progress:100, status:'已完成', deadline:'2026-12-13', color:'#36a98a' },
  { id:'8', name:'权限中心重构', code:'PRJ-2026-008', owner:'林晓', team:'前端研发', progress:45, status:'进行中', deadline:'2027-01-05', color:'#567af3' },
];
export const people = [
  {name:'林晓',role:'技术负责人', team:'前端研发',color:'#5b77ec',email:'lin.xiao@example.com',status:'在线'},
  {name:'陈宇',role:'产品经理',team:'产品设计',color:'#36a98a',email:'chen.yu@example.com',status:'在线'},
  {name:'王可',role:'数据工程师',team:'数据平台',color:'#8c73e6',email:'wang.ke@example.com',status:'离线'},
  {name:'赵宁',role:'软件工程师',team:'业务研发',color:'#e4a04d',email:'zhao.ning@example.com',status:'在线'},
  {name:'刘洋',role:'软件工程师',team:'业务研发',color:'#71839b',email:'liu.yang@example.com',status:'离线'},
  {name:'许佳',role:'体验设计师',team:'产品设计',color:'#ec7896',email:'xu.jia@example.com',status:'在线'},
];
export const activity = [
 {name:'林晓',action:'完成了企业运营平台的代码审查',time:'12 分钟前',color:'#567af3'},
 {name:'陈宇',action:'将智能客服工作台标记为已完成',time:'38 分钟前',color:'#36a98a'},
 {name:'王可',action:'更新了数据分析看板的里程碑',time:'1 小时前',color:'#8c73e6'},
 {name:'赵宁',action:'创建了新的合同审批任务',time:'2 小时前',color:'#e4a04d'},
];
