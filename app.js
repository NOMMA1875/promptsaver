/* ═══════════════════════════════════════════════
   PROMPT MANAGER – Vanilla JS Application Logic
   Persistence: localStorage
   ═══════════════════════════════════════════════ */

(() => {
    'use strict';

    // ── Constants ──
    const STORAGE_KEY = 'prompt_manager_prompts';
    const AUTOSAVE_MS = 400;               // debounce delay for auto-save

    // ── DOM refs ──
    const $list = document.getElementById('prompt-list');
    const $search = document.getElementById('search-input');
    const $count = document.getElementById('prompt-count');
    const $emptyState = document.getElementById('empty-state');
    const $editor = document.getElementById('editor');
    const $titleInput = document.getElementById('title-input');
    const $textarea = document.getElementById('prompt-textarea');
    const $charCount = document.getElementById('char-count');
    const $saveStatus = document.getElementById('save-status');
    const $btnNew = document.getElementById('btn-new');
    const $btnCopy = document.getElementById('btn-copy');
    const $btnDelete = document.getElementById('btn-delete');
    const $btnExport = document.getElementById('btn-export');
    const $btnImport = document.getElementById('btn-import');
    const $importFile = document.getElementById('import-file');
    const $toast = document.getElementById('toast');

    // ── State ──
    let prompts = [];   // { id, title, body, createdAt, updatedAt }
    let activeId = null;
    let saveTimer = null;

    // ══════════════════════════════════════════════
    // PERSISTENCE
    // ══════════════════════════════════════════════

    function load() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            prompts = raw ? JSON.parse(raw) : [];
        } catch { prompts = []; }
    }

    function persist() {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(prompts));
    }

    // ══════════════════════════════════════════════
    // RENDER
    // ══════════════════════════════════════════════

    function renderList(filter = '') {
        const q = filter.toLowerCase().trim();
        const filtered = q
            ? prompts.filter(p => p.title.toLowerCase().includes(q) || p.body.toLowerCase().includes(q))
            : prompts;

        $list.innerHTML = '';
        filtered.forEach(p => {
            const li = document.createElement('li');
            li.className = 'prompt-item' + (p.id === activeId ? ' active' : '');
            li.textContent = p.title || 'Bez naslova';
            li.dataset.id = p.id;
            li.addEventListener('click', () => selectPrompt(p.id));
            $list.appendChild(li);
        });

        $count.textContent = `${prompts.length} prompt${prompts.length === 1 ? '' : 'ova'}`;
    }

    function showEditor(prompt) {
        $emptyState.style.display = 'none';
        $editor.style.display = 'flex';
        $titleInput.value = prompt.title;
        $textarea.value = prompt.body;
        updateCharCount();
        setSaveStatus('saved');
    }

    function showEmptyState() {
        $editor.style.display = 'none';
        $emptyState.style.display = 'flex';
    }

    function updateCharCount() {
        const len = $textarea.value.length;
        $charCount.textContent = `${len} karakter${len === 1 ? '' : 'a'}`;
    }

    function setSaveStatus(state) {
        if (state === 'saving') {
            $saveStatus.textContent = 'Čuvanje…';
            $saveStatus.style.color = 'var(--text-muted)';
        } else {
            $saveStatus.textContent = 'Sačuvano ✓';
            $saveStatus.style.color = 'var(--success)';
        }
    }

    // ══════════════════════════════════════════════
    // ACTIONS
    // ══════════════════════════════════════════════

    function selectPrompt(id) {
        activeId = id;
        const p = prompts.find(x => x.id === id);
        if (p) showEditor(p);
        renderList($search.value);
    }

    function createPrompt() {
        const p = {
            id: crypto.randomUUID(),
            title: '',
            body: '',
            createdAt: Date.now(),
            updatedAt: Date.now()
        };
        prompts.unshift(p);
        persist();
        selectPrompt(p.id);
        $titleInput.focus();
        toast('Novi prompt kreiran');
    }

    function deletePrompt() {
        if (!activeId) return;
        const idx = prompts.findIndex(x => x.id === activeId);
        if (idx === -1) return;

        const title = prompts[idx].title || 'Bez naslova';
        prompts.splice(idx, 1);
        persist();
        activeId = null;
        showEmptyState();
        renderList($search.value);
        toast(`"${title}" je obrisan`);
    }

    function autoSaveField() {
        if (!activeId) return;
        const p = prompts.find(x => x.id === activeId);
        if (!p) return;

        setSaveStatus('saving');
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => {
            p.title = $titleInput.value.trim();
            p.body = $textarea.value;
            p.updatedAt = Date.now();
            persist();
            renderList($search.value);
            setSaveStatus('saved');
        }, AUTOSAVE_MS);
    }

    // ── Copy ──
    async function copyToClipboard() {
        const text = $textarea.value;
        if (!text) { toast('Nema teksta za kopiranje'); return; }
        try {
            await navigator.clipboard.writeText(text);
            toast('Prompt je kopiran u clipboard ✓');

            // visual pulse on button
            $btnCopy.classList.add('pulse');
            setTimeout(() => $btnCopy.classList.remove('pulse'), 600);
        } catch {
            // fallback
            $textarea.select();
            document.execCommand('copy');
            toast('Prompt je kopiran (fallback) ✓');
        }
    }

    // ── Export ──
    function exportAll() {
        if (!prompts.length) { toast('Nema promptova za eksport'); return; }
        const data = JSON.stringify(prompts, null, 2);
        const blob = new Blob([data], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `prompts_${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        toast(`${prompts.length} prompt(ov)a eksportovano`);
    }

    // ── Import ──
    function importFile(file) {
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const incoming = JSON.parse(reader.result);
                if (!Array.isArray(incoming)) throw new Error();

                let added = 0;
                incoming.forEach(item => {
                    if (!item.body && !item.title) return;
                    prompts.unshift({
                        id: crypto.randomUUID(),
                        title: item.title || 'Importovan prompt',
                        body: item.body || '',
                        createdAt: item.createdAt || Date.now(),
                        updatedAt: Date.now()
                    });
                    added++;
                });
                persist();
                renderList($search.value);
                toast(`${added} prompt(ov)a importovano`);
            } catch {
                toast('Greška pri čitanju fajla');
            }
        };
        reader.readAsText(file);
    }

    // ── Toast ──
    function toast(msg) {
        $toast.textContent = msg;
        $toast.classList.add('show');
        setTimeout(() => $toast.classList.remove('show'), 2400);
    }

    // ══════════════════════════════════════════════
    // EVENT BINDINGS
    // ══════════════════════════════════════════════

    $btnNew.addEventListener('click', createPrompt);
    $btnCopy.addEventListener('click', copyToClipboard);
    $btnDelete.addEventListener('click', deletePrompt);
    $btnExport.addEventListener('click', exportAll);
    $btnImport.addEventListener('click', () => $importFile.click());
    $importFile.addEventListener('change', e => {
        if (e.target.files[0]) importFile(e.target.files[0]);
        e.target.value = '';
    });

    $titleInput.addEventListener('input', () => { autoSaveField(); });
    $textarea.addEventListener('input', () => { updateCharCount(); autoSaveField(); });

    $search.addEventListener('input', () => renderList($search.value));

    // Keyboard shortcuts
    document.addEventListener('keydown', e => {
        // Ctrl/Cmd + S  → force save (prevent default)
        if ((e.ctrlKey || e.metaKey) && e.key === 's') {
            e.preventDefault();
            autoSaveField();
        }
        // Ctrl/Cmd + Shift + C → copy prompt
        if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'C') {
            e.preventDefault();
            copyToClipboard();
        }
        // Ctrl/Cmd + N → new prompt
        if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
            e.preventDefault();
            createPrompt();
        }
    });

    // ── Init ──
    load();
    renderList();
    if (prompts.length) {
        selectPrompt(prompts[0].id);
    }
})();
