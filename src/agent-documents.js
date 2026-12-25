// Desktop-only Agent Client integration. Bundled alongside the theme controls.
const HTML = 'vault-html-browser-view';
const TITLE = 'Добавить выделение в черновик Agent Client';
const docFile = f => /^(?:html?|pdf)$/i.test(f?.extension || '');
const inputSelector = 'textarea.agent-client-chat-input-textarea';
const itemSelector = '.agent-client-mention-dropdown-item';
const notify = msg => new Notice(msg);

// Shared by the connected sidebars. Do not inspect paths until the first search,
// and keep only HTML/PDF file references (no contents or persistent index).
function documentIndex(vault) {
  let files;
  const refs = [];
  function update(file, deleted = false) {
    if (!files) return;
    // A single folder event can represent an entire subtree.
    if (Array.isArray(file.children)) { files = undefined; return; }
    if (!deleted && docFile(file)) files.add(file);
    else files.delete(file);
  }
  return {
    list() {
      if (!files) {
        files = new Set(vault.getFiles().filter(docFile));
        if (!refs.length) {
          refs.push(vault.on('create', file => update(file)));
          refs.push(vault.on('rename', file => update(file)));
          refs.push(vault.on('delete', file => update(file, true)));
        }
      }
      return files;
    },
    clear() {
      for (const ref of refs) vault.offref(ref);
      refs.length = 0;
      files = undefined;
    }
  };
}

// Limit the extra search results to the picker. Agent Client's separate resolver
// for @[[note]] must keep its Markdown-only index, especially for binary PDFs.
function searchWithDocuments(service, documents) {
  const search = service.searchNotes;
  const original = Object.getOwnPropertyDescriptor(service, 'searchNotes');
  let active = true;
  const wrapper = function (query) {
    // Another extension may wrap this method after us and restore it later.
    if (!active) return search.call(this, query);
    const copy = Object.create(service);
    copy.files = [...service.getAllFiles(), ...documents.list()];
    copy.convertToMetadata = file => {
      const meta = service.convertToMetadata(file);
      return docFile(file) ? { ...meta, name: file.name } : meta;
    };
    return search.call(copy, query);
  };
  service.searchNotes = wrapper;
  return () => {
    active = false;
    if (service.searchNotes !== wrapper) return;
    if (original) Object.defineProperty(service, 'searchNotes', original);
    else delete service.searchNotes;
  };
}

function chooseFile(event, row, view, vault) {
  if (!row) return;
  const path = row.querySelector('.agent-client-mention-dropdown-item-path')?.textContent;
  if (!path || !/\.(?:html?|pdf)$/i.test(path)) return;
  const name = row.querySelector('.agent-client-mention-dropdown-item-name')?.textContent;
  if (name !== path.split('/').pop()) return;
  const input = row.closest('.agent-client-chat-input-container')?.querySelector(inputSelector);
  if (!input) return;
  const end = input.selectionStart, before = input.value.slice(0, end);
  const match = /@(?:\[\[[^\]\n@]*|[^\s@\[\]]*)$/.exec(before);
  if (!match) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  const file = vault.getFileByPath(path);
  if (!docFile(file) || file.name !== name) return notify('Файл перемещён. Повторите поиск.');
  const draft = view.getInputState();
  if (!draft || !Array.isArray(draft.files) || draft.text !== input.value) {
    return notify('Черновик изменился. Повторите выбор.');
  }
  const full = vault.adapter.getFullPath?.(file.path);
  if (!full) return notify('Не удалось получить локальный путь.');
  const files = draft.files.slice();
  if (!files.some(f => f.kind === 'file' && f.path === full)) {
    if (files.length >= 10) return notify('В Agent Client можно прикрепить до 10 файлов.');
    files.push({
      id: crypto.randomUUID(), kind: 'file', name: file.name,
      path: full, size: file.stat.size,
      mimeType: /^pdf$/i.test(file.extension) ? 'application/pdf' : 'text/html'
    });
  }
  // With Cmd/Ctrl-click the same native list stays open for the next pick.
  if (event.type === 'click' && (event.metaKey || event.ctrlKey)) {
    view.setInputState({ ...draft, files });
    input.focus({ preventScroll: true });
    input.setSelectionRange(end, end);
    return;
  }
  const text = before.slice(0, match.index) + input.value.slice(end);
  // Let the native picker handle closing and keep its keyboard scope in sync.
  const win = input.ownerDocument.defaultView;
  const setter = Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype, 'value').set;
  setter.call(input, text);
  input.setSelectionRange(match.index, match.index);
  input.dispatchEvent(new win.Event('input', { bubbles: true }));
  view.setInputState({ ...draft, text, files });
  input.focus({ preventScroll: true });
  input.setSelectionRange(match.index, match.index);
}

function connect(view, vault, keymap, documents) {
  const service = view.vaultService;
  const root = view.getContainerEl?.();
  if (!root || !service?.searchNotes || !service.getAllFiles || !service.convertToMetadata ||
      !view.getInputState || !view.setInputState) return null;
  const win = root.ownerDocument?.defaultView;
  if (!win || !vault.getFileByPath || !vault.adapter?.getFullPath) return null;
  const restore = searchWithDocuments(service, documents);
  const click = e => {
    const row = e.target?.closest?.(itemSelector);
    if (row && root.contains(row)) chooseFile(e, row, view, vault);
  };
  let enterPicked = false;
  const key = e => {
    if (e.isComposing || !['Enter','Tab'].includes(e.key) ||
        !e.target?.matches?.(inputSelector) || !root.contains(e.target)) return;
    if (!e.repeat) enterPicked = false;
    if (enterPicked && e.repeat && e.key === 'Enter') {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    const box = e.target.closest('.agent-client-chat-input-container');
    chooseFile(e, box?.querySelector(itemSelector + '.agent-client-selected'), view, vault);
    if (e.key === 'Enter' && e.defaultPrevented) enterPicked = true;
  };
  // Obsidian dispatches the picker's key bindings before DOM listeners.
  // Only nest a scope while this input and its native menu are both active.
  let scope, input, box;
  const pop = () => {
    if (scope) keymap.popScope(scope);
    scope = null;
  };
  const sync = () => {
    if (!box?.querySelector('.agent-client-mention-dropdown') ||
        input !== root.ownerDocument.activeElement || !keymap?.getActiveScope || !Scope) {
      pop();
      return;
    }
    if (scope) return;
    scope = new Scope(keymap.getActiveScope());
    scope.register(null, null, e => {
      if (e.target !== input || !['Enter', 'Tab'].includes(e.key)) return;
      key(e);
      if (e.defaultPrevented) return false;
    });
    keymap.pushScope(scope);
  };
  const observer = new win.MutationObserver(sync);
  const blur = () => {
    observer.disconnect();
    pop();
    input = box = null;
  };
  const focus = () => {
    blur();
    const el = root.ownerDocument.activeElement;
    if (!root.contains(el) || !el?.matches?.(inputSelector)) return;
    input = el;
    box = input.closest('.agent-client-chat-input-container');
    if (!box) return;
    observer.observe(box, {childList: true});
    sync();
  };
  root.addEventListener('focusin', focus);
  root.addEventListener('focusout', blur);
  focus();
  win.addEventListener('click', click, true);
  win.addEventListener('keydown', key, true);
  return () => {
    root.removeEventListener('focusin', focus);
    root.removeEventListener('focusout', blur);
    blur();
    win.removeEventListener('click', click, true);
    win.removeEventListener('keydown', key, true);
    restore();
  };
}

function pdfSelection(view) {
  const root = view.contentEl;
  const s = root.ownerDocument.getSelection();
  if (!s?.rangeCount || s.isCollapsed) return;
  const r = s.getRangeAt(0);
  const page = node => {
    if (!root.contains(node)) return;
    const el = node.nodeType === 1 ? node : node.parentElement;
    return Number(el?.closest('.page[data-page-number]')?.dataset.pageNumber);
  };
  const first = page(r.startContainer), last = page(r.endContainer);
  if (!(first > 0 && last >= first)) return;
  return { text: s.toString(), pages: first === last ? String(first) : first + '–' + last };
}

async function htmlSelection(view) {
  const guest = view.guest, file = view.file;
  if (!guest?.isConnected || !view.ready) return;
  const url = new URL(guest.getURL());
  if (url.origin !== view.plugin.session?.origin) return;
  let path = decodeURIComponent(url.pathname.slice(1)).normalize('NFC');
  if (path.endsWith('/')) path += 'index.html';
  if (path !== file.path.normalize('NFC')) return;
  const text = await guest.executeJavaScript('window.getSelection()?.toString() || ""');
  if (guest === view.guest && file === view.file && guest.getURL() === url.href &&
      typeof text === 'string') return { text };
}

class AgentDocuments {
  constructor(owner) {
    this.owner = owner;
    this.app = owner.app;
    this.chats = new Map();
    this.documents = documentIndex(this.app.vault);
    this.actions = new Map();
    this.alive = true;
    const refresh = () => this.refresh();
    this.api = { version: 1, quote: (view, text) => this.quote(view, text) };
    owner.registerEvent(this.app.workspace.on('dnarts:agent-documents-api-v1', accept => {
      if (this.getRegistry()) accept(this.api);
    }));
    owner.addCommand({
      id: 'quote-selection', name: TITLE,
      checkCallback: checking => {
        const v = this.app.workspace.activeLeaf?.view;
        if (!this.getRegistry() || ![HTML, 'pdf'].includes(v?.getViewType())) return false;
        if (!checking) void this.quote(v);
        return true;
      }
    });
    owner.registerEvent(this.app.workspace.on('layout-change', refresh));
    owner.registerEvent(this.app.workspace.on('active-leaf-change', refresh));
    if (this.app.plugins?.on) owner.registerEvent(this.app.plugins.on('changed', refresh));
    this.app.workspace.onLayoutReady(refresh);
  }

  getRegistry() {
    const plugins = this.app.plugins?.plugins;
    // If the earlier standalone extension is enabled it owns these controls.
    if (!this.alive || !this.owner.settings.agentDocuments || plugins?.['agent-client-documents']) return;
    return plugins?.['agent-client']?.viewRegistry;
  }

  refresh() {
    if (!this.alive) return;
    const ws = this.app.workspace;
    const reg = this.getRegistry();
    if (reg !== this.registry) {
      this.unsubscribe?.();
      this.registry = reg;
      this.unsubscribe = reg?.subscribe?.(() => this.refresh());
      ws.trigger('dnarts:agent-documents-availability');
    }
    const chats = new Set((reg?.getAll?.() || []).filter(v => v.viewType === 'sidebar'));
    for (const [v, undo] of this.chats) {
      if (!chats.has(v)) { undo(); this.chats.delete(v); }
    }
    for (const v of chats) {
      if (this.chats.has(v)) continue;
      const undo = connect(v, this.app.vault, this.app.keymap, this.documents);
      if (undo) this.chats.set(v, undo);
    }
    if (!this.chats.size) this.documents.clear();
    const views = new Set(reg ? ws.getLeavesOfType('pdf').map(l => l.view) : []);
    for (const [v, button] of this.actions) {
      if (!views.has(v) || !button.parentNode) { button.remove(); this.actions.delete(v); }
    }
    for (const v of views) {
      if (this.actions.has(v) || !v.addAction) continue;
      const button = v.addAction('circle-help', TITLE, () => void this.quote(v));
      button.classList.add('dnarts-agent-quote');
      button.addEventListener('mousedown', e => e.preventDefault());
      this.actions.set(v, button);
    }
  }

  async quote(view, selection) {
    try {
      const file = view.file;
      if (!docFile(file) || !this.getRegistry()) return;
      const reg = this.getRegistry();
      const panes = () => reg.getAll().filter(v => v.viewType === 'sidebar');
      const pick = () => {
        const list = panes();
        return list.length === 1 ? list[0] : list.find(v => v === reg.getFocused?.());
      };
      let target = pick();
      let session = target?.getSessionId?.();
      const data = view.getViewType() === HTML
        ? (typeof selection === 'string' ? { text: selection } : await htmlSelection(view))
        : pdfSelection(view);
      if (reg !== this.getRegistry() || file !== view.file) return;
      if (!data?.text?.trim()) return notify(data?.pages || view.getViewType() === HTML
        ? 'Сначала выделите текст в документе.'
        : 'Выделите текст PDF. Если это скан, прикрепите файл через @.');
      // Capture the selection before opening a pane can move focus or collapse it.
      if (!target && !panes().length) {
        await this.app.plugins.plugins['agent-client'].activateView();
        for (let i=0; i<40 && this.getRegistry()===reg && !pick()?.getInputState?.(); i++)
          await new Promise(resolve => setTimeout(resolve, 50));
        if (this.getRegistry()!==reg || file!==view.file) return;
        target = pick();
        session = target?.getSessionId?.();
      }
      if (!target) return notify('Сначала выберите обычный чат Agent Client.');
      if (target.getSessionId?.() !== session || pick() !== target) {
        return notify('Чат изменился. Повторите выбор.');
      }
      const draft = target.getInputState();
      if (!draft) return notify('Чат ещё загружается.');
      // Prevent quoted @[[...]] literals from silently attaching additional notes.
      const source = file.path + (data.pages ? ', с. ' + data.pages : '');
      const quote = (source + '\n' + data.text.trim()).replace(/@\[\[/g, '@\u200b[[')
        .split(/\r?\n/).map(line => '> ' + line).join('\n');
      const text = draft.text + (draft.text ? '\n\n' : '') + quote + '\n\n';
      target.setInputState({ ...draft, text });
      const group = target.getContainerEl?.()?.closest('.workspace-tabs');
      if (this.owner.focusedTabGroup && group && group !== this.owner.focusedTabGroup)
        this.owner.setFocusPane(group);
      target.focus?.();
    } catch {
      notify('Не удалось добавить выделение. Проверьте просмотрщик и чат.');
    }
  }

  destroy() {
    this.alive = false;
    this.app.workspace.trigger('dnarts:agent-documents-availability');
    this.unsubscribe?.();
    this.registry = undefined;
    for (const undo of this.chats.values()) undo();
    for (const button of this.actions.values()) button.remove();
    this.chats.clear();
    this.documents.clear();
    this.actions.clear();
  }
}
