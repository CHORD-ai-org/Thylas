import { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import { EditorState, Prec } from '@codemirror/state';
import { EditorView, keymap, placeholder } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { markdown } from '@codemirror/lang-markdown';
import { autocompletion, type Completion, type CompletionContext, type CompletionResult } from '@codemirror/autocomplete';

export type NoteEditorHandle = {
  /** Replaces the document without emitting a change (used when loading theirs). */
  replaceBody: (text: string) => void;
  focus: () => void;
};

type Props = {
  initialBody: string;
  onChange: (body: string) => void;
  /** Esc leaves the editor. Without this, Tab indents and the keyboard is trapped. */
  onEscape: () => void;
  /** Titles this note is allowed to link to; the `[[` picker reads it on demand. */
  linkTitles: string[];
};

const SLASH_COMMANDS: ReadonlyArray<{
  label: string;
  detail: string;
  insert: string;
  cursorOffset?: number;
}> = [
  { label: 'Heading 2', detail: 'Section heading', insert: '## ' },
  { label: 'Bullet list', detail: 'Create a simple list', insert: '- ' },
  { label: 'To-do', detail: 'Track a checklist item', insert: '- [ ] ' },
  { label: 'Quote', detail: 'Capture a quote or callout', insert: '> ' },
  { label: 'Code block', detail: 'Monospace snippet', insert: '```\n\n```', cursorOffset: 4 },
  { label: 'Divider', detail: 'Subtle horizontal break', insert: '---\n' },
  { label: 'Link note', detail: 'Insert [[ wiki-link', insert: '[[' },
];

/**
 * `/` at line start (or after whitespace) opens a real Notion-style block
 * command menu so the `Type / for commands...` prompt is genuinely interactive.
 */
function slashCompletion(context: CompletionContext): CompletionResult | null {
  const before = context.matchBefore(/(?:^|\s)\/([a-z0-9 -]*)$/i);
  if (!before) return null;
  const slashIndex = before.text.lastIndexOf('/');
  const from = before.from + slashIndex;
  const typed = before.text.slice(slashIndex + 1).trim().toLowerCase();

  const options: Completion[] = SLASH_COMMANDS.filter(
    (cmd) =>
      typed === '' ||
      cmd.label.toLowerCase().includes(typed) ||
      cmd.detail.toLowerCase().includes(typed),
  ).map((cmd) => ({
    label: cmd.label,
    detail: cmd.detail,
    type: 'text',
    apply: (view: EditorView, _completion: Completion, _from: number, to: number) => {
      const anchor = from + (cmd.cursorOffset ?? cmd.insert.length);
      view.dispatch({
        changes: { from, to, insert: cmd.insert },
        selection: { anchor },
      });
    },
  }));

  if (options.length === 0) return null;
  return { from, options, filter: false };
}

/**
 * `[[` opens a picker over the titles in this note's own scope. The closing
 * brackets are inserted with the title, because a picker that leaves the token
 * half-written is a picker that makes you finish its job.
 */
function wikiCompletion(getTitles: () => string[]) {
  return (context: CompletionContext): CompletionResult | null => {
    const before = context.matchBefore(/\[\[([^\]|\n]*)$/);
    if (!before) return null;
    const typed = before.text.slice(2).toLowerCase();
    const options = getTitles()
      .filter((title) => title.toLowerCase().includes(typed))
      .slice(0, 8)
      .map((title) => ({
        label: title,
        type: 'text',
        apply: (view: EditorView, _completion: unknown, from: number, to: number) => {
          const insert = `${title}]]`;
          view.dispatch({
            changes: { from, to, insert },
            selection: { anchor: from + insert.length },
          });
        },
      }));
    if (options.length === 0) return null;
    return { from: before.from + 2, options, filter: false };
  };
}

function buildSlashPlaceholder(): HTMLElement {
  const wrap = document.createElement('span');
  wrap.className = 'cm-notion-placeholder';
  wrap.append('Type ');
  const kbd = document.createElement('kbd');
  kbd.className = 'cm-notion-kbd';
  kbd.textContent = '/';
  wrap.append(kbd);
  wrap.append(' for commands...');
  return wrap;
}

/**
 * Notion-styled Markdown editor in the exact same sans-serif measure as the
 * reader so switching between reading and writing causes zero visual jump.
 */
export const NoteEditor = forwardRef<NoteEditorHandle, Props>(function NoteEditor(
  { initialBody, onChange, onEscape, linkTitles },
  ref,
) {
  const host = useRef<HTMLDivElement | null>(null);
  const view = useRef<EditorView | null>(null);

  const change = useRef(onChange);
  change.current = onChange;
  const escape = useRef(onEscape);
  escape.current = onEscape;
  const titles = useRef(linkTitles);
  titles.current = linkTitles;

  useEffect(() => {
    if (!host.current) return;
    const theme = EditorView.theme({
      '&': {
        fontSize: '17px',
        lineHeight: '29px',
        color: 'var(--ink)',
        backgroundColor: 'transparent',
        minHeight: '320px',
      },
      '&.cm-focused': { outline: 'none' },
      '.cm-scroller': {
        fontFamily: 'var(--serif)',
        fontOpticalSizing: 'auto',
        lineHeight: '29px',
        overflow: 'visible',
        backgroundColor: 'transparent',
      },
      '.cm-content': {
        padding: '0',
        caretColor: 'var(--ink)',
        backgroundColor: 'transparent',
      },
      '.cm-gutters': { backgroundColor: 'transparent', border: 'none' },
      '.cm-line': { padding: '0' },
      '.cm-cursor': { borderLeftColor: 'var(--ink)', borderLeftWidth: '1.5px' },
      '.cm-selectionBackground, ::selection': {
        backgroundColor: 'color-mix(in srgb, var(--ink) 16%, transparent)',
      },
      '&.cm-focused .cm-selectionBackground': {
        backgroundColor: 'color-mix(in srgb, var(--ink) 20%, transparent)',
      },
      '.cm-activeLine': { backgroundColor: 'transparent' },
      '.cm-placeholder': { color: 'var(--ink-3)', display: 'inline-flex', alignItems: 'center' },
      '.cm-notion-placeholder': {
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        color: 'var(--ink-3)',
        opacity: '0.78',
      },
      '.cm-notion-kbd': {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: '20px',
        height: '20px',
        padding: '0 5px',
        borderRadius: '5px',
        backgroundColor: 'transparent',
        border: '1px solid var(--line-strong)',
        fontFamily: 'var(--mono)',
        fontSize: '11.5px',
        lineHeight: '1',
        color: 'var(--ink-3)',
      },
      /* Matte floating slash / wiki autocomplete menu */
      '.cm-tooltip.cm-tooltip-autocomplete': {
        marginTop: '6px',
        padding: '6px',
        border: '1px solid var(--line)',
        borderRadius: '12px',
        backgroundColor: 'var(--bg-float)',
        boxShadow: '0 18px 44px -14px rgba(0, 0, 0, 0.72)',
        fontFamily: 'var(--ui)',
        minWidth: '228px',
      },
      '.cm-tooltip.cm-tooltip-autocomplete > ul': {
        fontFamily: 'var(--ui)',
        maxHeight: '260px',
      },
      '.cm-tooltip.cm-tooltip-autocomplete > ul > li': {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px',
        padding: '7px 10px',
        borderRadius: '8px',
        color: 'var(--ink-2)',
        fontSize: '13px',
      },
      '.cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]': {
        backgroundColor: 'var(--tint-hover)',
        color: 'var(--ink)',
      },
      '.cm-completionDetail': {
        fontSize: '11.5px',
        fontStyle: 'normal',
        color: 'var(--ink-3)',
      },
    });

    const instance = new EditorView({
      state: EditorState.create({
        doc: initialBody,
        extensions: [
          history(),
          markdown(),
          EditorView.lineWrapping,
          theme,
          placeholder(buildSlashPlaceholder()),
          EditorView.contentAttributes.of({
            'aria-label': 'Note body, Markdown',
            'aria-multiline': 'true',
            spellcheck: 'true',
          }),
          Prec.highest(
            keymap.of([
              {
                key: 'Escape',
                run: () => {
                  escape.current();
                  return true;
                },
              },
            ]),
          ),
          keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
          autocompletion({
            override: [slashCompletion, wikiCompletion(() => titles.current)],
            icons: false,
            activateOnTyping: true,
          }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) change.current(update.state.doc.toString());
          }),
        ],
      }),
      parent: host.current,
    });
    view.current = instance;
    return () => {
      instance.destroy();
      view.current = null;
    };
  }, []);

  useImperativeHandle(ref, () => ({
    replaceBody(text: string) {
      const instance = view.current;
      if (!instance || instance.state.doc.toString() === text) return;
      instance.dispatch({ changes: { from: 0, to: instance.state.doc.length, insert: text } });
    },
    focus() {
      view.current?.focus();
    },
  }));

  return <div className="cm-host" ref={host} />;
});
