import { RecordRow } from '../components/ui/record-presentation';
import { RefreshButton } from '../components/ui/refresh-button';
import { ListState } from '../components/ui/list-state';
import { EmptyState } from '../components/ui/empty-state';
import { useToast } from '../components/ui/toast';
import { controlClass, textareaClass } from '../components/ui/form-control';
import { isAuthorityError } from '../lib/list-authority';
import {
  Bot,
  ExternalLink,
  LoaderCircle,
  Plus,
  Server,
  ShieldCheck,
  Webhook,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useHousehold } from '../components/household-provider';
import { Button } from '../components/ui/button';
import { PageHeader } from '../components/ui/page-header';
import { Card, CardContent } from '../components/ui/card';
import { apiRequest } from '../lib/api-client';
import { displayIntegrationError, type ExternalSystem } from '../lib/integrations';

function CapabilityBadge({ active, icon: Icon, children }: {
  active: boolean;
  icon: typeof Server;
  children: React.ReactNode;
}) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium ${active ? 'bg-emerald-50 text-emerald-700' : 'bg-stone-100 text-stone-400'}`}>
      <Icon className="size-3" />
      {children}
    </span>
  );
}

function ExternalSystemListItem({ system }: { system: ExternalSystem }) {
  return (
    <RecordRow to={`/settings/integrations/${encodeURIComponent(system.id)}`} icon={<ExternalLink className="size-5"/>} title={system.displayName} meta={<><span className="block break-words">{system.description||'没有说明'}</span><span className="mt-2 flex flex-wrap gap-1.5"><CapabilityBadge active={Boolean(system.servicePrincipalId)} icon={Server}>Service Access</CapabilityBadge><CapabilityBadge active={Boolean(system.agentId)} icon={Bot}>Agent Access</CapabilityBadge><CapabilityBadge active={Boolean(system.servicePrincipalId)} icon={Webhook}>Event Push 可配置</CapabilityBadge></span></>}/>
  );
}

export function IntegrationsPage() {
  const { currentFamily } = useHousehold();
  const navigate = useNavigate();
  const toast=useToast();
  const generation=useRef(0),live=useRef(true);
  const [systems, setSystems] = useState<ExternalSystem[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadedScope,setLoadedScope]=useState('');
  const [loadError,setLoadError]=useState('');
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const manager = currentFamily?.role === 'owner' || currentFamily?.role === 'admin';

  const scope=currentFamily?.id??'';
  async function load(){
    const g=++generation.current;
    if(!scope||!manager){setSystems([]);setLoadedScope('');setLoading(false);return;}
    setLoading(true);setLoadError('');
    try{
      const result=await apiRequest<ExternalSystem[]>(`/api/integrations?spaceId=${encodeURIComponent(scope)}`);
      if(g!==generation.current)return;
      setSystems(result);setLoadedScope(scope);
    }catch(cause){
      if(g!==generation.current)return;
      if(isAuthorityError(cause)){setSystems([]);setLoadedScope('');}
      setLoadError(displayIntegrationError(cause,'加载外部系统失败'));
    }finally{if(g===generation.current)setLoading(false);}
  }
  useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
  useEffect(()=>{setSystems([]);setLoadedScope('');void load();return()=>{generation.current++;};},[scope,manager]);
  const rows=manager&&loadedScope===scope?systems:[];

  async function createSystem() {
    if (!currentFamily || !manager || creating || !name.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const system = await apiRequest<ExternalSystem>('/api/integrations', {
        method: 'POST',
        body: JSON.stringify({
          spaceId: currentFamily.id,
          displayName: name.trim(),
          description,
        }),
      });
      if(!live.current)return;
      toast('外部系统已创建');
      setName('');
      setDescription('');
      setShowCreate(false);
      navigate(`/settings/integrations/${encodeURIComponent(system.id)}`);
    } catch (cause) {
      setError(displayIntegrationError(cause, '创建外部系统失败'));
    } finally {
      setCreating(false);
    }
  }

  if (!currentFamily) {
    return <Card className="p-8 text-center text-sm text-stone-500">请先创建或加入一个家庭。</Card>;
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader title="外部系统" mobileActions={manager ? <Button variant="primary" size="icon" className="size-10"
        aria-label="新建外部系统" title="新建外部系统" onClick={() => setShowCreate((value) => !value)}>
        <Plus className="size-4" />
      </Button> : null}>{manager ? <Button variant="primary" onClick={() => setShowCreate((value) => !value)}><Plus className="size-4" /> 新建外部系统</Button> : null}</PageHeader>

      {!manager && (
        <Card className="p-6">
          <div className="flex gap-3 text-sm leading-6 text-stone-600">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-stone-400" />
            <p>只有家庭所有者或管理员可以管理外部系统和它的接入能力。</p>
          </div>
        </Card>
      )}

      {error && <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {manager&&<div className="flex items-center gap-2"><RefreshButton loading={loading} disabled={creating||showCreate} onRefresh={()=>void load()}/></div>}

      {manager && showCreate && (
        <Card>
          <CardContent className="space-y-5 pt-6">
            <div>
              <h2 className="text-lg font-semibold text-stone-900">新建外部系统</h2>
              <p className="mt-1 text-sm leading-6 text-stone-500">
                先填写外部系统的信息，保存后再设置连接方式和使用权限。
              </p>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <label className="block text-sm font-medium text-stone-700">
                名称
                <input
                  className={controlClass+' mt-2'}
                  maxLength={100}
                  placeholder="例如：家庭自动化平台"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
              <label className="block text-sm font-medium text-stone-700">
                说明
                <textarea
                  className={textareaClass+' mt-2'}
                  maxLength={400}
                  placeholder="这个系统做什么、部署在哪里……"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 border-t border-stone-100 pt-4">
              <Button disabled={creating} onClick={() => setShowCreate(false)}>取消</Button>
              <Button variant="primary" disabled={creating || !name.trim()} onClick={() => void createSystem()}>
                {creating ? <LoaderCircle className="size-4 animate-spin" /> : <Plus className="size-4" />}
                创建外部系统
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {manager&&<ListState loading={loading&&loadedScope!==scope} error={loadError} retry={()=>void load()} label="外部系统"/>}
      {rows.length?<Card className="divide-y divide-stone-100">{rows.map(system=><ExternalSystemListItem key={system.id} system={system}/>)}</Card>:manager&&!loading&&!loadError&&loadedScope===scope?<EmptyState icon={<ExternalLink className="size-5"/>} title="还没有外部系统" description="添加后即可配置需要的接入能力。" actionLabel="新建外部系统" onAction={()=>setShowCreate(true)}/>:null}
    </div>
  );
}
