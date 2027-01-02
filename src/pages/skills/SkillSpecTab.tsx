import { useEffect, useMemo, useState } from 'react';
import { buildSkillMarkdown } from '../../lib/skill-doc';
import { CATALOG_CATEGORIES, updateMineSkill, type ResolvedSkill } from '../../state/skills';
import { pushToast } from '../../state/toast';
import { MarkdownBody } from '../chat/Markdown';
import { Button } from '../../components/ui';
import s from './skillDetail.module.css';

export type SkillSpecTabProps = {
  resolved: ResolvedSkill;
  body: string;
};

type EditorMode = 'edit' | 'split' | 'preview';

/**
 * Spec / `SKILL.md` tab:
 * - Official skills: read-only line-numbered source viewer with Copy & Download `.md`.
 * - My skills: live editable contract & Markdown editor (`Edit / Split / Preview`).
 */
export function SkillSpecTab({ resolved, body }: SkillSpecTabProps) {
  const isOfficial = resolved.kind === 'official';
  const [copied, setCopied] = useState(false);

  const [mode, setMode] = useState<EditorMode>('split');
  const [name, setName] = useState(resolved.skill.name);
  const [description, setDescription] = useState(resolved.skill.description);
  const [category, setCategory] = useState(resolved.skill.category);
  const [inputs, setInputs] = useState(resolved.skill.inputs ?? '');
  const [outputs, setOutputs] = useState(resolved.skill.outputs ?? '');
  const [failsWhen, setFailsWhen] = useState(resolved.skill.failsWhen ?? '');
  const [verify, setVerify] = useState(resolved.skill.verify ?? '');
  const [draftBody, setDraftBody] = useState(resolved.kind === 'mine' ? (resolved.skill.body ?? '') : body);

  const skillKey = resolved.kind === 'mine' ? resolved.skill.id : resolved.skill.name;

  useEffect(() => {
    setName(resolved.skill.name);
    setDescription(resolved.skill.description);
    setCategory(resolved.skill.category);
    setInputs(resolved.skill.inputs ?? '');
    setOutputs(resolved.skill.outputs ?? '');
    setFailsWhen(resolved.skill.failsWhen ?? '');
    setVerify(resolved.skill.verify ?? '');
    setDraftBody(resolved.kind === 'mine' ? (resolved.skill.body ?? '') : body);
  }, [skillKey, resolved.kind, body]);

  const fullMarkdown = useMemo(
    () =>
      buildSkillMarkdown(
        {
          name: isOfficial ? resolved.skill.name : name,
          description: isOfficial ? resolved.skill.description : description,
          category: isOfficial ? resolved.skill.category : category,
          status: isOfficial ? resolved.skill.status : 'mine',
          inputs: isOfficial ? resolved.skill.inputs : inputs,
          outputs: isOfficial ? resolved.skill.outputs : outputs,
          failsWhen: isOfficial ? resolved.skill.failsWhen : failsWhen,
          verify: isOfficial ? resolved.skill.verify : verify,
          source: isOfficial ? resolved.skill.source : undefined,
        },
        isOfficial ? body : draftBody,
      ),
    [isOfficial, resolved, name, description, category, inputs, outputs, failsWhen, verify, body, draftBody],
  );

  const lines = useMemo(() => fullMarkdown.replace(/\n$/, '').split('\n'), [fullMarkdown]);

  const dirty =
    !isOfficial &&
    (name !== resolved.skill.name ||
      description !== resolved.skill.description ||
      category !== resolved.skill.category ||
      inputs !== (resolved.skill.inputs ?? '') ||
      outputs !== (resolved.skill.outputs ?? '') ||
      failsWhen !== (resolved.skill.failsWhen ?? '') ||
      verify !== (resolved.skill.verify ?? '') ||
      draftBody !== (resolved.skill.body ?? ''));

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fullMarkdown);
      setCopied(true);
      pushToast({ message: 'Copied SKILL.md', tone: 'ok' });
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      pushToast({ message: 'Clipboard unavailable', tone: 'warn' });
    }
  };

  const handleDownload = () => {
    const slug = (isOfficial ? resolved.skill.name : name)
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'skill';
    const blob = new Blob([fullMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    pushToast({ message: `Downloaded ${slug}.md`, tone: 'ok' });
  };

  const handleSave = () => {
    if (resolved.kind !== 'mine') return;
    updateMineSkill(resolved.skill.id, {
      name,
      description,
      category,
      inputs,
      outputs,
      failsWhen,
      verify,
      body: draftBody,
    });
    pushToast({ message: 'Saved skill specification', tone: 'ok' });
  };

  if (isOfficial) {
    return (
      <div className={s.specWrap}>
        <div className={s.specToolbar}>
          <span className={s.specFileName}>{resolved.skill.path}</span>
          <div className={s.tryButtons}>
            <button type="button" className={s.topActionBtn} onClick={handleCopy}>
              {copied ? 'Copied' : 'Copy SKILL.md'}
            </button>
            <button type="button" className={s.topActionBtn} onClick={handleDownload}>
              Download .md
            </button>
          </div>
        </div>

        <div className={s.codeViewer} role="region" aria-label="SKILL.md source">
          {lines.map((line, i) => (
            <div key={i} className={s.codeLine}>
              <span className={s.lineNo}>{i + 1}</span>
              <span className={s.lineCode}>{line || ' '}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={s.specWrap}>
      <div className={s.specToolbar}>
        <div className={s.segGroup} role="tablist" aria-label="Editor view">
          {(['edit', 'split', 'preview'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              className={[s.segBtn, mode === m ? s.segBtnOn : ''].join(' ').trim()}
              onClick={() => setMode(m)}
            >
              {m === 'edit' ? 'Edit' : m === 'split' ? 'Split' : 'Preview'}
            </button>
          ))}
        </div>

        <div className={s.tryButtons}>
          <button type="button" className={s.topActionBtn} onClick={handleCopy}>
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button type="button" className={s.topActionBtn} onClick={handleDownload}>
            Download .md
          </button>
          <Button
            size="sm"
            variant="primary"
            disabled={!dirty}
            onClick={handleSave}
            data-skill-save
          >
            {dirty ? 'Save changes' : 'Saved'}
          </Button>
        </div>
      </div>

      {/* Metadata & Contract Fields */}
      <div className={s.editorGrid}>
        <label className={s.editorLabel}>
          NAME
          <input className={s.editorInput} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className={s.editorLabel}>
          CATEGORY
          <select
            className={s.editorInput}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="Custom">Custom</option>
            <option value="我的">我的</option>
            {CATALOG_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className={[s.editorLabel, s.editorFull].join(' ')}>
          DESCRIPTION
          <input
            className={s.editorInput}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="One-line summary of what this skill automates"
          />
        </label>
        <label className={s.editorLabel}>
          INPUTS
          <input
            className={s.editorInput}
            value={inputs}
            onChange={(e) => setInputs(e.target.value)}
            placeholder="Expected context or documents"
          />
        </label>
        <label className={s.editorLabel}>
          OUTPUTS
          <input
            className={s.editorInput}
            value={outputs}
            onChange={(e) => setOutputs(e.target.value)}
            placeholder="Structured result or artifact"
          />
        </label>
        <label className={s.editorLabel}>
          FAILS WHEN
          <input
            className={s.editorInput}
            value={failsWhen}
            onChange={(e) => setFailsWhen(e.target.value)}
            placeholder="Boundary or failure condition"
          />
        </label>
        <label className={s.editorLabel}>
          VERIFY
          <input
            className={s.editorInput}
            value={verify}
            onChange={(e) => setVerify(e.target.value)}
            placeholder="Verification command or checklist"
          />
        </label>
      </div>

      {/* Markdown Body Editor / Preview */}
      {mode === 'edit' ? (
        <label className={s.editorLabel}>
          SKILL.MD BODY
          <textarea
            className={s.editorTextarea}
            value={draftBody}
            onChange={(e) => setDraftBody(e.target.value)}
            placeholder={'## Trigger\n\nUse when...\n\n## Steps\n\n1. ...'}
            data-skill-body-editor
          />
        </label>
      ) : mode === 'preview' ? (
        <div className={s.previewBox}>
          <MarkdownBody source={draftBody || '*No body content yet.*'} />
        </div>
      ) : (
        <div className={s.splitPane}>
          <label className={s.editorLabel}>
            SKILL.MD BODY
            <textarea
              className={s.editorTextarea}
              value={draftBody}
              onChange={(e) => setDraftBody(e.target.value)}
              placeholder={'## Trigger\n\nUse when...\n\n## Steps\n\n1. ...'}
              data-skill-body-editor
            />
          </label>
          <div className={s.editorLabel}>
            <span>PREVIEW</span>
            <div className={s.previewBox}>
              <MarkdownBody source={draftBody || '*No body content yet.*'} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
