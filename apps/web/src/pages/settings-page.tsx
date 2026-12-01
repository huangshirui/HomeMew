import { RecordRow } from '../components/ui/record-presentation';
import { ExternalLink, ShieldCheck, Users } from 'lucide-react';
import { PageHeader } from '../components/ui/page-header';
import { Card } from '../components/ui/card';
import { IntegrationsPage } from './integrations-page';

const settings = [
  { icon: Users, title: '家庭与成员', description: '家庭资料、成员和角色权限。', to: '/family', enabled: true },
  { icon: ExternalLink, title: '外部系统', description: '连接和管理家庭使用的外部服务。', to: '/settings/integrations', enabled: true },
  { icon: ShieldCheck, title: '权限与安全', description: '管理家庭数据的访问权限。', enabled: false },
];

export function SettingsPage({ section }: { section?: 'integrations' }) {
  if (section === 'integrations') {
    return <IntegrationsPage />;
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader title="设置" />

      <Card className="divide-y divide-stone-100">
        {settings.map(({icon:Icon,title,description,to,enabled})=><RecordRow key={title} icon={<Icon className="size-5"/>} title={title} meta={description} to={enabled?to:undefined} trailing={!enabled?<span className="text-xs text-stone-400">后续阶段</span>:undefined}/>)}
      </Card>
    </div>
  );
}
