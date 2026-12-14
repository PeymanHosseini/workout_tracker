import { useEffect, useRef, useState } from 'react';
import { withinRule } from '../lib/calc';
import { RESTING_KCAL_RULE } from '../lib/constants';
import type { HealthSettingsStore, SyncKey } from '../lib/health-store';
import { useT } from '../lib/i18n-context';
import { NumberInput } from './NumberInput';
import { Btn } from './ui';

const inputClass =
  'w-24 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 px-2 py-1.5 text-right text-sm tabular-nums text-zinc-900 dark:text-zinc-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500/30';

const rowClass = 'px-4 py-3';

/**
 * Settings → Apple Health. The rows of one settings group: the resting kcal that burn is built
 * from, the sync keys an iPhone posts with, and how to set up Health Auto Export.
 * Loaded each time the panel opens, so "last sync" is current.
 */
export function HealthSync({ store, open }: { store: HealthSettingsStore; open: boolean }) {
  const { t, language } = useT();
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [resting, setResting] = useState('');
  const [keys, setKeys] = useState<SyncKey[]>([]);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  const [copied, setCopied] = useState<'key' | 'url' | null>(null);
  const [endpoint, setEndpoint] = useState('');
  const restingTimer = useRef<number | null>(null);
  const savedResting = useRef('');

  // Resolved after mount: there's no `window` while the page is rendered on the server.
  useEffect(() => setEndpoint(`${window.location.origin}/api/health/ingest`), []);

  useEffect(() => {
    if (!open) {
      // A key is shown once: closing the panel puts it away for good.
      setNewKey(null);
      setNote(null);
      return;
    }
    let cancelled = false;
    setStatus('loading');
    store
      .load()
      .then((settings) => {
        if (cancelled) return;
        setResting(settings.restingKcal);
        savedResting.current = settings.restingKcal;
        setKeys(settings.keys);
        setStatus('ready');
      })
      .catch(() => !cancelled && setStatus('error'));
    return () => {
      cancelled = true;
    };
  }, [open, store]);

  useEffect(
    () => () => {
      if (restingTimer.current) window.clearTimeout(restingTimer.current);
    },
    [],
  );

  function changeResting(value: string) {
    setResting(value);
    setNote(null);
    if (restingTimer.current) window.clearTimeout(restingTimer.current);
    // Saved once typing pauses, and only a value the database accepts (or blank).
    if (value !== '' && !withinRule(value, RESTING_KCAL_RULE)) return;
    restingTimer.current = window.setTimeout(() => {
      restingTimer.current = null;
      if (value === savedResting.current) return;
      store
        .setRestingKcal(value)
        .then(() => {
          savedResting.current = value;
          setNote({ text: t('health.saved') });
        })
        .catch(() => setNote({ text: t('health.failed'), error: true }));
    }, 800);
  }

  async function reloadKeys() {
    try {
      setKeys((await store.load()).keys);
    } catch {
      // The list catches up next time the panel opens.
    }
  }

  async function connect() {
    setBusy(true);
    setNote(null);
    try {
      setNewKey(await store.createKey(t('health.keyDefaultName')));
      await reloadKeys();
    } catch {
      setNote({ text: t('health.failed'), error: true });
    } finally {
      setBusy(false);
    }
  }

  async function revoke(key: SyncKey) {
    if (!window.confirm(t('health.revokeConfirm'))) return;
    setBusy(true);
    try {
      await store.revokeKey(key.id);
      await reloadKeys();
    } catch {
      setNote({ text: t('health.failed'), error: true });
    } finally {
      setBusy(false);
    }
  }

  async function copy(what: 'key' | 'url', text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      window.setTimeout(() => setCopied((now) => (now === what ? null : now)), 1500);
    } catch {
      // No clipboard access (older Safari, insecure context): the text is selectable instead.
    }
  }

  const when = (iso: string) =>
    new Date(iso).toLocaleString(language, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  if (status === 'loading') {
    return <p className={`${rowClass} text-xs text-zinc-500`}>…</p>;
  }
  if (status === 'error') {
    return <p className={`${rowClass} text-xs text-red-600 dark:text-red-400`}>{t('health.loadFailed')}</p>;
  }

  return (
    <>
      <div className={`${rowClass} flex items-center justify-between gap-4`}>
        <div className="min-w-0">
          <label htmlFor="resting-kcal" className="text-sm font-medium">
            {t('health.resting')}
          </label>
          <p className="mt-0.5 text-xs text-zinc-500">{t('health.restingHint')}</p>
        </div>
        <NumberInput
          id="resting-kcal"
          rule={RESTING_KCAL_RULE}
          value={resting}
          onValueChange={changeResting}
          placeholder="1800"
          className={`${inputClass} shrink-0`}
        />
      </div>

      {keys.map((key) => (
        <div key={key.id} className={`${rowClass} flex items-center justify-between gap-4`}>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">
              {key.name} <span className="font-mono text-xs text-zinc-500">{key.hint}…</span>
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">
              {key.lastUsedAt ? t('health.lastUsed', { when: when(key.lastUsedAt) }) : t('health.neverUsed')}
            </p>
          </div>
          <Btn size="sm" variant="danger" disabled={busy} onClick={() => revoke(key)}>
            {t('health.revoke')}
          </Btn>
        </div>
      ))}

      {newKey && (
        <div className={`${rowClass} space-y-3`}>
          <div>
            <p className="text-sm font-medium">{t('health.newKeyTitle')}</p>
            <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-400">{t('health.newKeyWarning')}</p>
          </div>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 select-all break-all rounded-md bg-zinc-100 px-2 py-1.5 font-mono text-xs dark:bg-zinc-800">
              {newKey}
            </code>
            <Btn size="sm" onClick={() => copy('key', newKey)}>
              {copied === 'key' ? t('health.copied') : t('health.copy')}
            </Btn>
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-500">{t('health.endpoint')}</p>
            <div className="mt-1 flex items-center gap-2">
              <code className="min-w-0 flex-1 select-all break-all rounded-md bg-zinc-100 px-2 py-1.5 font-mono text-xs dark:bg-zinc-800">
                {endpoint}
              </code>
              <Btn size="sm" onClick={() => copy('url', endpoint)}>
                {copied === 'url' ? t('health.copied') : t('health.copy')}
              </Btn>
            </div>
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-500">{t('health.setupTitle')}</p>
            <ol className="mt-1 list-decimal space-y-1 pl-4 text-xs text-zinc-600 dark:text-zinc-400">
              <li>{t('health.step1')}</li>
              <li>{t('health.step2')}</li>
              <li>{t('health.step3')}</li>
              <li>{t('health.step4')}</li>
              <li>{t('health.step5')}</li>
            </ol>
          </div>
        </div>
      )}

      {!newKey && (
        <button
          type="button"
          onClick={connect}
          disabled={busy}
          className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors hover:bg-zinc-100/70 disabled:opacity-50 dark:hover:bg-zinc-800/60"
        >
          <div className="min-w-0">
            <p className="text-sm font-medium text-blue-600 dark:text-blue-400">
              {keys.length ? t('health.addAnother') : t('health.connect')}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">{t('health.connectHint')}</p>
          </div>
        </button>
      )}

      <p className={`${rowClass} text-xs ${note?.error ? 'text-red-600 dark:text-red-400' : 'text-zinc-500'}`}>
        {note ? note.text : t('health.manualWins')}
      </p>
    </>
  );
}
