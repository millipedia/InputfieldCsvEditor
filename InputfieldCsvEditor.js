/**
 * ProcessWire CSV Editor Inputfield
 *
 * Adds an editable CSV table to a textarea using the Open Innovations CSV Editor
 * library (oi.csv.editor.js). The library is loaded on demand, the first time the
 * user opens an editor, and the textarea always remains the source of truth for
 * the value, so regular form processing and saving are unaffected.
 *
 * https://open-innovations.github.io/oi.csv.js/
 *
 */

(function() {

	'use strict';

	var libState = 'none'; // 'none' | 'loading' | 'loaded'
	var libQueue = [];

	/**
	 * Is the CSV editor library available?
	 *
	 * @returns {boolean}
	 *
	 */
	function isLoaded() {
		return !!(window.OI && typeof window.OI.CSVEditor === 'function');
	}

	/**
	 * Load the CSV editor library, calling callback(error) when done
	 *
	 * @param {string} url
	 * @param {function} callback
	 *
	 */
	function loadLibrary(url, callback) {

		if(isLoaded()) {
			callback(null);
			return;
		}

		libQueue.push(callback);
		if(libState === 'loading') return;

		libState = 'loading';

		var script = document.createElement('script');
		script.src = url;
		script.async = true;
		script.onload = flushQueue;
		script.onerror = flushQueue;
		document.head.appendChild(script);
	}

	/**
	 * Call any callbacks waiting for the library to load
	 *
	 */
	function flushQueue() {

		var loaded = isLoaded();
		var queue = libQueue.splice(0, libQueue.length);

		// 'none' allows another attempt on the next click if loading failed
		libState = loaded ? 'loaded' : 'none';

		for(var i = 0; i < queue.length; i++) {
			queue[i](loaded ? null : new Error('CSV editor library could not be loaded'));
		}
	}

	/**
	 * Get the state object for an .InputfieldCsvEditor__wrap element, initializing if needed
	 *
	 * @param {Element} wrapper
	 * @returns {Object|null}
	 *
	 */
	function getState(wrapper) {

		// only our inner wrapper is a valid editor container; ProcessWire also puts
		// the Inputfield class name on the outer <li>, which must not be treated as one
		if(!wrapper || !wrapper.classList || !wrapper.classList.contains('InputfieldCsvEditor__wrap')) {
			return null;
		}

		var toggle = wrapper.querySelector('.InputfieldCsvEditor__toggleInput');

		// reuse a cached state only if it still belongs to the current markup
		// (ajax-loaded inputfields can replace their contents)
		if(wrapper.pwCsvEditor && toggle && wrapper.pwCsvEditor.toggle === toggle) {
			return wrapper.pwCsvEditor;
		}

		var textarea = wrapper.querySelector('textarea');
		var table = wrapper.querySelector('.InputfieldCsvEditor__table');
		if(!textarea || !table || !toggle) return null;

		var state = {
			wrapper: wrapper,
			textarea: textarea,
			table: table,
			toggle: toggle,
			// throwaway element for OI.CSVEditor (it only uses this for label restore)
			anchor: document.createElement('span'),
			editor: null,
			open: false,
			openRequest: false,
			loading: false,
			autoOpened: false,
			syncedValue: null,
			errorLabel: wrapper.getAttribute('data-error-label') || 'Unable to load the CSV editor library.',
			emptyLabel: wrapper.getAttribute('data-empty-label') || 'There is no CSV data yet.',
			libraryUrl: wrapper.getAttribute('data-library-url') || ''
		};

		// The toggle is a native checkbox (styled as a switch). Stop its events from
		// reaching ProcessWire's form-wide change tracking: switching the view must not
		// mark the page as changed.
		toggle.addEventListener('input', function(e) {
			e.stopPropagation();
		});
		toggle.addEventListener('change', function(e) {
			e.stopPropagation();
			this.setAttribute('aria-checked', this.checked ? 'true' : 'false');
			setEditorOpen(state, this.checked);
		});
		toggle.addEventListener('keydown', function(e) {
			if(e.key === 'Enter') {
				e.preventDefault();
				e.stopPropagation();
				this.click();
			}
		});

		wrapper.pwCsvEditor = state;
		updateState(state);

		return state;
	}

	/**
	 * Update the toggle switch state and open/closed classes for the given state
	 *
	 * @param {Object} state
	 *
	 */
	function updateState(state) {
		state.toggle.checked = state.open;
		state.toggle.setAttribute('aria-checked', state.open ? 'true' : 'false');
		if(state.open) {
			state.wrapper.classList.add('InputfieldCsvEditor--open');
		} else {
			state.wrapper.classList.remove('InputfieldCsvEditor--open');
		}
	}

	/**
	 * Is the field value empty?
	 *
	 * An empty CSV cannot be shown as a table (and the editor library needs at least
	 * one column), so we show a hint instead.
	 *
	 * @param {Object} state
	 * @returns {boolean}
	 *
	 */
	function isEmpty(state) {
		return state.textarea.value.trim() === '';
	}

	/**
	 * Show a hint in place of the table when there is no CSV data yet
	 *
	 * @param {Object} state
	 *
	 */
	function showEmpty(state) {
		hideEmpty(state);
		var p = document.createElement('p');
		p.className = 'uk-alert uk-alert-primary InputfieldCsvEditor__empty';
		p.textContent = state.emptyLabel;
		state.table.appendChild(p);
	}

	/**
	 * Remove any empty-state hint
	 *
	 * @param {Object} state
	 *
	 */
	function hideEmpty(state) {
		var p = state.table.querySelector('.InputfieldCsvEditor__empty');
		if(p && p.parentNode) p.parentNode.removeChild(p);
	}

	/**
	 * Open the CSV editor for the given state
	 *
	 * @param {Object} state
	 *
	 */
	function openEditor(state) {

		if(isEmpty(state)) {
			// nothing to edit yet: show a hint instead of an empty table
			if(!state.editor) state.table.innerHTML = '';
			showEmpty(state);
			state.open = true;
			state.syncedValue = state.textarea.value;
			updateState(state);
			return;
		}

		hideEmpty(state);

		if(!state.editor) {
			// opts.src is the textarea that the editor reads from and writes to
			// opts.target is the element that the editor renders its table into
			try {
				state.editor = new window.OI.CSVEditor(state.anchor, {
					src: state.textarea.id,
					target: state.table.id
				});
			} catch(error) {
				state.editor = null;
				state.open = false;
				updateState(state);
				showError(state, state.errorLabel);
				return;
			}
		}

		state.editor.open();

		// if the raw CSV was edited while the editor was closed, re-read it
		if(state.syncedValue !== null && state.textarea.value !== state.syncedValue) {
			state.editor.updateData(state.textarea.value);
		}

		state.syncedValue = state.textarea.value;
		state.open = true;
		updateState(state);
	}

	/**
	 * Close the CSV editor for the given state
	 *
	 * @param {Object} state
	 *
	 */
	function closeEditor(state) {
		if(state.editor) state.editor.close();
		hideEmpty(state);
		state.open = false;
		state.syncedValue = state.textarea.value;
		updateState(state);
	}

	/**
	 * Open or close the CSV editor
	 *
	 * @param {Object} state
	 * @param {boolean} open
	 *
	 */
	function setEditorOpen(state, open) {

		state.openRequest = !!open;

		if(!open) {
			closeEditor(state);
			return;
		}

		if(state.open) {
			updateState(state);
			return;
		}

		if(state.loading) return;

		// read the URL from the DOM each time so inputfields updated via ajax work
		var libraryUrl = state.wrapper.getAttribute('data-library-url') || state.libraryUrl;

		if(!libraryUrl) {
			state.open = false;
			updateState(state);
			showError(state, state.errorLabel);
			return;
		}

		state.loading = true;

		loadLibrary(libraryUrl, function(error) {
			state.loading = false;
			// the user may have switched back to the raw view while the library loaded
			if(state.openRequest !== true) {
				state.open = false;
				updateState(state);
				return;
			}
			if(error) {
				state.open = false;
				updateState(state);
				showError(state, state.errorLabel);
				return;
			}
			openEditor(state);
		});
	}

	/**
	 * Show an error message in place of the table
	 *
	 * @param {Object} state
	 * @param {string} message
	 *
	 */
	function showError(state, message) {
		state.table.innerHTML = "<p class='uk-alert uk-alert-danger InputfieldCsvEditor__error'></p>";
		state.table.firstChild.textContent = message;
		if(window.console && window.console.error) {
			window.console.error('InputfieldCsvEditor: ' + message);
		}
	}

	/**
	 * Initialize all editors on the page
	 *
	 * State objects are created up-front so the toggle switch responds even when
	 * open-on-load is disabled. Called on load and again after ajax requests.
	 *
	 */
	function initEditors() {
		var wrappers = document.querySelectorAll('.InputfieldCsvEditor__wrap');
		for(var i = 0; i < wrappers.length; i++) {
			getState(wrappers[i]);
		}
		autoOpen();
	}

	/**
	 * Open any editors that are configured to open on load
	 *
	 * This is also called after ajax requests so that inputfields loaded later
	 * (for example in repeaters) are handled too.
	 *
	 */
	function autoOpen() {
		var wrappers = document.querySelectorAll('.InputfieldCsvEditor__wrap[data-open-on-load="1"]');
		for(var i = 0; i < wrappers.length; i++) {
			var state = getState(wrappers[i]);
			if(!state || state.autoOpened || state.open) continue;
			state.autoOpened = true;
			// leave empty fields showing the raw textarea so data can be entered
			if(isEmpty(state)) continue;
			setEditorOpen(state, true);
		}
	}

	// clicks inside an editor are delegated so that ajax-loaded inputfields keep working
	document.addEventListener('click', function(event) {
		var target = event.target;
		if(!target || !target.closest) return;
		var wrapper = target.closest('.InputfieldCsvEditor__wrap');
		if(!wrapper) return;

		// buttons inside the editor (column menus, toolbar) must never submit a
		// surrounding form, such as the ProcessWire page edit form
		if(target.closest('button')) event.preventDefault();
	});

	if(document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', initEditors);
	} else {
		initEditors();
	}

	if(window.jQuery) {
		window.jQuery(document).on('ajaxComplete', initEditors);
	}

})();
