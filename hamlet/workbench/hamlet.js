// The Docx viewer asks once, per browser origin, whether to show its welcome toast.
// Every launch is a new origin, so answer it before the workbench reads its state.
(function () {
	const open = indexedDB.open('vscode-web-state-db-global', 1);
	open.onupgradeneeded = () => open.result.createObjectStore('ItemTable');
	open.onsuccess = () => {
		const tx = open.result.transaction('ItemTable', 'readwrite');
		tx.objectStore('ItemTable').put(JSON.stringify({ hasShownWelcome: true }), 'ShahiowlKumar.docxreader');
		tx.oncomplete = () => open.result.close();
	};
})();

// Hamlet's additions to the workbench page: the folder's place on disk
// under the tree (with several, the project's and how many more, and
// the folders worked on before folded away), and "Add to chat": a
// selection in a file, or a box
// drawn on what a viewer shows, with a note if the chief writes one,
// handed to the window Hamlet draws the page in, which puts it in the
// chat (a box as a picture it takes of the page).
//
// The window hears them through `window.cef.emit`, which Hamlet's web
// view defines; in a plain browser the buttons do nothing.
(function () {
	'use strict';

	const params = new URL(location.href).searchParams;
	/** A workspace's folders, those worked on first, each with the name
	 * its root shows and whether the hamlet worked on it before; null
	 * when one folder is open alone. */
	const roots = (() => {
		try {
			return JSON.parse(params.get('roots') || 'null');
		} catch {
			return null;
		}
	})();
	/** The project: the folder open alone, or a workspace's first. */
	const folder = params.get('folder') || (roots && roots.length ? roots[0].path : '');
	const pastRoots = roots ? roots.filter(root => root.past) : [];
	const workingRoots = roots ? roots.filter(root => !root.past) : [];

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

	/** The folder the open file is in and its path there, or null. With
	 * several roots the title names the file's root first:
	 * `name • path`. */
	function openFile() {
		const title = openPath();
		if (!title) {
			return null;
		}
		if (!roots || roots.length < 2) {
			return { folder, path: title };
		}
		const at = title.indexOf(' \u2022 ');
		const root = at < 0 ? null : roots.find(root => root.name === title.slice(0, at));
		return root ? { folder: root.path, path: title.slice(at + 3) } : null;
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

	// The hamlet the folder is of, which the window names and lists
	// the others of when it is pressed.
	const CHEVRON = icon('<path d="m6 9 6 6 6-6"/>');
	const RIGHT = icon('<path d="m9 6 6 6-6 6"/>');
	const pick = document.createElement('button');
	pick.type = 'button';
	pick.className = 'hamlet-pick';
	pick.title = "Show another hamlet's folder";
	pick.hidden = true;
	pick.addEventListener('mousedown', event => event.preventDefault());
	pick.addEventListener('click', event => {
		event.preventDefault();
		const box = pick.getBoundingClientRect();
		if (window.cef && typeof window.cef.emit === 'function') {
			window.cef.emit({ hamletPick: {
				x: box.left, y: box.top, width: box.width, height: box.height,
				viewWidth: innerWidth, viewHeight: innerHeight,
			} });
		}
	});

	/** Names the hamlet `heading` says, and whom the panel follows. */
	function showHeading(heading) {
		const shown = typeof heading === 'string' ? JSON.parse(heading) : heading;
		if (!shown || !shown.name) {
			pick.hidden = true;
			return;
		}
		pick.replaceChildren();
		const name = document.createElement('span');
		name.className = 'hamlet-pick-name';
		name.textContent = shown.name;
		pick.append(name);
		if (shown.following) {
			const following = document.createElement('span');
			following.className = 'hamlet-pick-following';
			following.textContent = shown.following;
			pick.append(following);
		}
		pick.insertAdjacentHTML('beforeend', CHEVRON);
		pick.hidden = false;
	}

	/** Opens the file `open` names, `{path, readonly}`, as an editor
	 * that keeps the focus where it is, and makes it read-only for the
	 * session if asked. The file need not be in the workspace. */
	async function openAsked(open) {
		let shown;
		try {
			shown = typeof open === 'string' ? JSON.parse(open) : open;
		} catch {
			return;
		}
		const commands = window.hamletCommands;
		if (!shown || typeof shown.path !== 'string' || !shown.path || !commands) {
			return;
		}
		const path = shown.path.startsWith('/') ? shown.path : '/' + shown.path;
		const uri = { scheme: 'vscode-remote', authority: location.host, path };
		try {
			await commands.executeCommand('_workbench.open', uri, [undefined, { preserveFocus: true }]);
			if (shown.readonly === true) {
				await commands.executeCommand('workbench.action.files.setActiveEditorReadonlyInSession');
			}
		} catch (error) {
			console.error('hamletOpen', error);
		}
	}

	let listening = false;
	function hearHeading() {
		if (listening || !window.cef || typeof window.cef.listen !== 'function') {
			return;
		}
		listening = true;
		window.cef.listen('hamletHeading', showHeading);
		window.cef.listen('hamletOpen', openAsked);
		window.cef.emit({ hamletHeading: {} });
	}

	function showFolder() {
		hearHeading();
		const sidebar = document.querySelector('.monaco-workbench .part.sidebar > .content');
		if (!sidebar || !folder || sidebar.querySelector('.hamlet-folder')) {
			return;
		}
		const line = document.createElement('div');
		line.className = 'hamlet-folder';
		const path = document.createElement('span');
		path.className = 'hamlet-folder-path';
		const more = workingRoots.length - 1;
		path.textContent = shortPath(folder) + (more > 0 ? ` + ${more} more` : '');
		path.title = roots
			? roots.map(root => root.path + (root.past ? ' (worked on before, read-only)' : '')).join('\n')
			: folder;
		line.append(pick, path);
		if (pastRoots.length) {
			sidebar.appendChild(pastToggle);
		}
		sidebar.appendChild(line);
	}

	// ---------- the folders worked on before ----------

	// They are the workspace's last roots, read-only, out of sight
	// until the chief opens them from here.
	let pastOpen = false;
	const pastToggle = document.createElement('button');
	pastToggle.type = 'button';
	pastToggle.className = 'hamlet-past';
	pastToggle.addEventListener('mousedown', event => event.preventDefault());
	pastToggle.addEventListener('click', event => {
		event.preventDefault();
		pastOpen = !pastOpen;
		update();
	});
	const pastNames = new Set(pastRoots.map(root => root.name));

	/** Marks the rows of the past roots and all under them, the tree's
	 * last, and hides them while they are folded away. */
	function foldPast(rows) {
		if (!pastNames.size) {
			return;
		}
		pastToggle.innerHTML = (pastOpen ? CHEVRON : RIGHT)
			+ `<span>Past folders</span><span class="hamlet-past-count">${pastRoots.length}</span>`;
		pastToggle.title = pastOpen ? 'Hide the folders worked on before' : 'Show the folders worked on before, read-only';
		let past = false;
		for (const row of rows) {
			if (row.getAttribute('aria-level') === '1') {
				const name = row.querySelector('.label-name');
				past = !!name && pastNames.has(name.textContent);
			}
			row.classList.toggle('hamlet-past-row', past);
			row.classList.toggle('hamlet-past-hidden', past && !pastOpen);
		}
	}

	// ---------- the search of the folder's files ----------

	const LENS = icon('<circle cx="11" cy="11" r="7.5"/><path d="m21 21-4.3-4.3"/>');
	const MAC = /Mac/.test(navigator.platform);

	/** Opens the search of the folder's files, as Ctrl+P does. */
	function findFile() {
		const target = document.activeElement || document.body;
		target.dispatchEvent(new KeyboardEvent('keydown', {
			key: 'p', code: 'KeyP', keyCode: 80, which: 80,
			ctrlKey: !MAC, metaKey: MAC,
			bubbles: true, cancelable: true,
		}));
	}

	/** Presses the explorer's own action `name`, from the header the
	 * panel hides, so it does just what VS Code does. */
	function explorerAction(name) {
		const action = document.querySelector(`.part.sidebar .pane:has(.explorer-folders-view) .pane-header .action-label.codicon-${name}`);
		if (action) {
			action.click();
		}
	}

	function tool(glyph, label, act) {
		const node = document.createElement('button');
		node.type = 'button';
		node.className = 'hamlet-tool';
		node.textContent = glyph;
		node.title = label;
		node.setAttribute('aria-label', label);
		node.addEventListener('click', event => {
			event.preventDefault();
			act();
		});
		return node;
	}

	function showFind() {
		const sidebar = document.querySelector('.monaco-workbench .part.sidebar > .content');
		if (!sidebar || sidebar.querySelector('.hamlet-tools')) {
			return;
		}
		const bar = document.createElement('div');
		bar.className = 'hamlet-tools';
		const find = document.createElement('button');
		find.type = 'button';
		find.className = 'hamlet-find';
		find.innerHTML = LENS + '<span>Find a file</span><span class="hamlet-keys">' + (MAC ? '\u2318 P' : 'Ctrl P') + '</span>';
		find.addEventListener('click', event => {
			event.preventDefault();
			findFile();
		});
		bar.append(
			find,
			tool('\uea7f', 'New file', () => explorerAction('new-file')),
			tool('\uea80', 'New folder', () => explorerAction('new-folder')),
			tool('\ueac5', 'Fold every folder', () => explorerAction('collapse-all')),
		);
		sidebar.appendChild(bar);
	}

	// ---------- the lines of the tree ----------

	const INDENT = 18;
	const START = 16;
	/** Where a line drops from an item at `level`: under its icon. */
	const lineAt = level => START + (level - 1) * INDENT + 7;

	/** Draws each row's lines: down from each open folder above it
	 * whose items go on past it, and an elbow into the row itself. */
	function drawLines() {
		const rows = [...document.querySelectorAll('.explorer-folders-view .monaco-list-row')]
			.sort((a, b) => a.dataset.index - b.dataset.index);
		foldPast(rows);
		// Whether the last item seen at each level is its folder's last.
		const last = [];
		const path = [];
		let selected = -1;
		rows.forEach((row, at) => {
			const level = parseInt(row.getAttribute('aria-level'), 10) || 1;
			const ends = row.getAttribute('aria-posinset') === row.getAttribute('aria-setsize');
			last[level] = ends;
			last.length = level + 1;
			path[level] = row;
			path.length = level + 1;
			if (row.classList.contains('selected') && !row.hasAttribute('aria-expanded')) {
				selected = at;
				row.dataset.hamletPath = path.slice(1, level).map(row => row.dataset.index).join(',');
			}
			const images = [];
			const sizes = [];
			const places = [];
			const line = (x, top, height, width = 1) => {
				images.push('linear-gradient(var(--hamlet-line), var(--hamlet-line))');
				sizes.push(`${width}px ${height}`);
				places.push(`${x}px ${top}`);
			};
			for (let parent = 1; parent < level; parent++) {
				const child = parent + 1;
				if (child === level) {
					line(lineAt(parent), '0', ends ? '50%' : '100%');
					line(lineAt(parent), '50%', '1px', lineAt(level) - lineAt(parent) - 4);
				} else if (!last[child]) {
					line(lineAt(parent), '0', '100%');
				}
			}
			const inner = row.querySelector('.monaco-tl-row');
			const isPill = at === selected;
			const image = isPill ? '' : images.join(',');
			if (inner && inner.style.backgroundImage !== image) {
				inner.style.backgroundImage = image;
				inner.style.backgroundSize = sizes.join(',');
				inner.style.backgroundPosition = places.join(',');
			}
		});
		// The folders on the way to the open file.
		const onPath = new Set(selected >= 0 ? (rows[selected].dataset.hamletPath || '').split(',') : []);
		for (const row of rows) {
			row.classList.toggle('hamlet-on-path', onPath.has(row.dataset.index));
		}
	}

	// ---------- the note the chief adds ----------

	const SEND = icon('<path d="m5 12 14 0"/><path d="m13 6 6 6-6 6"/>');

	/** The field a note is written in, under what is being added. Enter
	 * adds it, with the note or without; Escape lets it go. */
	const note = document.createElement('form');
	note.className = 'hamlet-note';
	note.hidden = true;
	note.innerHTML = '<input type="text" placeholder="Add a note (optional)" aria-label="A note to send with it">'
		+ '<button type="submit" title="Add to chat (Enter)">' + SEND + '</button>';
	const noteInput = note.querySelector('input');
	let noteDone = null;
	note.addEventListener('submit', event => {
		event.preventDefault();
		const done = noteDone;
		closeNote();
		if (done) {
			done(noteInput.value.trim());
		}
	});
	note.addEventListener('keydown', event => {
		if (event.key === 'Escape') {
			event.preventDefault();
			event.stopPropagation();
			closeNote();
			cancelBox();
		}
		// The workbench's own keys stay out of the note.
		event.stopPropagation();
	}, true);

	/** Opens the note at `x`, `y`; `done` gets what was written. */
	function openNote(x, y, done) {
		noteDone = done;
		noteInput.value = '';
		note.hidden = false;
		const width = 320;
		note.style.left = Math.max(8, Math.min(x, innerWidth - width - 8)) + 'px';
		note.style.top = Math.max(8, Math.min(y, innerHeight - 44)) + 'px';
		requestAnimationFrame(() => noteInput.focus());
	}

	function closeNote() {
		noteDone = null;
		note.hidden = true;
	}

	// ---------- a selection in a file ----------

	let lines = null;
	const addLines = button('hamlet-add-lines', CHAT + '<span>Add to chat</span>', 'Add these lines to the chat', () => {
		if (!lines) {
			return;
		}
		const chosen = { ...lines };
		const box = addLines.getBoundingClientRect();
		openNote(box.left, box.top - box.height / 2, async words => {
			let text = '';
			try {
				const response = await fetch(new URL('vscode-remote-resource?path=' + encodeURIComponent(chosen.folder + '/' + chosen.path), location.href));
				if (response.ok) {
					text = await response.text();
				}
			} catch {
				// The window reads nothing and says so.
			}
			emit({ kind: 'lines', folder: chosen.folder, path: chosen.path, start: chosen.start, end: chosen.end, text, note: words });
		});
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
		if (!found || !found.visible || !path || !note.hidden) {
			if (note.hidden) {
				lines = null;
			}
			addLines.hidden = true;
			return;
		}
		const file = openFile();
		if (!file) {
			lines = null;
			addLines.hidden = true;
			return;
		}
		lines = { ...file, start: found.start, end: found.end };
		addLines.hidden = false;
		addLines.style.left = found.x + 'px';
		addLines.style.top = found.y + 'px';
	}

	// ---------- a box drawn on what a viewer shows ----------

	/** Whether the open file shows in an editor whose words can be
	 * chosen; any other is a picture to draw a box on. */
	function showsText() {
		const editor = document.querySelector('.part.editor .editor-group-container.active .editor-container .monaco-editor');
		return !!editor && editor.offsetParent !== null;
	}

	/** The sheet laid over the viewer while a box is drawn on it: it
	 * takes the pointer from the viewer's own page beneath. */
	const sheet = document.createElement('div');
	sheet.className = 'hamlet-sheet';
	sheet.hidden = true;
	sheet.innerHTML = '<div class="hamlet-sheet-hint">Drag to draw a box around what to add. Esc to stop.</div><div class="hamlet-box" hidden></div>';
	const drawn = sheet.querySelector('.hamlet-box');
	let anchor = null;
	let boxFile = null;

	function placeSheet() {
		const view = document.querySelector('.part.editor > .content');
		if (!view) {
			return;
		}
		const area = view.getBoundingClientRect();
		Object.assign(sheet.style, {
			left: area.left + 'px', top: area.top + 'px',
			width: area.width + 'px', height: area.height + 'px',
		});
	}

	function startBox() {
		boxFile = openFile();
		if (!boxFile) {
			return;
		}
		placeSheet();
		drawn.hidden = true;
		sheet.classList.remove('hamlet-drawn');
		sheet.hidden = false;
		addRegion.hidden = true;
		sheet.focus();
	}

	function cancelBox() {
		sheet.hidden = true;
		anchor = null;
	}

	/** The box between the anchor and `event`, in the page's pixels,
	 * kept on the sheet. */
	function boxTo(event) {
		const area = sheet.getBoundingClientRect();
		const x = Math.max(area.left, Math.min(event.clientX, area.right));
		const y = Math.max(area.top, Math.min(event.clientY, area.bottom));
		return {
			left: Math.min(anchor.x, x), top: Math.min(anchor.y, y),
			width: Math.abs(x - anchor.x), height: Math.abs(y - anchor.y),
		};
	}

	function showBox(box) {
		const area = sheet.getBoundingClientRect();
		drawn.hidden = false;
		Object.assign(drawn.style, {
			left: (box.left - area.left) + 'px', top: (box.top - area.top) + 'px',
			width: box.width + 'px', height: box.height + 'px',
		});
	}

	sheet.addEventListener('pointerdown', event => {
		if (event.button !== 0 || !note.hidden) {
			return;
		}
		event.preventDefault();
		sheet.setPointerCapture(event.pointerId);
		anchor = { x: event.clientX, y: event.clientY };
		sheet.classList.remove('hamlet-drawn');
		showBox(boxTo(event));
	});
	sheet.addEventListener('pointermove', event => {
		if (anchor) {
			showBox(boxTo(event));
		}
	});
	sheet.addEventListener('pointerup', event => {
		if (!anchor) {
			return;
		}
		const box = boxTo(event);
		anchor = null;
		if (box.width < 6 || box.height < 6) {
			drawn.hidden = true;
			return;
		}
		sheet.classList.add('hamlet-drawn');
		openNote(box.left, box.top + box.height + 8, words => {
			// Out of the picture the window takes of the page.
			sheet.hidden = true;
			hiddenUntil = Date.now() + 1500;
			setTimeout(() => emit({
				kind: 'region', folder: boxFile.folder, path: boxFile.path,
				x: box.left, y: box.top, width: box.width, height: box.height,
				viewWidth: innerWidth, viewHeight: innerHeight,
				note: words,
			}), 200);
		});
	});
	sheet.tabIndex = -1;
	sheet.addEventListener('keydown', event => {
		if (event.key === 'Escape') {
			event.preventDefault();
			event.stopPropagation();
			closeNote();
			cancelBox();
		}
	});

	const addRegion = button('hamlet-add-region', CROP, 'Add part of this file to the chat', startBox);
	let hiddenUntil = 0;

	function placeRegion() {
		const path = openPath();
		const view = document.querySelector('.part.editor > .content');
		const open = document.querySelector('.part.editor .editor-group-container.active:not(.empty)');
		const shown = view && open && path && !showsText() && sheet.hidden && Date.now() > hiddenUntil;
		addRegion.hidden = !shown;
		if (shown) {
			const box = view.getBoundingClientRect();
			addRegion.style.left = (box.right - 52) + 'px';
			addRegion.style.top = (box.top + 16) + 'px';
		}
		if (!sheet.hidden && !anchor) {
			placeSheet();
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
			showFind();
			drawLines();
			// Inside the workbench, whose colours they take.
			const workbench = document.querySelector('.monaco-workbench');
			if (workbench && addLines.parentElement !== workbench) {
				workbench.append(addLines, addRegion, sheet, note);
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
