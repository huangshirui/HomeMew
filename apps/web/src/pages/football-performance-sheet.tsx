import { FormDrawer } from '../components/ui/form-drawer';
import { type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { FamilyMember } from '../components/household-provider';
import { Button } from '../components/ui/button';
import { FootballPersonPicker } from './football-person-picker';
import {
  type FootballPerformanceDraft, type PerformanceSchema,
  enumOptions, goalMethods, shotOutcomes, entryModes, performanceTitle,
} from './football-domain';

type Props = {
  spaceId: string; members: FamilyMember[];
  matchTitle: string; schema: PerformanceSchema;
  draft: FootballPerformanceDraft;
  onChange: (draft: FootballPerformanceDraft) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void; saving: boolean; error: string; editing: boolean;
};
const input = 'h-10 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm outline-none focus:border-emerald-500';
const label = 'block space-y-1.5 text-sm font-medium text-stone-700';

export function FootballPerformanceSheet({
  spaceId, members, matchTitle, schema, draft, onChange,
  onSubmit, onClose, saving, error, editing,
}: Props) {
  const patch = (updates: Partial<FootballPerformanceDraft>) => onChange({ ...draft, ...updates });
  const types = enumOptions(schema, 'performanceType');
  const methods = enumOptions(schema, 'goalMethod');
  const outcomes = enumOptions(schema, 'shotOutcome');
  const modes = enumOptions(schema, 'entryMode');
  return <FormDrawer title={editing?'编辑表现':'新增比赛表现'} busy={saving} onClose={onClose} onSubmit={onSubmit} layer={70} subtitle={matchTitle} footer={<div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-stone-400">可选信息可以以后补充</p>
        <div className="flex gap-2">
          <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>取消</Button>
          <Button type="submit" variant="primary" disabled={saving || !draft.playerPersonId || !types.includes(draft.performanceType)}>
            {saving ? '保存中…' : '确认保存'}
          </Button>
        </div>
      </div>}>
        <FootballPersonPicker spaceId={spaceId} members={members} selected={draft.playerPersonId ? [draft.playerPersonId] : []}
          onChange={ids => patch({ playerPersonId: ids[0] ?? '' })} label="表现球员 *" disabled={saving}/>
        <label className={label}>表现类型 *
          <select required className={input} value={draft.performanceType} disabled={saving}
            onChange={e => onChange({ ...draft, performanceType: e.target.value, goalMethod: '', shotOutcome: '', minutesPlayed: '', position: '', entryMode: '' })}>
            {types.map(key => <option key={key} value={key}>{performanceTitle(key)}</option>)}
          </select>
        </label>
        {draft.performanceType === 'goal' && <label className={label}>进球方式（可选）
          <select className={input} value={draft.goalMethod} disabled={saving} onChange={e => patch({ goalMethod: e.target.value })}>
            <option value="">未填写</option>
            {methods.map(key => <option key={key} value={key}>{goalMethods[key] ?? key}</option>)}
          </select>
        </label>}
        {draft.performanceType === 'shot' && outcomes.length > 0 && <label className={label}>射门结果（可选）
          <select className={input} value={draft.shotOutcome} disabled={saving} onChange={e => patch({ shotOutcome: e.target.value })}>
            <option value="">未填写</option>
            {outcomes.map(key => <option key={key} value={key}>{shotOutcomes[key] ?? key}</option>)}
          </select>
        </label>}
        {draft.performanceType === 'shot' && <p className="text-xs text-stone-500">已记录为进球的射门无需再记录一次，进球会自动计入射门和射正统计。</p>}
        {draft.performanceType === 'key_pass' && <p className="text-xs text-stone-500">同一次助攻无需重复记关键传球，统计时会自动计入。</p>}
        {draft.performanceType === 'one_on_one_save' && <p className="text-xs text-stone-500">单刀扑救会自动计入扑救总数，无需重复记录普通扑救。</p>}
        {draft.performanceType === 'appearance' && <>
          <label className={label}>本段上场时间（分钟，可选）
            <input className={input} type="number" min="0" step="1" disabled={saving}
              placeholder="可稍后填写" value={draft.minutesPlayed} onChange={e => patch({ minutesPlayed: e.target.value })}/>
          </label>
          <label className={label}>本段位置（可选）
            <input className={input} maxLength={80} disabled={saving}
              placeholder="如：左边锋、中前卫" value={draft.position} onChange={e => patch({ position: e.target.value })}/>
          </label>
          <label className={label}>进入方式（可选）
            <select className={input} value={draft.entryMode} disabled={saving} onChange={e => patch({ entryMode: e.target.value })}>
              <option value="">未填写</option>
              {modes.map(key => <option key={key} value={key}>{entryModes[key] ?? key}</option>)}
            </select>
          </label>
          <p className="text-xs text-stone-400">换下后再次登场、场内换位可以记录多段；每段只填写该段时长。</p>
        </>}
        <label className={label}>备注（可选）
          <textarea className="min-h-20 w-full rounded-xl border border-stone-200 bg-white p-3 text-sm outline-none focus:border-emerald-500"
            value={draft.notes} disabled={saving} maxLength={3000} onChange={e => patch({ notes: e.target.value })} placeholder="可补充表现细节"/>
        </label>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      </FormDrawer>;
}
