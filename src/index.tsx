import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { App as AntApp, Avatar, Badge, Button, Card, ConfigProvider, Divider, Drawer, Dropdown, Form, Input, InputNumber, Layout, Menu, Modal, Pagination, Progress, Segmented, Select, Space, Switch, Table, Tag, Tooltip } from 'antd';
import type { TableColumnsType } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { AppstoreOutlined, AuditOutlined, BellOutlined, CalendarOutlined, CheckCircleOutlined, CloudDownloadOutlined, DashboardOutlined, DownOutlined, EllipsisOutlined, FolderOpenOutlined, GlobalOutlined, LineChartOutlined, MenuFoldOutlined, MenuUnfoldOutlined, PlusOutlined, ReloadOutlined, SearchOutlined, SettingOutlined, TeamOutlined, UserOutlined, RiseOutlined, FallOutlined, RightOutlined, ClockCircleOutlined, LogoutOutlined, MenuOutlined } from '@ant-design/icons';
import { initialProjects, people, activity, type Project, type Status } from './mock';
import 'antd/dist/reset.css';
import './styles.css';

const statuses: Status[] = ['进行中','已完成','待启动','已暂停'];
const statusColor: Record<Status,string> = { '进行中':'processing','已完成':'success','待启动':'default','已暂停':'warning' };
type Page = 'dashboard'|'projects'|'team'|'activity'|'settings';
const pages: Record<Page,string> = { dashboard:'运营概览', projects:'项目管理',team:'团队成员',activity:'动态记录',settings:'系统设置' };
const menuItems = [
  {type:'group' as const,label:'工作空间',children:[
    {key:'dashboard',icon:<DashboardOutlined/>,label:'运营概览'},
    {key:'projects',icon:<FolderOpenOutlined/>,label:'项目管理'},
    {key:'team',icon:<TeamOutlined/>,label:'团队成员'},
    {key:'activity',icon:<AuditOutlined/>,label:'动态记录'},
  ]},
  {type:'group' as const,label:'系统',children:[{key:'settings',icon:<SettingOutlined/>,label:'系统设置'}]},
];
const useStoredProjects = () => {
  const [projects,setProjects] = useState<Project[]>(() => { try { const raw=localStorage.getItem('aurora-projects-v1'); return raw?JSON.parse(raw):initialProjects; } catch { return initialProjects; } });
  useEffect(()=>{ try { localStorage.setItem('aurora-projects-v1', JSON.stringify(projects)); } catch {} },[projects]);
  return [projects,setProjects] as const;
};
function StatusTag({status}:{status:Status}) {
  return <Badge status={statusColor[status] as 'processing'|'success'|'default'|'warning'} text={<span className="status-label">{status}</span>}/>;
}
function Person({name,color,size=30}:{name:string;color?:string;size?:number}) {
  return <Avatar size={size} style={{background:color||people.find(p=>p.name===name)?.color||'#68819c',fontWeight:600,fontSize:size<32?11:13}}>{name.slice(0,1)}</Avatar>;
}
function TrendChart(){
  const [range,setRange]=useState<string>('近7天');
  const [hover,setHover]=useState<number|null>(null);
  const labels=range==='近7天'?['12/10','12/11','12/12','12/13','12/14','12/15','12/16']:['11/17','11/22','11/27','12/02','12/07','12/12','12/16'];
  const values=range==='近7天'?[36,54,46,73,60,91,79]:[22,35,46,41,65,76,93];
  const done=range==='近7天'?[19,29,26,42,34,55,49]:[12,28,32,26,47,51,60];
  const x=(i:number)=>51+i*92, y=(v:number)=>182-v*1.50;
  const line=(arr:number[])=>arr.map((v,i)=>`${x(i)},${y(v)}`).join(' ');
  return <Card className="panel chart-card" title={<div><div className="panel-title">项目趋势</div><span className="panel-sub">最近的项目新增与任务完成情况</span></div>} extra={<Segmented options={['近7天','近30天']} value={range} onChange={v=>{setRange(String(v));setHover(null)}}/>}>
    <div className="chart-legend"><span><i className="legend-dot blue"/> 新增任务</span><span><i className="legend-dot mint"/> 完成任务</span></div>
    <svg className="trend-svg" viewBox="0 0 650 216" role="img" aria-label="任务趋势折线图" onMouseLeave={()=>setHover(null)}>
      <defs><linearGradient id="blue-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#416bfa" stopOpacity=".2"/><stop offset="100%" stopColor="#416bfa" stopOpacity=".015"/></linearGradient></defs>
      {[0,25,50,75,100].map(v=><g key={v}><text x="35" y={y(v)+4} textAnchor="end" fill="#98a2b3" fontSize="11">{v}</text><line x1="47" x2="620" y1={y(v)} y2={y(v)} stroke="#e9edf4" strokeDasharray="4 4"/></g>)}
      <polygon points={`${x(0)},182 ${line(values)} ${x(6)},182`} fill="url(#blue-fill)"/>
      <polyline points={line(done)} fill="none" stroke="#44b69b" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round"/>
      <polyline points={line(values)} fill="none" stroke="#416bfa" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"/>
      {labels.map((v,i)=><g key={v}><text x={x(i)} y="204" textAnchor="middle" fill="#98a2b3" fontSize="11">{v}</text><circle cx={x(i)} cy={y(values[i])} r={hover===i?5:3.2} fill="white" stroke="#416bfa" strokeWidth="2"/><circle cx={x(i)} cy={y(done[i])} r="3" fill="white" stroke="#44b69b" strokeWidth="2"/><rect x={x(i)-28} y="16" width="56" height="170" fill="transparent" onMouseEnter={()=>setHover(i)}/></g>)}
      {hover!==null&&<g pointerEvents="none"><line x1={x(hover)} x2={x(hover)} y1="20" y2="182" stroke="#b4c2ea" strokeDasharray="3 4"/><rect x={Math.min(x(hover)+9,530)} y={Math.max(4,y(values[hover])-40)} width="102" height="38" rx="7" fill="#18243c"/><text x={Math.min(x(hover)+20,541)} y={Math.max(4,y(values[hover])-40)+15} fill="#fff" fontSize="11">{labels[hover]}</text><text x={Math.min(x(hover)+20,541)} y={Math.max(4,y(values[hover])-40)+29} fill="#d9e0f1" fontSize="11">{values[hover]} 新增 / {done[hover]} 完成</text></g>}
    </svg>
  </Card>
}
function StatusOverview({projects}:{projects:Project[]}){
 const running = projects.filter(p=>p.status==='进行中').length;
 const done=projects.filter(p=>p.status==='已完成').length;
 const waiting=projects.filter(p=>p.status==='待启动').length;
 const paused=projects.length-running-done-waiting;
 const colors=['#416bfa','#42b7a0','#c3d1ec','#f0b45f'], counts=[running,done,waiting,paused], names=['进行中','已完成','待启动','已暂停'];
 let cumulative=0;
 const stops=counts.map((v,i)=>{const from=cumulative; cumulative+=v/Math.max(projects.length,1)*100; return `${colors[i]} ${from}% ${cumulative}%`}).join(', ');
 return <Card className="panel distribution" title={<div><div className="panel-title">项目状态</div><span className="panel-sub">所有项目的进度分布</span></div>}>
  <div className="donut" style={{background:projects.length?`conic-gradient(${stops})`:'#e8edf7'}}><div><b>{projects.length}</b><span>全部项目</span></div></div>
  <div className="status-grid">{names.map((n,i)=><div key={n}><span><i style={{background:colors[i]}}/>{n}</span><b>{counts[i]}</b></div>)}</div>
 </Card>
}
function App(){
 const [page,setPage]=useState<Page>('dashboard');
 const [collapsed,setCollapsed]=useState(false);
 const [mobileMenu,setMobileMenu]=useState(false);
 const [projects,setProjects]=useStoredProjects();
 const [query,setQuery]=useState('');
 const [filter,setFilter]=useState<Status|'全部'>('全部');
 const [teamFilter,setTeamFilter]=useState('全部');
 const [edit,setEdit]=useState<Project|null>(null);
 const [open,setOpen]=useState(false);
 const [detail,setDetail]=useState<Project|null>(null);
 const [form]=Form.useForm<Pick<Project,'name'|'owner'|'team'|'status'|'progress'|'deadline'>>();
 const [settingForm]=Form.useForm();
 const {message,modal}=AntApp.useApp();
 const go=(p:Page)=>{setPage(p);setMobileMenu(false);setQuery('');setFilter('全部');setTeamFilter('全部');window.scrollTo(0,0)};
 const openEdit=(p?:Project)=>{setEdit(p||null);form.resetFields();form.setFieldsValue(p||{name:'',owner:'林晓',team:'前端研发',status:'待启动',progress:0,deadline:'2026-12-31'});setOpen(true)};
 const save=async()=>{const value=await form.validateFields(); if(edit){setProjects(prev=>prev.map(p=>p.id===edit.id?{...p,...value}:p));message.success('项目已更新')}else{const id=String(Date.now());setProjects(prev=>[{...value,id,code:`PRJ-2026-${id.slice(-4)}`,color:'#416bfa'},...prev]);message.success('项目已创建')}setOpen(false)};
 const remove=(record:Project)=>modal.confirm({title:`删除「${record.name}」？`,content:'仅删除当前本地模拟数据。',okText:'删除',okButtonProps:{danger:true},cancelText:'取消',onOk:()=>{setProjects(p=>p.filter(x=>x.id!==record.id));message.success('已删除')}});
 const exportCsv=()=>{const rows=[['项目','编号','负责人','部门','进度','状态','截止日期'],...filtered.map(p=>[p.name,p.code,p.owner,p.team,p.progress,p.status,p.deadline])];const csv='\ufeff'+rows.map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='aurora-projects.csv';a.click();URL.revokeObjectURL(url);message.success('已导出当前筛选结果')};
 const filtered=projects.filter(p=>(filter==='全部'||p.status===filter)&&(teamFilter==='全部'||p.team===teamFilter)&&(!query||[p.name,p.code,p.owner,p.team].some(s=>s.toLowerCase().includes(query.toLowerCase()))));
 const columns:TableColumnsType<Project>=[
  {title:'项目名称',dataIndex:'name',key:'name',width:245,render:(_,p)=><button className="project-name" onClick={()=>setDetail(p)}><span className="project-icon" style={{background:p.color+'16',color:p.color}}><AppstoreOutlined/></span><span><b>{p.name}</b><small>{p.code}</small></span></button>},
  {title:'负责人',dataIndex:'owner',key:'owner',width:100,render:(n:string)=><Space size={7}><Person name={n} size={26}/>{n}</Space>},
  {title:'状态',dataIndex:'status',key:'status',width:95,render:s=><StatusTag status={s}/>},
  {title:'完成进度',dataIndex:'progress',key:'progress',width:130,render:(pct:number)=><Progress percent={pct} size="small" strokeColor={pct===100?'#36a98a':'#416bfa'} trailColor="#e9edf5" style={{width:110,margin:0}}/>},
  {title:'截止日期',dataIndex:'deadline',key:'deadline',width:112},
  {title:'操作',key:'action',width:100,render:(_,p)=><Space size="small"><Button type="link" size="small" onClick={()=>openEdit(p)}>编辑</Button><Dropdown trigger={['click']} menu={{items:[{key:'view',label:'查看详情',onClick:()=>setDetail(p)},{key:'delete',label:'删除',danger:true,onClick:()=>remove(p)}]}}><Button type="text" size="small" aria-label="更多操作" icon={<EllipsisOutlined/>}/></Dropdown></Space>},
 ];
 const kpis=[
  {label:'项目总数',value:projects.length,change:'12.8%',icon:<AppstoreOutlined/>,color:'blue',up:true,caption:'模拟同比'},
  {label:'进行中',value:projects.filter(p=>p.status==='进行中').length,change:'8.2%',icon:<ClockCircleOutlined/>,color:'amber',up:true,caption:'模拟同比'},
  {label:'已完成',value:projects.filter(p=>p.status==='已完成').length,change:'16.4%',icon:<CheckCircleOutlined/>,color:'mint',up:true,caption:'模拟同比'},
  {label:'团队成员',value:people.length,change:'2.1%',icon:<TeamOutlined/>,color:'purple',up:false,caption:'模拟同比'},
 ];
 const side=<><div className="brand"><div className="brandmark"><i/><i/><i/></div>{!collapsed&&<div><b>AURORA</b><small>OPERATIONS STUDIO</small></div>}</div><div className="workspace-label">{!collapsed&&<><span className="work-avatar"><GlobalOutlined/></span><span><strong>研发工作空间</strong><small>企业版 · Demo</small></span><DownOutlined className="work-down"/></>}</div><Menu mode="inline" selectedKeys={[page]} items={menuItems} onClick={({key})=>go(key as Page)}/><div className="sidebar-footer">{!collapsed&&<div className="system-box"><span className="online-dot"/><div>系统运行正常 <small>所有服务可用</small></div></div>}<button className="collapse" aria-label={collapsed?'展开侧栏':'收起侧栏'} onClick={()=>setCollapsed(c=>!c)}>{collapsed?<MenuUnfoldOutlined/>:<><MenuFoldOutlined/> <span>收起导航</span></>}</button></div></>;
 function projectTable(short=false){return <Card className="panel table-panel" title={<div><div className="panel-title">{short?'近期项目':'项目列表'}</div><span className="panel-sub">{short?'跟踪项目状态及交付进度':`共 ${filtered.length} 条项目记录`}</span></div>} extra={short?<Button type="text" onClick={()=>go('projects')}>全部项目 <RightOutlined/></Button>:null}>
 <div className="table-controls"><Space wrap><Input allowClear prefix={<SearchOutlined style={{color:'#9aa5b5'}}/>} placeholder="搜索项目名称、编号..." value={query} onChange={e=>setQuery(e.target.value)} style={{width:216}}/><Select value={filter} onChange={setFilter} style={{width:112}} options={['全部',...statuses].map(v=>({value:v,label:v==='全部'?'全部状态':v}))}/>{!short&&<Select value={teamFilter} onChange={setTeamFilter} options={['全部','前端研发','产品设计','数据平台','业务研发'].map(v=>({value:v,label:v==='全部'?'全部部门':v}))}/>}</Space><Space><Tooltip title="重置筛选"><Button aria-label="重置筛选" icon={<ReloadOutlined/>} onClick={()=>{setQuery('');setFilter('全部');setTeamFilter('全部')}}/></Tooltip><Button icon={<CloudDownloadOutlined/>} onClick={exportCsv}>导出</Button></Space></div>
 <Table<Project> rowKey="id" columns={columns} dataSource={short?filtered.slice(0,5):filtered} pagination={short?false:{pageSize:6,showSizeChanger:false,showTotal:t=>`共 ${t} 条`}} scroll={{x:790}}/></Card>}
 return <Layout className="app-shell"><Layout.Sider className="sider" width={238} collapsedWidth={76} collapsed={collapsed} theme="light" breakpoint="lg" trigger={null} onBreakpoint={broken=>{if(broken)setCollapsed(false)}}>{side}</Layout.Sider>
 <Drawer className="mobile-drawer" placement="left" open={mobileMenu} onClose={()=>setMobileMenu(false)} width={255} closeIcon={null} styles={{body:{padding:0}}}>{side}</Drawer>
 <Layout className="main-shell"><Layout.Header className="topbar"><div className="breadcrumbs"><Button className="mobile-trigger" type="text" icon={<MenuOutlined/>} onClick={()=>setMobileMenu(true)}/><span>工作空间</span><RightOutlined/><b>{pages[page]}</b></div><div className="header-actions"><Button type="text" icon={<SearchOutlined/>} onClick={()=>go('projects')} className="top-search">搜索项目 <kbd>⌕</kbd></Button><Divider type="vertical"/><Badge count={3} size="small" offset={[-4,4]}><Tooltip title="查看通知"><Button shape="circle" type="text" icon={<BellOutlined/>} onClick={()=>go('activity')}/></Tooltip></Badge><Divider type="vertical"/><Dropdown menu={{items:[{key:'settings',label:'个人与系统设置',icon:<SettingOutlined/>,onClick:()=>go('settings')},{key:'team',label:'团队成员',icon:<TeamOutlined/>,onClick:()=>go('team')}]}}><button className="profile"><Avatar size={32} style={{background:'#263f78'}}>H</Avatar><span><b>Hasnum</b><small>管理员</small></span><DownOutlined/></button></Dropdown></div></Layout.Header>
 <main className="content"><div className="page-head"><div><div className="eyebrow"><span/> AURORA WORKSPACE</div><h1>{page==='dashboard'?'运营概览':pages[page]}</h1><p>{page==='dashboard'?'欢迎回来，以下是今天的工作空间概况（示例数据）。':page==='projects'?'统一管理项目，追踪团队进度与交付。':page==='team'?'查看团队组织与成员信息。':page==='activity'?'跟踪团队的最新操作与工作进展。':'管理工作空间与通知偏好。'}</p></div><Space wrap><Button icon={<CalendarOutlined/>} onClick={()=>message.info('演示数据统计日期：2026 年 12 月 16 日')}>2026.12.16</Button><Button type="primary" icon={<PlusOutlined/>} onClick={()=>openEdit()}>新建项目</Button></Space></div>
 {page==='dashboard'&&<><section className="kpis">{kpis.map(k=><Card className="kpi" key={k.label}><div className="kpi-top"><span>{k.label}</span><div className={'kpi-icon '+k.color}>{k.icon}</div></div><strong>{k.value}</strong><div className="kpi-footer"><span className={k.up?'positive':'negative'}>{k.up?<RiseOutlined/>:<FallOutlined/>} {k.change}</span><span>{k.caption}</span></div></Card>)}</section><section className="chart-grid"><TrendChart/><StatusOverview projects={projects}/></section>{projectTable(true)}</>}
 {page==='projects'&&projectTable()}
 {page==='team'&&<Card className="panel" title={<div><div className="panel-title">成员列表</div><span className="panel-sub">共 {people.length} 位成员</span></div>}><Input allowClear prefix={<SearchOutlined/>} placeholder="搜索成员" value={query} onChange={e=>setQuery(e.target.value)} style={{width:250,marginBottom:18}}/><Table rowKey="email" dataSource={people.filter(p=>[p.name,p.team,p.email].some(t=>t.includes(query)))} pagination={false} columns={[{title:'成员',dataIndex:'name',render:(n,p)=><Space><Person name={n} color={p.color}/><b>{n}</b></Space>},{title:'职位',dataIndex:'role'},{title:'部门',dataIndex:'team'},{title:'邮箱',dataIndex:'email'},{title:'状态',dataIndex:'status',render:s=><Badge status={s==='在线'?'success':'default'} text={s}/>}]} scroll={{x:650}}/></Card>}
 {page==='activity'&&<Card className="panel" title="近期活动">{activity.map(a=><div className="activity-row" key={a.action}><Person name={a.name} color={a.color} size={40}/><div><b>{a.name}</b> {a.action}<small>{a.time}</small></div></div>)}</Card>}
 {page==='settings'&&<Card className="panel settings-card" title="工作空间偏好"><Form layout="vertical" form={settingForm} initialValues={{name:'研发工作空间',language:'简体中文',notifications:true}} onFinish={()=>message.success('偏好已保存（本次会话）')}><Form.Item name="name" label="工作空间名称" rules={[{required:true}]}><Input/></Form.Item><Form.Item name="language" label="界面语言"><Select options={[{label:'简体中文',value:'简体中文'},{label:'English',value:'English'}]}/></Form.Item><Form.Item name="notifications" label="消息提醒" valuePropName="checked"><Switch/></Form.Item><Button type="primary" htmlType="submit">保存设置</Button><Divider/><Button danger onClick={()=>modal.confirm({title:'重置本地示例数据？',onOk:()=>{setProjects(initialProjects);message.success('示例已重置')}})}>重置示例数据</Button></Form></Card>}
 <footer>© 2026 AURORA STUDIO <span>React 18 · Rsbuild 2 · Ant Design 5</span></footer></main>
 </Layout>
 <Modal title={edit?'编辑项目':'新建项目'} open={open} onCancel={()=>setOpen(false)} onOk={save} okText={edit?'保存修改':'创建项目'} cancelText="取消" destroyOnClose={false}><Form form={form} layout="vertical" className="edit-form"><Form.Item name="name" label="项目名称" rules={[{required:true,message:'请输入项目名称'}]}><Input placeholder="输入项目名称"/></Form.Item><div className="form-grid"><Form.Item name="owner" label="项目负责人" rules={[{required:true}]}><Select options={people.map(p=>({value:p.name,label:p.name}))}/></Form.Item><Form.Item name="team" label="所属部门" rules={[{required:true}]}><Select options={['前端研发','产品设计','数据平台','业务研发'].map(value=>({value,label:value}))}/></Form.Item><Form.Item name="status" label="项目状态" rules={[{required:true}]}><Select options={statuses.map(value=>({value,label:value}))}/></Form.Item><Form.Item name="progress" label="完成进度 (%)" rules={[{required:true}]}><InputNumber min={0} max={100} style={{width:'100%'}}/></Form.Item></div><Form.Item name="deadline" label="截止日期" rules={[{required:true,pattern:/^\d{4}-\d{2}-\d{2}$/,message:'请输入 YYYY-MM-DD'}]}><Input placeholder="YYYY-MM-DD"/></Form.Item></Form></Modal>
 <Drawer title="项目详情" open={!!detail} onClose={()=>setDetail(null)} width={420} extra={detail&&<Button type="primary" onClick={()=>{openEdit(detail);setDetail(null)}}>编辑</Button>}>{detail&&<><h2>{detail.name}</h2><p className="panel-sub">{detail.code}</p><Divider/><dl className="detail-list"><dt>负责人</dt><dd><Space><Person name={detail.owner}/>{detail.owner}</Space></dd><dt>部门</dt><dd>{detail.team}</dd><dt>状态</dt><dd><StatusTag status={detail.status}/></dd><dt>截止日期</dt><dd>{detail.deadline}</dd><dt>完成进度</dt><dd><Progress percent={detail.progress}/></dd></dl></>}</Drawer>
 </Layout>
}
const theme={token:{colorPrimary:'#416bfa',colorText:'#18243c',colorTextSecondary:'#69768b',borderRadius:8,fontSize:14,fontFamily:'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif'},components:{Layout:{headerBg:'#fff',siderBg:'#fff',bodyBg:'#f5f7fb'},Menu:{itemHeight:44,itemBorderRadius:8,itemSelectedBg:'#edf2ff',itemSelectedColor:'#345bdf',itemColor:'#617087',itemHoverBg:'#f3f5f9'},Table:{headerBg:'#f7f8fb',headerColor:'#68778f',borderColor:'#eef0f5',cellPaddingBlock:13},Card:{headerHeight:66,headerFontSize:16},Button:{controlHeight:34}}};
createRoot(document.getElementById('root')!).render(<ConfigProvider locale={zhCN} theme={theme}><AntApp><App/></AntApp></ConfigProvider>);
