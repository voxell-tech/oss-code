// Hamlet's additions to the workbench page: the folder's place on disk
// under the tree, and "Add to chat": a selection in a file, or a box on
// a page a viewer shows, handed to the window Hamlet draws the page in,
// which asks what to send and sends it into the chat.
//
// The window hears them through `window.cef.emit`, which Hamlet's web
// view defines; in a plain browser the buttons do nothing.
(function () {
	'use strict';

	const folder = new URL(location.href).searchParams.get('folder') || '';

	function shortPath(path) {
		return path.replace(/^\/home\/[^/]+/, '~').replace(/^\/root(?=\/|$)/, '~');
	}

	function emit(ask) {
		if (window.cef && typeof window.cef.emit === 'function') {
			window.cef.emit({ hamletContext: ask });
		}
	}

	/** The open file's path in the folder: the window's title, set to
	 * `${activeEditorMedium}` by the product's defaults. */
	function openPath() {
		const title = document.title.trim();
		return title && !title.includes('Visual Studio Code') ? title : '';
	}

	function icon(paths) {
		return '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + paths + '</svg>';
	}
	const CHAT = icon('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M12 7v6"/><path d="M9 10h6"/>');
	const CROP = icon('<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>');

	function button(className, html, title, act) {
		const node = document.createElement('button');
		node.className = 'hamlet-add ' + className;
		node.type = 'button';
		node.innerHTML = html;
		node.title = title;
		node.hidden = true;
		// Keeps the editor's selection: a press that took focus would not.
		node.addEventListener('mousedown', event => event.preventDefault());
		node.addEventListener('click', event => {
			event.preventDefault();
			act();
		});
		return node;
	}

	// ---------- the folder under the tree ----------

	function showFolder() {
		const sidebar = document.querySelector('.monaco-workbench .part.sidebar > .content');
		if (!sidebar || !folder || sidebar.querySelector('.hamlet-folder')) {
			return;
		}
		const line = document.createElement('div');
		line.className = 'hamlet-folder';
		line.textContent = shortPath(folder);
		line.title = folder;
		sidebar.appendChild(line);
	}

	// ---------- a selection in a file ----------

	let lines = null;
	const addLines = button('hamlet-add-lines', CHAT + '<span>Add to chat</span>', 'Add these lines to the chat', async () => {
		if (!lines) {
			return;
		}
		const { path, start, end } = lines;
		let text = '';
		try {
			const response = await fetch(new URL('vscode-remote-resource?path=' + encodeURIComponent(folder + '/' + path), location.href));
			if (response.ok) {
				text = await response.text();
			}
		} catch {
			// The window reads nothing and says so.
		}
		emit({ kind: 'lines', folder, path, start, end, text });
	});

	/** The lines selected in the open editor, and where the selection
	 * ends on screen, or null. */
	function selection() {
		const editor = document.querySelector('.part.editor .monaco-editor');
		if (!editor) {
			return null;
		}
		const marks = [...editor.querySelectorAll('.view-overlays .selected-text')];
		if (!marks.length) {
			return null;
		}
		const numbers = new Map();
		for (const line of editor.querySelectorAll('.margin-view-overlays > div')) {
			const number = parseInt(line.textContent, 10);
			if (!Number.isNaN(number)) {
				numbers.set(line.style.top, number);
			}
		}
		const rows = marks
			.map(mark => ({ mark, number: numbers.get(mark.parentElement.style.top) }))
			.filter(row => row.number !== undefined)
			.sort((a, b) => a.number - b.number);
		if (!rows.length) {
			return null;
		}
		const last = rows[rows.length - 1];
		const box = last.mark.getBoundingClientRect();
		// Ends at the start of a line: the line it ends on is not chosen.
		const end = rows.length > 1 && box.width < 2 ? rows[rows.length - 2] : last;
		const endBox = end.mark.getBoundingClientRect();
		const view = editor.getBoundingClientRect();
		// Past the end of the line's words, so it covers none of them.
		const text = [...editor.querySelectorAll('.view-lines > .view-line')]
			.find(line => line.style.top === end.mark.parentElement.style.top);
		const words = text && text.firstElementChild ? text.firstElementChild.getBoundingClientRect().right : endBox.right;
		return {
			start: rows[0].number,
			end: end.number,
			x: Math.min(Math.max(endBox.right, words) + 16, view.right - 140),
			y: endBox.top + endBox.height / 2,
			visible: endBox.bottom > view.top && endBox.top < view.bottom,
		};
	}

	function placeLines() {
		const found = selection();
		const path = openPath();
		if (!found || !found.visible || !path) {
			lines = null;
			addLines.hidden = true;
			return;
		}
		lines = { path, start: found.start, end: found.end };
		addLines.hidden = false;
		addLines.style.left = found.x + 'px';
		addLines.style.top = found.y + 'px';
	}

	// ---------- a box on a page a viewer shows ----------

	const VIEWED = /\.(pdf|png|jpe?g|gif|bmp|webp|avif|svg|ico|tiff?)$/i;

	const addRegion = button('hamlet-add-region', CROP, 'Draw a box to add to the chat', () => {
		const path = openPath();
		const view = document.querySelector('.part.editor > .content');
		if (!path || !view) {
			return;
		}
		const box = view.getBoundingClientRect();
		emit({
			kind: 'region',
			folder,
			path,
			x: box.left,
			y: box.top,
			width: box.width,
			height: box.height,
		});
	});

	function placeRegion() {
		const path = openPath();
		const view = document.querySelector('.part.editor > .content');
		const shown = view && VIEWED.test(path);
		addRegion.hidden = !shown;
		if (shown) {
			const box = view.getBoundingClientRect();
			addRegion.style.left = (box.right - 52) + 'px';
			addRegion.style.top = (box.top + 16) + 'px';
		}
	}

	// ---------- keeping them in place ----------

	let queued = false;
	function update() {
		if (queued) {
			return;
		}
		queued = true;
		requestAnimationFrame(() => {
			queued = false;
			showFolder();
			// Inside the workbench, whose colours they take.
			const workbench = document.querySelector('.monaco-workbench');
			if (workbench && addLines.parentElement !== workbench) {
				workbench.append(addLines, addRegion);
			}
			placeLines();
			placeRegion();
		});
	}

	for (const kind of ['mouseup', 'keyup', 'wheel', 'resize']) {
		window.addEventListener(kind, update, { capture: true, passive: true });
	}
	new MutationObserver(update).observe(document.documentElement, { childList: true, subtree: true });
	setInterval(update, 1000);
})();
