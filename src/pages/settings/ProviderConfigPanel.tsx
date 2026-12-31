import { useState, type KeyboardEvent } from 'react';
import type { AiProviderSummary, AiStatusBody, AiTestResult } from '../../lib/ai';
import {
  resetProviderConfig,
  saveProviderConfig,
  testProviderConnection,
} from '../../services/ai/client';
import { IconClose } from '../../components/icons';
import { Button } from '../../components/ui';
import s from './settings.module.css';

export type ProviderConfigPanelProps = {
  provider: AiProviderSummary;
  onStatusUpdated: (next: AiStatusBody) => void;
  onClose: () => void;
  onToast: (msg: string, tone: 'ok' | 'warn' | 'plain') => void;
  onTestResult?: (result: AiTestResult) => void;
};

export function ProviderConfigPanel({
  provider,
  onStatusUpdated,
  onClose,
  onToast,
  onTestResult,
}: ProviderConfigPanelProps) {
  const defaultBase = provider.defaultBaseUrl ?? provider.baseUrl ?? '';
  const initialBase = provider.baseUrl ?? defaultBase;
  const keyEnv = provider.keyEnv ?? `${provider.id.toUpperCase()}_API_KEY`;

  const [apiKeyDraft, setApiKeyDraft] = useState('');
  const [clearKey, setClearKey] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [baseUrl, setBaseUrl] = useState(initialBase);
  const [models, setModels] = useState<string[]>([...provider.models]);
  const [newModel, setNewModel] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<AiTestResult | null>(null);

  const trimmedNewModel = newModel.trim();
  const baseIsCustom = baseUrl.trim() !== '' && baseUrl.trim() !== defaultBase;

  const handleAddModel = () => {
    const clean = trimmedNewModel.replace(/\s+/g, '');
    if (!clean) return;
    if (models.includes(clean)) {
      setNewModel('');
      return;
    }
    setModels((prev) => [...prev, clean]);
    setNewModel('');
    setFormError(null);
  };

  const handleModelKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddModel();
    }
  };

  const handleRemoveModel = (id: string) => {
    if (models.length <= 1) {
      setFormError('Keep at least one model ID in the allowlist.');
      return;
    }
    setModels((prev) => prev.filter((m) => m !== id));
    setFormError(null);
  };

  const handleTest = async () => {
    setTesting(true);
    setFormError(null);
    setTestResult(null);
    try {
      const targetModel =
        provider.defaultModel && models.includes(provider.defaultModel)
          ? provider.defaultModel
          : models[0];
      const result = await testProviderConnection({
        provider: provider.id,
        model: targetModel,
        ...(apiKeyDraft.trim() !== '' ? { apiKey: apiKeyDraft.trim() } : {}),
        ...(baseUrl.trim() !== '' ? { baseUrl: baseUrl.trim() } : {}),
      });
      setTestResult(result);
      onTestResult?.(result);
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    if (models.length === 0) {
      setFormError('Keep at least one model ID in the allowlist.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const patch: Parameters<typeof saveProviderConfig>[0] = {
        provider: provider.id,
        baseUrl: baseUrl.trim(),
        models,
        defaultModel:
          provider.defaultModel && models.includes(provider.defaultModel)
            ? provider.defaultModel
            : models[0],
      };
      if (clearKey && apiKeyDraft.trim() === '') {
        patch.apiKey = '';
      } else if (apiKeyDraft.trim() !== '') {
        patch.apiKey = apiKeyDraft.trim();
      }
      const res = await saveProviderConfig(patch);
      if (!res.ok) {
        setFormError(res.message);
        return;
      }
      onStatusUpdated(res.status);
      setApiKeyDraft('');
      setClearKey(false);
      onToast(`Saved ${provider.label} configuration`, 'ok');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    setFormError(null);
    setTestResult(null);
    try {
      const res = await resetProviderConfig(provider.id);
      if (!res.ok) {
        setFormError(res.message);
        return;
      }
      onStatusUpdated(res.status);
      onToast(`Reset ${provider.label} to environment defaults`, 'plain');
      onClose();
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className={s.configDrawer} data-provider-config-panel={provider.id}>
      <div className={s.configField}>
        <div className={s.configLabelRow}>
          <label className={s.configLabel} htmlFor={`key-${provider.id}`}>
            API Key
          </label>
          <div className={s.configLabelMeta}>
            {provider.configured && !clearKey ? (
              <span className={s.configKeySource}>
                {provider.source === 'runtime' ? 'Encrypted in app' : `From ${keyEnv}`}
                {provider.keyHint ? ` · ${provider.keyHint}` : ''}
              </span>
            ) : clearKey ? (
              <span className={s.configKeyCleared}>Key will be cleared on save</span>
            ) : (
              <span className={s.configKeySource}>Not set</span>
            )}
          </div>
        </div>

        <div className={s.configInputRow}>
          <input
            id={`key-${provider.id}`}
            type={showKey ? 'text' : 'password'}
            className={s.configInput}
            value={apiKeyDraft}
            onChange={(e) => {
              setApiKeyDraft(e.target.value);
              if (clearKey && e.target.value.trim() !== '') setClearKey(false);
            }}
            placeholder={
              provider.configured && !clearKey
                ? `Saved (${provider.keyHint ?? 'configured'}) — paste to replace`
                : `Paste ${keyEnv}…`
            }
            autoComplete="off"
            spellCheck={false}
          />
          <button
            type="button"
            className={s.configGhostBtn}
            onClick={() => setShowKey((v) => !v)}
          >
            {showKey ? 'Hide' : 'Show'}
          </button>
          {provider.configured && !clearKey ? (
            <button
              type="button"
              className={s.configDangerBtn}
              onClick={() => {
                setApiKeyDraft('');
                setClearKey(true);
              }}
            >
              Clear
            </button>
          ) : clearKey ? (
            <button
              type="button"
              className={s.configGhostBtn}
              onClick={() => setClearKey(false)}
            >
              Undo
            </button>
          ) : null}
        </div>
        <p className={s.configHint}>
          Stored encrypted with AES-256-GCM under <code>.tmp/ai-providers/</code> (gitignored).
          The server never echoes raw keys back to the browser.
        </p>
      </div>

      <div className={s.configField}>
        <div className={s.configLabelRow}>
          <label className={s.configLabel} htmlFor={`url-${provider.id}`}>
            Base URL
          </label>
          {baseIsCustom ? (
            <button
              type="button"
              className={s.configInlineLink}
              onClick={() => setBaseUrl(defaultBase)}
            >
              Reset to official
            </button>
          ) : null}
        </div>
        <input
          id={`url-${provider.id}`}
          type="url"
          className={s.configInput}
          value={baseUrl}
          onChange={(e) => setBaseUrl(e.target.value)}
          placeholder={defaultBase}
          spellCheck={false}
        />
        <p className={s.configHint}>
          HTTPS required (plain <code>http://</code> allowed only for <code>localhost</code> /{' '}
          <code>127.0.0.1</code>).
        </p>
      </div>

      <div className={s.configField}>
        <div className={s.configLabelRow}>
          <span className={s.configLabel}>Allowed Models</span>
          <span className={s.configKeySource}>{models.length} enabled</span>
        </div>
        <div className={s.configModelChips}>
          {models.map((id) => (
            <span key={id} className={s.configModelChip}>
              <span>{id}</span>
              <button
                type="button"
                className={s.configModelChipRemove}
                aria-label={`Remove ${id}`}
                onClick={() => handleRemoveModel(id)}
              >
                <IconClose size={10} />
              </button>
            </span>
          ))}
        </div>
        <div className={s.configInputRow}>
          <input
            type="text"
            className={s.configInput}
            value={newModel}
            onChange={(e) => setNewModel(e.target.value)}
            onKeyDown={handleModelKeyDown}
            placeholder="Add model id (e.g. gpt-6.3-astra, claude-opus-5-6, deepseek-v4-pro)"
            spellCheck={false}
          />
          <Button size="sm" onClick={handleAddModel} disabled={!trimmedNewModel}>
            Add
          </Button>
        </div>
      </div>

      {formError ? (
        <div className={s.configBanner} data-tone="err" role="alert">
          {formError}
        </div>
      ) : null}

      {testResult ? (
        <div
          className={s.configBanner}
          data-tone={testResult.ok ? 'ok' : 'err'}
          role="status"
          data-provider-test-banner={provider.id}
        >
          {testResult.ok ? (
            <>
              Connected in <strong>{testResult.ms} ms</strong> · <code>{testResult.model}</code>
              {testResult.reply ? ` · reply: "${testResult.reply}"` : ''}
            </>
          ) : (
            <>
              {testResult.message}
              {testResult.ms > 0 ? ` (${testResult.ms} ms)` : ''}
            </>
          )}
        </div>
      ) : null}

      <div className={s.configActions}>
        <div className={s.configActionsLeft}>
          <Button
            size="sm"
            onClick={() => void handleTest()}
            disabled={testing || saving || resetting}
            data-provider-drawer-test={provider.id}
          >
            {testing ? 'Testing…' : 'Test connection'}
          </Button>
          {provider.hasRuntimeOverride ? (
            <button
              type="button"
              className={s.configDangerBtn}
              disabled={testing || saving || resetting}
              onClick={() => void handleReset()}
            >
              {resetting ? 'Resetting…' : 'Reset override'}
            </button>
          ) : null}
        </div>

        <div className={s.configActionsRight}>
          <Button size="sm" onClick={onClose} disabled={saving || resetting}>
            Close
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={() => void handleSave()}
            disabled={saving || testing || resetting}
            data-provider-save={provider.id}
          >
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </div>
    </div>
  );
}
