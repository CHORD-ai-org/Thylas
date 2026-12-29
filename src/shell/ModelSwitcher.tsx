import { useNavigate } from 'react-router-dom';
import { routes } from '../lib/routes';
import { modelMetaOf } from '../lib/models';
import {
  chooseAiModel,
  refreshAiStatus,
  setAiEffort,
  togglePinModel,
  useAiEffort,
  useAiProbing,
  useAiSelection,
  useAiStatus,
  usePinnedModels,
} from '../state/ai';
import { pushToast } from '../state/toast';
import { ModelPicker, type ModelPickerProps } from '../components/ModelPicker';

type ModelSwitcherProps = Pick<ModelPickerProps, 'size' | 'align' | 'placement' | 'className'>;

/**
 * Connected application-level model switcher shared by Chat, ChatDock,
 * Overview, and Coworker delegation bars. Keeps `components/ModelPicker` pure.
 */
export function ModelSwitcher({
  size = 'md',
  align = 'right',
  placement = 'auto',
  className,
}: ModelSwitcherProps) {
  const navigate = useNavigate();
  const status = useAiStatus();
  const selection = useAiSelection();
  const effort = useAiEffort();
  const probing = useAiProbing();
  const pinnedKeys = usePinnedModels();

  return (
    <ModelPicker
      status={status}
      selection={selection}
      effort={effort}
      probing={probing}
      pinnedKeys={pinnedKeys}
      size={size}
      align={align}
      placement={placement}
      className={className}
      onChangeEffort={setAiEffort}
      onSelect={(next) => {
        chooseAiModel(next);
        const meta = modelMetaOf(next.provider, next.model);
        pushToast({
          message: `Switched to ${meta.displayName}`,
          detail: meta.key,
          tone: 'plain',
        });
      }}
      onTogglePin={(sel) => {
        const pinned = togglePinModel(sel);
        const meta = modelMetaOf(sel.provider, sel.model);
        pushToast({
          message: pinned ? `Pinned ${meta.displayName}` : `Unpinned ${meta.displayName}`,
          tone: 'plain',
        });
      }}
      onRefresh={() => {
        void refreshAiStatus().then((res) => {
          const ready = (res?.providers ?? []).filter((p) => p.configured).length;
          pushToast({
            message: res
              ? ready > 0
                ? `${ready} provider${ready === 1 ? '' : 's'} ready`
                : 'Endpoint reachable — no API keys configured'
              : 'Local AI endpoint unreachable',
            tone: res && ready > 0 ? 'ok' : 'warn',
          });
        });
      }}
      onManageModels={() => navigate(routes.settings('models'))}
    />
  );
}
