import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { routes } from '../../lib/routes';
import { extractTriggerPrompts, type SkillDocSection } from '../../lib/skill-doc';
import { streamChat } from '../../services/ai/stream';
import { useAiEffort, useAiSelection } from '../../state/ai';
import type { ResolvedSkill } from '../../state/skills';
import { ModelSwitcher } from '../../shell/ModelSwitcher';
import { Button } from '../../components/ui';
import { MarkdownBody } from '../chat/Markdown';
import s from './skillDetail.module.css';

export type SkillTryTabProps = {
  resolved: ResolvedSkill;
  body: string;
  sections: readonly SkillDocSection[];
  blocked: boolean;
  blockedReason: string;
};

/**
 * Interactive single-turn sandbox powered by the real `/api/ai/stream`
 * endpoint and the active `ModelSwitcher` selection.
 */
export function SkillTryTab({
  resolved,
  body,
  sections,
  blocked,
  blockedReason,
}: SkillTryTabProps) {
  const navigate = useNavigate();
  const selection = useAiSelection();
  const effort = useAiEffort();
  const abortRef = useRef<AbortController | null>(null);

  const [input, setInput] = useState('');
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState('');
  const [meta, setMeta] = useState('');
  const [error, setError] = useState('');

  useEffect(() => () => abortRef.current?.abort(), []);

  const promptChips = useMemo(
    () => extractTriggerPrompts(sections, resolved.skill.inputs),
    [sections, resolved.skill.inputs],
  );

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setRunning(false);
  };

  const handleRun = async () => {
    const trimmed = input.trim();
    if (!trimmed || running || blocked) return;

    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    setRunning(true);
    setOutput('');
    setMeta('');
    setError('');

    const guidance = body.trim().slice(0, 3200);
    const composedPrompt = [
      `Apply the following Skill specification strictly to the user request below.`,
      `Skill: ${resolved.skill.name}`,
      resolved.skill.description ? `Summary: ${resolved.skill.description}` : '',
      guidance ? `\n--- SKILL.MD ---\n${guidance}\n--- END SKILL.MD ---\n` : '',
      `User request:\n${trimmed}`,
    ]
      .filter(Boolean)
      .join('\n');

    let acc = '';
    const res = await streamChat(
      composedPrompt,
      [],
      ctrl.signal,
      (chunk) => {
        acc += chunk;
        setOutput(acc);
      },
      selection,
      effort,
    );

    if (abortRef.current === ctrl) {
      abortRef.current = null;
      setRunning(false);
    }

    if (res.ok) {
      const modelLabel = res.model || selection?.model || 'model';
      const secs = res.ms > 0 ? `${(res.ms / 1000).toFixed(1)}s` : '';
      setMeta(res.stopped ? `Stopped · ${modelLabel}` : [modelLabel, secs].filter(Boolean).join(' · '));
    } else if (!res.stopped) {
      setError(res.error.message || 'Streaming request failed.');
    }
  };

  return (
    <div className={s.tryWrap}>
      <div className={s.tryNotice}>
        <span>
          Single-turn preview guided by <code>SKILL.md</code> only — upstream local scripts and persistent session state are not mounted.
        </span>
      </div>

      {blocked ? (
        <div className={s.blockedBanner}>
          <span className={s.blockedTitle}>Preview disabled while blocked</span>
          <p className={s.blockedText}>
            {blockedReason || 'This skill declares unmet runtime dependencies and cannot be executed yet.'}
          </p>
        </div>
      ) : null}

      {promptChips.length > 0 && !blocked ? (
        <div className={s.chipRow}>
          {promptChips.map((chip) => (
            <button
              key={chip}
              type="button"
              className={s.promptChip}
              onClick={() => setInput(chip)}
            >
              {chip}
            </button>
          ))}
        </div>
      ) : null}

      <div className={s.tryComposer}>
        <textarea
          className={s.tryTextarea}
          placeholder={
            resolved.skill.inputs
              ? `Provide input (${resolved.skill.inputs})…`
              : 'Describe a concrete task to test this skill…'
          }
          value={input}
          disabled={blocked}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              void handleRun();
            }
          }}
          data-skill-try-input
        />
        <div className={s.tryFoot}>
          <ModelSwitcher size="sm" align="left" />
          <div className={s.tryButtons}>
            <button
              type="button"
              className={s.topActionBtn}
              onClick={() => navigate(routes.chat())}
            >
              Open in Chat
            </button>
            {running ? (
              <Button size="sm" onClick={handleStop}>
                Stop
              </Button>
            ) : (
              <Button
                size="sm"
                variant="primary"
                disabled={blocked || !input.trim()}
                onClick={() => void handleRun()}
                data-skill-try-run
              >
                Run preview
              </Button>
            )}
          </div>
        </div>
      </div>

      {error ? <div className={s.tryErr}>{error}</div> : null}

      {output || running ? (
        <div className={s.tryOutput} data-skill-try-output>
          <div className={s.tryOutputHead}>
            <span>{running ? 'Streaming response…' : 'Preview output'}</span>
            <span>{meta}</span>
          </div>
          <div className={s.tryOutputBody}>
            <MarkdownBody source={output || '…'} caret={running} />
          </div>
        </div>
      ) : null}
    </div>
  );
}
