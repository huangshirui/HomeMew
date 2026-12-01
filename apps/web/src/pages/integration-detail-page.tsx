import { ListState } from '../components/ui/list-state';
import { useToast } from '../components/ui/toast';
import { controlClass, textareaClass } from '../components/ui/form-control';
import { isAuthorityError } from '../lib/list-authority';
import {
  ArrowLeft,
  Bot,
  LoaderCircle,
  Pencil,
  Save,
  Server,
  Webhook,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Link } from 'react-router-dom';
import { useHousehold } from '../components/household-provider';
import { Button } from '../components/ui/button';
import { PageHeader } from '../components/ui/page-header';
import { Card, CardContent } from '../components/ui/card';
import { apiRequest } from '../lib/api-client';
import { displayIntegrationError, type ExternalSystem } from '../lib/integrations';
import { AgentAccessSection } from './agent-access-section';
import { EventSubscriptionsSection } from './event-subscriptions-page';
import { ServiceAccessSection } from './service-access-section';

function CapabilitySummary({ system }: { system: ExternalSystem }) {
  const capabilities = [
    { label: 'Service Access', active: Boolean(system.servicePrincipalId), icon: Server },
    { label: 'Agent Access', active: Boolean(system.agentId), icon: Bot },
    { label: 'Event Push', active: Boolean(system.servicePrincipalId), icon: Webhook, dependent: true },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {capabilities.map(({ label, active, icon: Icon, dependent }) => (
        <div key={label} className={`rounded-2xl border p-4 ${active ? 'border-emerald-100 bg-emerald-50/50' : 'border-stone-100 bg-stone-50'}`}>
          <div className="flex items-center gap-2">
            <Icon className={`size-4 ${active ? 'text-emerald-700' : 'text-stone-400'}`} />
            <p className="text-sm font-semibold text-stone-900">{label}</p>
          </div>
          <p className="mt-2 text-xs leading-5 text-stone-500">
            {active ? (dependent ? '可配置' : '已配置') : (dependent ? '需要先设置服务接入' : '未配置')}
          </p>
        </div>
      ))}
    </div>
  );
}

export function IntegrationDetailPage() {
  const { integrationId = '' } = useParams();
  const { currentFamily } = useHousehold();
  const toast=useToast();
  const generation=useRef(0),scopeGeneration=useRef(0);
  const [system, setSystem] = useState<ExternalSystem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const editingRef=useRef(false);editingRef.current=editing;

  const manager = currentFamily?.role === 'owner' || currentFamily?.role === 'admin';

  async function load({preserveContent=false}:{preserveContent?:boolean}={}){
    const g=++generation.current;
    if(!currentFamily||!manager||!integrationId){setSystem(null);setLoading(false);return;}
    if (!preserveContent) setLoading(true);
    setError(null);
    try{
      const value=await apiRequest<ExternalSystem>(`/api/integrations/${encodeURIComponent(integrationId)}?spaceId=${encodeURIComponent(currentFamily.id)}`);
      if(g!==generation.current)return;
      setSystem(value);
      if(!editingRef.current){setName(value.displayName);setDescription(value.description??'');}
    }catch(cause){if(g!==generation.current)return;setError(displayIntegrationError(cause,'加载外部系统失败'));if(isAuthorityError(cause)){scopeGeneration.current++;setBusy(false);}if(!preserveContent||isAuthorityError(cause)){setSystem(null);setEditing(false);setName('');setDescription('');}}
    finally{if(g===generation.current)setLoading(false);}
  }

  useEffect(()=>{
    setSystem(null);setEditing(false);editingRef.current=false;setName('');setDescription('');setBusy(false);
    void load();return()=>{generation.current++;scopeGeneration.current++;};
  },[currentFamily?.id,manager,integrationId]);

  async function saveMetadata() {
    if (!currentFamily || !manager || !system || system.id!==integrationId || busy || !name.trim()) return;
    const scope=scopeGeneration.current;
    const g=++generation.current;
    setBusy(true);
    setError(null);
    try {
      const value = await apiRequest<ExternalSystem>(`/api/integrations/${encodeURIComponent(system.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          spaceId: currentFamily.id,
          displayName: name.trim(),
          description,
        }),
      });
      if(scope!==scopeGeneration.current)return;
      const concurrentRead=g!==generation.current;
      generation.current++;
      setSystem(old=>old&&old.id===value.id?{...old,displayName:value.displayName,description:value.description}:value);
      setName(value.displayName);
      setDescription(value.description ?? '');
      setEditing(false);editingRef.current=false;toast('外部系统信息已保存');
      if(concurrentRead)await load({preserveContent:true});
    } catch (cause) {
      if(scope!==scopeGeneration.current)return;
      if(isAuthorityError(cause)){setSystem(null);setEditing(false);setName('');setDescription('');}
      setError(displayIntegrationError(cause, '保存外部系统信息失败'));
    } finally {
      if(scope===scopeGeneration.current)setBusy(false);
    }
  }

  if (!currentFamily) return <Card className="p-8 text-center text-sm text-stone-500">请先创建或加入一个家庭。</Card>;
  if (!manager) return <Card className="p-8 text-center text-sm text-stone-500">只有家庭所有者或管理员可以管理外部系统。</Card>;

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="hidden lg:block"><Link to="/settings/integrations" className="inline-flex items-center gap-2 text-sm font-medium text-stone-500 hover:text-stone-800"><ArrowLeft className="size-4"/>返回外部系统</Link></div>

      {system&&error&&<p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      {loading||!system||system.id!==integrationId ? (
        <><PageHeader title="外部系统详情" mobileBackTo="/settings/integrations"/><ListState loading={loading} error={error??(!loading?'找不到这个外部系统，或者它已经不属于当前家庭。':'')} retry={()=>void load()} label="外部系统"/></>
      ) : (
        <>
          <PageHeader title={system.displayName} mobileBackTo="/settings/integrations"
            mobileActions={!editing ? <Button size="icon" className="size-10"
              aria-label="编辑基本信息" title="编辑基本信息" onClick={() => setEditing(true)}>
              <Pencil className="size-4" />
            </Button> : null}>
            {!editing ? <Button onClick={() => setEditing(true)}><Pencil className="size-4" /> 编辑基本信息</Button> : null}
          </PageHeader>
          <Card>
            <CardContent className="space-y-5 pt-6">
              <div className="min-w-0">
                {system.description ? <p className="break-words text-sm leading-6 text-stone-600">{system.description}</p> : null}
                <code className="mt-1 block break-all text-xs text-stone-400">{system.id}</code>
              </div>

              {editing && (
                <div className="grid gap-4 rounded-2xl bg-stone-50 p-4 lg:grid-cols-2">
                  <label className="text-sm font-medium text-stone-700">名称
                    <input
                      className={controlClass+' mt-2'}
                      maxLength={100}
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                    />
                  </label>
                  <label className="text-sm font-medium text-stone-700">说明
                    <textarea
                      className={textareaClass+' mt-2'}
                      maxLength={400}
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                    />
                  </label>
                  <div className="flex justify-end gap-2 lg:col-span-2">
                    <Button disabled={busy} onClick={() => {
                      setName(system.displayName);
                      setDescription(system.description ?? '');
                      setEditing(false);
                    }}>取消</Button>
                    <Button variant="primary" disabled={busy || !name.trim()} onClick={() => void saveMetadata()}>
                      {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}保存
                    </Button>
                  </div>
                </div>
              )}

              <div className="border-t border-stone-100 pt-5">
                <p className="mb-3 text-sm font-semibold text-stone-800">接入能力</p>
                <CapabilitySummary system={system} />
              </div>
            </CardContent>
          </Card>

          <ServiceAccessSection
            spaceId={currentFamily.id}
            externalSystemId={system.id}
            systemName={system.displayName}
            readOnly={!manager}
            onBindingChanged={() => load({ preserveContent: true })}
          />

          <AgentAccessSection
            spaceId={currentFamily.id}
            integrationId={system.id}
            integrationName={system.displayName}
            readOnly={!manager}
          />

          {system.servicePrincipalId ? (
            <EventSubscriptionsSection
              spaceId={currentFamily.id}
              familyName={currentFamily.name}
              subscriberServicePrincipalId={system.servicePrincipalId}
              integrationName={system.displayName}
              readOnly={!manager}
            />
          ) : (
            <section className="space-y-4" id="event-subscriptions">
              <div className="flex items-center gap-2">
                <span className="grid size-9 place-items-center rounded-xl bg-sky-100 text-sky-800"><Webhook className="size-4" /></span>
                <div>
                  <h2 className="text-xl font-semibold text-stone-900">Event Push</h2>
                  <p className="mt-0.5 text-sm text-stone-500">开启后，日程或待办发生变化时会通知这个外部系统。</p>
                </div>
              </div>
              <Card>
                <CardContent className="pt-6">
                  <p className="text-sm font-semibold text-stone-900">需要先设置服务接入</p>
                  <p className="mt-2 text-sm leading-6 text-stone-500">
                    要使用事件推送，请先完成上方的服务接入设置，并开启所需的数据读取权限。
                  </p>
                </CardContent>
              </Card>
            </section>
          )}
        </>
      )}
    </div>
  );
}
