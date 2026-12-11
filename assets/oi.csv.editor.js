/**
	Open Innovations tool for editing CSV files
 */
/*jshint esversion: 6 */
(function(root){
	var name = "OI CSVEditor";
	var version = "0.2.3";
	// Patch: true while updateCSV() is writing to the source textarea, so that the
	// change listener added in loadData() does not re-parse our own update.
	var _syncing = false;
	var OI = root.OI || {};
	if(!OI.ready){
		OI.ready = function(fn){
			// Version 1.1
			if(document.readyState != 'loading') fn();
			else document.addEventListener('DOMContentLoaded', fn);
		};
	}

	OI.CSVEditor = function(lnk,opts){
		if(!opts) opts = {};
		var raw,msg,_url,el,loading,table,menu,menubar,holder,wrapper,rows,_obj,_open = false,memory = [],_memory = 0;
		var notice = null, noticeTimer = null;
		// Patch: row drag-and-drop state (row numbers are 1-based)
		var dragFrom = null, dragFromRow = null, dragOverRow = null, dragBefore = null;
		msg = new OI.logger(name+' v'+version);
		msg.info('Init',lnk);
		_obj = this;

		// Patch: helpers for the row drag marker/cleanup
		function clearDropMarker(){
			if(dragOverRow) dragOverRow.classList.remove('oi-drop-before','oi-drop-after');
			dragOverRow = null;
			dragBefore = null;
		}
		function setDropMarker(tr,before){
			if(dragOverRow === tr && dragBefore === before) return;
			clearDropMarker();
			dragOverRow = tr;
			dragBefore = before;
			tr.classList.add(before ? 'oi-drop-before' : 'oi-drop-after');
		}
		function resetRowDrag(){
			if(dragFromRow) dragFromRow.classList.remove('oi-dragging');
			clearDropMarker();
			dragFrom = null;
			dragFromRow = null;
		}

		if(lnk.tagName=="A") _url = lnk.getAttribute('href');
		var _original = lnk.innerHTML;
		this._focussed = false;

		this.clear = function(){
			// Clear the entire editor
			el.innerHTML = '';
			table = undefined;
			holder = undefined;
			wrapper = undefined;
			menubar = undefined;
			_open = false;
			loading = false;
			raw = "";
			memory = [];
			_memory = 0;
			this._focussed = false;
			return this;
		};
		this.reset = function(){
			return this.updateData(this._csvoriginal);
		};
		// Add a note after
		this.open = function(){
			_open = true;
			if(!opts._getdata) _url = null;
			this.loadData();
			if(opts.collapse) lnk.innerHTML = opts.collapse;
			if(wrapper) wrapper.style.display = "";
		};
		this.close = function(){
			_open = false;
			lnk.innerHTML = _original;
			if(wrapper) wrapper.style.display = "none";
		};
		this.toggle = function(){
			if(_open) this.close();
			else this.open();
		};
		this.setFocus = function(i){
			var col = table.querySelector('[data-col="'+i+'"]');
			if(col) col.querySelector('.menu').focus();
			return this;
		};
		/**
		 * Copy the values of a column to the clipboard (one value per line)
		 *
		 * Patch: added because upstream's "Select column" only highlights the column.
		 *
		 * @param int i 1-based column index (the column's data-col value)
		 * @return this
		 *
		 */
		this.copyColumn = function(i){
			i = parseInt(i, 10);
			var values = [], r, o = this.order ? this.order[i-1] : null;
			if(!o) return this;
			for(r = 0; r < this.data.length; r++){
				values.push(String(this.data[r].cols[o.column]==null ? '' : this.data[r].cols[o.column]));
			}
			copyText(values.join('\n'), function(ok){
				_obj.notice(ok ? 'Column copied' : 'Could not copy column');
			});
			return this;
		};
		/**
		 * Show a short status message in the editor toolbar
		 *
		 * @param string text
		 * @return this
		 *
		 */
		this.notice = function(text){
			if(!menubar) return this;
			if(!notice || !menubar.contains(notice)){
				notice = document.createElement('span');
				notice.className = 'oi-menu-notice';
				notice.setAttribute('role','status');
				notice.setAttribute('aria-live','polite');
				menubar.appendChild(notice);
			}
			notice.textContent = text;
			notice.classList.add('visible');
			clearTimeout(noticeTimer);
			noticeTimer = setTimeout(function(){ notice.classList.remove('visible'); }, 1600);
			return this;
		};
		this.delete = function(dir,i){
			var c,r,changes = 0,lastdel = -1;
			if(dir){
				if(dir=="col"){
					this.order.splice(i-1,1);
					this.selected.col.splice(i,1);
					changes++;
				}
			}else{
				// Delete any rows
				for(r = this.selected.row.length-1; r >= 0; r--){
					if(this.selected.row[r]){
						// Delete row in data
						this.data.splice(r-1,1);
						this.selected.row.splice(r,1);
						changes++;
					}
				}
				for(c = this.selected.col.length-1; c >= 0; c--){
					if(this.selected.col[c]){
						// Delete column in order
						this.order.splice(c-1,1);
						this.selected.col.splice(c,1);
						lastdel = c;
						changes++;
					}
				}
			}
			if(changes > 0) this.updateTable();
			return this;
		};
		this.toggleSelect = function(dir,i,shift,ctrl){
			var j,d;
			if(!shift){
				if(!ctrl){
					for(d in this.selected){
						for(j = 0; j < this.selected[dir].length; j++){
							if(j!==i) this.selected[dir][j] = false;
						}
					}
				}
				this.selected[dir][i] = !this.selected[dir][i];
			}else{
				// Shift is pressed so select from last selection to current
			}
			return this.updateSelection();
		};
		this.select = function(dir,i,shift,ctrl){
			this.selected[dir][i] = true;
			return this.updateSelection();
		};
		this.deselect = function(dir,i){
			this.selected[dir][i] = false;
			return this.updateSelection();
		};
		this.deselectAll = function(){
			var dir,j;
			for(dir in this.selected){
				for(j = 0; j < this.selected[dir].length; j++){
					this.selected[dir][j] = false;
				}
			}
			return this.updateSelection();
		};
		this.updateSelection = function(){
			var colgroup,group,c,r,cells,dataCol;
			if(table){
				// Update column styles
				colgroup = table.querySelector('colgroup');
				if(!colgroup){
					colgroup = document.createElement('colgroup');
					table.prepend(colgroup);
				}
				// First column is for row indicator
				group = '<col></col>';
				for(c = 0; c < this.selected.col.length; c++){
					group += (this.selected.col[c+1]) ? '<col class="selected selected-col"></col>' : '<col></col>';
				}
				colgroup.innerHTML = group;
				// Patch: <col> backgrounds sit *behind* the cell backgrounds, so a column
				// highlight is invisible as soon as cells have their own background colour
				// (e.g. the ProcessWire admin theme). Mark the cells of selected columns too.
				cells = table.querySelectorAll('th[data-col], td[data-col]');
				for(c = 0; c < cells.length; c++){
					dataCol = parseInt(cells[c].getAttribute('data-col'));
					if(this.selected.col[dataCol]) cells[c].classList.add('selected-col');
					else cells[c].classList.remove('selected-col');
				}
				// Update row styles
				for(r = 0; r < this.selected.row.length; r++){
					if(r < rows.length){
						if(this.selected.row[r]) rows[r].classList.add('selected','selected-row');
						else rows[r].classList.remove('selected','selected-row');
					}
				}
			}
			return this;
		};
		this.duplicate = function(dir,i){
			if(dir=="col"){
				this.deselectAll();
				// Make a new column
				var o = clone(this.order[i-1]);
				o.value += ' (Copy)';
				o.column = this.data[0].cols.length;
				this.order.splice(i,0,o);
				// Duplicate each row
				for(var r = 0; r < this.data.length; r++){
					this.data[r].cols.push(this.data[r].cols[this.order[i-1].column]||"");
				}
				this.updateTable();
			}
			return this;
		};
		/**
		 * Insert an empty column after the given column
		 *
		 * Patch: added because upstream only offers "Duplicate column".
		 *
		 * @param string dir "col"
		 * @param int i 1-based column index (the column's data-col value)
		 * @return this
		 *
		 */
		this.addColumn = function(dir,i){
			if(dir=="col"){
				this.deselectAll();
				var r, column = 0, o = {};
				// find a free index for the new value in the rows
				for(r = 0; r < this.data.length; r++){
					if(this.data[r].cols.length > column) column = this.data[r].cols.length;
				}
				// pad shorter rows, then append an empty value to every row
				for(r = 0; r < this.data.length; r++){
					while(this.data[r].cols.length < column) this.data[r].cols.push('');
					this.data[r].cols.push('');
				}
				o.value = 'Column ' + (parseInt(i, 10) + 1);
				o.column = column;
				this.order.splice(i,0,o);
				this.updateTable();
			}
			return this;
		};
		/**
		 * Append an empty row at the bottom of the table
		 *
		 * Patch: added so new records can be entered without editing the raw CSV.
		 *
		 * @return this
		 *
		 */
		this.addRow = function(){
			var c, r, tr, cell, cols = [];
			if(!this.order.length) return this;
			// value slots are indexed by the column's position in the raw data,
			// which is not necessarily the same as its visible column number
			for(c = 0; c < this.order.length; c++) cols[this.order[c].column] = '';
			this.data.push({'cols': cols});
			// keep the row selection array aligned with the table's <tr> indexes
			// (index 0 is the header row and row numbers are 1-based)
			if(this.selected && this.selected.row) this.selected.row.push(false);
			this.updateTable();
			if(table){
				r = this.data.length;
				tr = table.querySelector('tbody tr[data-row="' + r + '"]');
				if(tr){
					cell = tr.querySelector('td[contenteditable]');
					if(cell && typeof cell.focus === 'function') cell.focus();
					if(typeof tr.scrollIntoView === 'function') tr.scrollIntoView({block:'nearest'});
				}
			}
			this.notice('Row added');
			return this;
		};
		/**
		 * Move a row to a new position
		 *
		 * Patch: added for drag-and-drop and keyboard reordering. `to` is the final
		 * 1-based row position (after the row has been removed from its old position).
		 *
		 * @param int from Current 1-based row number
		 * @param int to New 1-based row number
		 * @return this
		 *
		 */
		this.moveRow = function(from,to){
			var n = this.data.length, row, th;
			from = parseInt(from, 10);
			to = parseInt(to, 10);
			if(isNaN(from) || isNaN(to)) return this;
			if(from < 1 || from > n || to < 1 || to > n || from === to) return this;
			row = this.data.splice(from - 1, 1)[0];
			this.data.splice(to - 1, 0, row);
			// row selection is positional, so clear it rather than leave it pointing at
			// different rows; column selection is re-applied by updateTable()
			if(this.selected && this.selected.row) this.selected.row = new Array(this.data.length);
			this.updateTable();
			if(table){
				th = table.querySelector('tbody tr[data-row="' + to + '"] th[scope=row]');
				if(th && typeof th.focus === 'function') th.focus();
			}
			this.notice('Row moved to position ' + to);
			return this;
		};
		this.loadData = function(){
			var url,m;
			if(_url){
				url = _url;
				if(typeof raw==="undefined" && !loading){
					m = url.match("https://docs.google.com/spreadsheets/d/([^\/]*)");
					if(m) url = "https://docs.google.com/spreadsheets/d/"+m[1]+"/gviz/tq?tqx=out:csv";
					msg.info('Loading %c'+url+'%c','font-style:italic;color:#2254F4;','');
					loading = true;
					fetch(url,{}).then(response => {
						if(!response.ok) throw new Error('Network response was not OK');
						return response.text();
					}).then(txt => {
						loading = false;
						this.processData(txt);
					}).catch(e => {
						msg.error('There has been a problem loading CSV data from <em>%c'+url+'%c</em>. It may not be publicly accessible or have some other issue.','font-style:italic;','font-style:normal;');
					});
				}else{
					msg.info('Already got data');
				}
			}else{
				var a = lnk;
				if(typeof raw==="undefined"){
					if(opts.src && document.getElementById(opts.src)){
						a = document.getElementById(opts.src);
						a.addEventListener('change',function(e){
							// Patch: ignore the change events that updateCSV() dispatches
							if(_syncing) return;
							// Update the data
							_obj.updateData(e.target.value);
						});
					}
					raw = a.value||a.innerHTML;
					this.processData(raw);
				}
			}
			return this;
		};
		this.processData = function(txt){
			raw = txt;
			this._csvoriginal = (txt+(txt[txt-length-1]!="\n" ? "\n":"")).replace(/\r\n/g,"\n");
			if(opts.target && document.getElementById(opts.target)){
				el = document.getElementById(opts.target);
			}
			if(!el){
				el = document.createElement('div');
				lnk.after(el);
			}
			el.classList.add('result');
			el.innerHTML = 'Got data from '+(_url||"local")+' <pre>'+escapeHTML(raw)+'</pre>';
			return this.updateData(raw);
		};
		this.updateData = function(csv){
			var o,r,c,data,csvrows,head;
			csvrows = CSVToArray(csv);
			head = csvrows.splice(0,1)[0];
			data = new Array(csvrows.length);
			for(r = 0; r < csvrows.length; r++) data[r] = {'cols':csvrows[r]};
			this.order = [];
			if(head.length > 0){
				for(c = 0; c < head.length; c++){
					o = {'value':head[c],'column':c};
					this.order.push(o);
				}
			}
			this.data = data;
			this.selected = {'row':new Array(this.data.length),'col':new Array(this.order.length)};
			this.updateTable();
			return this;
		};
		this.sortBy = function(dir,i,asc){
			if(dir=="col"){
				var o = this.order[i-1].column;
				this.data = this.data.sort((a,b)=>{
					var a2,b2;

					// If we have values for only one cell we return
					if(a.cols[o]=="" && b.cols[o]) return 1;
					if(b.cols[o]=="" && a.cols[o]) return -1;

					// Check if numeric, string-like or date-like
					a2 = parseFloat(a.cols[o]);
					b2 = parseFloat(b.cols[o]);

					if(a2==a.cols[o] && b2==b.cols[o]){
						// Keep as numbers
					}else{
						a2 = new Date(a.cols[o]);
						b2 = new Date(b.cols[o]);
						if(isNaN(a2) || isNaN(b2)){
							// Back to strings
							a2 = a.cols[o].toUpperCase();
							b2 = b.cols[o].toUpperCase();
						}
					}
					if(a2 < b2) return (asc ? 1 : -1);
					if(a2 > b2) return (asc ? -1 : 1);
					return 0;
				});
				this.updateTable();
			}
			return this;
		};
		this.shiftBy = function(dir,c,by){
			c--;
			if(dir=="col"){
				// Need to reorder the columns
				var newc = c+by;
				if(newc<0) newc = 0;
				if(newc>=this.order.length) newc = this.order.length-1;
				this.order.splice(newc, 0, this.order.splice(c, 1)[0]);
				this.updateTable();
			}
			return this;
		};
		this.strip = function(dir,c,regex){
			c--;
			if(dir=="col"){
				if(c >= 0 && c < this.order.length){
					for(var r = 0; r < this.data.length; r++){
						// Update value
						this.data[r].cols[this.order[c].column] = ((this.data[r].cols[this.order[c].column]||"")+"").replace(regex,'');
					}
					this.updateTable();
				}
			}
			return this;
		};
		this.updateTable = function(nosave){
			var c,r,th,tr,nc,html,i,sel;

			if(!table){
				el.innerHTML = '<div class="oi-viz-wrapper"><div class="oi-menu-bar"></div><div class="oi-viz-table-holder"><table class="oi-viz-table" aria-label="CSV"></table></div></div>';
				table = el.querySelector('table');
				holder = el.querySelector('.oi-viz-table-holder');
				wrapper = el.querySelector('.oi-viz-wrapper');
				menubar = el.querySelector('.oi-menu-bar');
				notice = null;
				clearTimeout(noticeTimer);
				noticeTimer = null;
				// Patch: create the column menu once per editor, not on every table update
				// (otherwise a new hidden menu was appended to the holder each time).
				menu = (new Menu(holder)).addItems('select,deselect,copycol,sortup,sortdown,moveleft,moveright,addcol,duplicate,stripnonnumeric,separator,delete',this);
				addButton(menubar,{'label':'Download data','html':'<svg xmlns="http://www.w3.org/2000/svg" fill="currentColor" viewBox="0 0 16 16"><path d="M7.25,2h1.5v7h2l-2.75,3.5 -2.75,-3.5h2v-7zM1,15 v-4h1.5v3h11v-3h1.5v4h-14z" /></svg> Download data','click':function(){ _obj.saveCSV(); }});
				addButton(menubar,{'label':'Undo','html':'<svg xmlns="http://www.w3.org/2000/svg" fill="currentColor" viewBox="0 0 16 16"><path d="M10,10h2.5l1,-1v-1l-1,-1h-6v2l-3.5,-2.75 3.5,-2.75v2h7l1.5,1.5v3l-1.5,1.5h-4z" /></svg> Undo','click':function(){_obj.loadMemory(1);}});
				addButton(menubar,{'label':'Redo','html':'<svg xmlns="http://www.w3.org/2000/svg" fill="currentColor" viewBox="0 0 16 16"><path d="M6,10h-2.5l-1,-1v-1l1,-1h6v2l3.5,-2.75 -3.5,-2.75v2h-7l-1.5,1.5v3l1.5,1.5h4z" /></svg> Redo','click':function(){_obj.loadMemory(-1);}});
				addButton(menubar,{'label':'Reset','html':'<svg xmlns="http://www.w3.org/2000/svg" fill="currentColor" viewBox="0 0 16 16"><path d="M2,8v-3l2,-2h8l2,2v6l-2,2h-3v2l-3.5,-2.75 3.5,-2.75v2h2.5l1,-1v-5l-1,-1h-7l-1,1v3z" /></svg> Reset','click':function(){_obj.reset();}});
				table.addEventListener('focus',function(e){ _obj._focussed = true; },true);
				table.addEventListener('mouseenter',function(e){ _obj._focussed = false; },false);
				table.addEventListener('mouseleave',function(e){ _obj._focussed = false; },false);
			}

			html = '';
			if(this.order.length > 0){
				th = '<th scope="row"></th>';
				nc = this.order.length;
				for(c = 0; c < nc; c++){
					th += '<th scope="col" data-col="'+(c+1)+'"><div><span class="heading" tabindex="0" contenteditable>'+escapeHTML(this.order[c].value)+'</span><button type="button" class="menu" tabindex="0" aria-label="Column options" aria-haspopup="true" aria-expanded="false"><svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" fill="currentColor" viewBox="0 0 16 16"><path d="M7.247 11.14 2.451 5.658C1.885 5.013 2.345 4 3.204 4h9.592a1 1 0 0 1 .753 1.659l-4.796 5.48a1 1 0 0 1-1.506 0z"/></svg></button></div></th>';
				}
				html += '<thead><tr data-row="0">'+th+'</tr></thead><tbody>';
				for(r = 0; r < this.data.length; r++){
					tr = '<th scope="row" tabindex="0" draggable="true" title="Drag to reorder row (or press Alt+ArrowUp / Alt+ArrowDown)" aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown">'+(r+1)+'</th>';
					for(c = 0; c < nc; c++){
						tr += '<td data-col="'+(c+1)+'" contenteditable>'+escapeHTML(this.data[r].cols[this.order[c].column])+'</td>';
					}
					html += '<tr data-row="'+(r+1)+'">'+tr+'</tr>';
				}
				html += '</tbody><tfoot class="oi-add-row"><tr><td colspan="'+(nc+1)+'"><button type="button" class="oi-add-row-button" aria-label="Add row at the bottom"><svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M7 1h2v6h6v2H9v6H7V9H1V7h6z"/></svg> Add row</button></td></tr></tfoot>';

				table.innerHTML = html;
				rows = table.querySelectorAll('tr');
				table.querySelectorAll('th[data-col]').forEach(function(el,i){
					el.addEventListener('click',function(e){
						// Patch: e.originalTarget is Firefox-only. Use a portable check that
						// ignores clicks on the editable heading, the menu button and menu items.
						var t = e.target;
						if(t.closest('.menu') || t.closest('ul[role=menu]') || t.closest('[contenteditable]')) return;
						_obj.toggleSelect("col",getCol(el),e.shiftKey,e.ctrlKey);
					});
				});
				table.querySelectorAll('th .heading').forEach(function(el,i){
					el.addEventListener('keydown',function(e){ if(e.key=="Enter"){ e.preventDefault(); _obj.toggleSelect("col",getCol(el),e.shiftKey,e.ctrlKey); } });
				});
				table.querySelectorAll('th .menu').forEach(function(el,i){
					el.addEventListener('click',function(e){ if(e.target==el || el==e.target.closest('.menu')){ _obj.toggleMenu(el); } });
					el.addEventListener('keypress',function(e){ if(e.key === "Enter" && e.target==el){ e.preventDefault(); el.click(); } });
				});
				table.querySelectorAll('[scope=row]').forEach(function(el,i){
					el.addEventListener('click',function(e){ _obj.toggleSelect("row",getRow(el),e.shiftKey,e.ctrlKey); });
					el.addEventListener('keydown',function(e){
						var row;
						if(e.key=="Enter"){
							e.preventDefault();
							_obj.toggleSelect("row",getRow(el),e.shiftKey,e.ctrlKey);
						} else if(e.altKey && (e.key=="ArrowUp" || e.key=="ArrowDown")){
							// Patch: keyboard alternative to dragging rows
							e.preventDefault();
							row = getRow(el);
							_obj.moveRow(row, row + (e.key=="ArrowUp" ? -1 : 1));
						}
					});
				});
				// Patch: "Add row" control at the bottom of the table
				var addRowBtn = table.querySelector('.oi-add-row-button');
				if(addRowBtn) addRowBtn.addEventListener('click', function(e){
					e.preventDefault();
					_obj.addRow();
				});
				// Patch: drag rows by their row-number cell. Handler properties are
				// reassigned on each render, so no listeners accumulate.
				table.ondragstart = function(e){
					var t = e.target,
						th = (t && t.closest) ? t.closest('th[scope=row]') : null,
						tr = th ? th.closest('tbody tr[data-row]') : null;
					if(!tr) return;
					dragFrom = getRow(tr);
					dragFromRow = tr;
					tr.classList.add('oi-dragging');
					if(e.dataTransfer){
						e.dataTransfer.effectAllowed = 'move';
						try { e.dataTransfer.setData('text/plain', String(dragFrom)); } catch(err) {}
					}
				};
				table.ondragover = function(e){
					var t = e.target,
						tr = (t && t.closest) ? t.closest('tbody tr[data-row]') : null,
						rect, before;
					if(dragFrom === null) return;
					if(!tr){ clearDropMarker(); return; }
					e.preventDefault();
					if(e.dataTransfer) e.dataTransfer.dropEffect = 'move';
					rect = tr.getBoundingClientRect();
					before = e.clientY < rect.top + rect.height / 2;
					setDropMarker(tr, before);
				};
				table.ondragleave = function(e){
					if(dragFrom === null) return;
					if(!e.relatedTarget || !table.contains(e.relatedTarget)) clearDropMarker();
				};
				table.ondrop = function(e){
					var t = e.target,
						tr = (t && t.closest) ? t.closest('tbody tr[data-row]') : null,
						rect, before, target, from, to;
					if(dragFrom === null) return;
					if(!tr){ resetRowDrag(); return; }
					e.preventDefault();
					rect = tr.getBoundingClientRect();
					before = e.clientY < rect.top + rect.height / 2;
					target = getRow(tr);
					from = dragFrom;
					resetRowDrag();
					if(from !== target){
						// convert the drop position (before/after the hovered row) to the
						// row's final 1-based position
						to = before
							? target - (from < target ? 1 : 0)
							: target + (from < target ? 0 : 1);
						_obj.moveRow(from, to);
					}
				};
				table.ondragend = function(){
					resetRowDrag();
				};
				// Patch: updateTable() runs on every row/column change, so only bind the
				// focusout handler to the (persistent) table element once
				if(!table._csvFocusoutBound){
					table._csvFocusoutBound = true;
					table.addEventListener('focusout',function(e){
						_obj.updateByDom(e.target);
					});
				}
			}else{
				msg.log('No data loaded.');
			}
			this.updateCSV(nosave);
			sel = 0;
			for(i = 0; i < this.selected.col.length; i++){
				if(this.selected.col[i]) sel++;
			}
			if(sel > 0) this.updateSelection();
			return this;
		};
		this.updateByDom = function(e){
			var pos = getPos(e);
			var nc,old,update = false,v,vel,th;
			if(e.hasAttribute('contenteditable')) vel = e;
			else {
				th = e.closest('th');
				// Patch: focus can leave from controls in the table footer, which are
				// not inside a <th>; there is no cell value to update in that case.
				if(!th) return this;
				vel = th.querySelector('.heading');
			}
			if(vel) v = vel.textContent;
			else return this;
			if(isNaN(pos.row) || isNaN(pos.col)) return this;
			// 0-index
			pos.row--;
			pos.col--;
			if(pos.row==-1){
				// Need to update the order and all the rows
				old = this.order[pos.col].value;
				if(old != v){
					update = true;
					this.order[pos.col].value = v;
					nc = this.order.length;
					this.updateCSV();
				}
			}else{
				if(this.data[pos.row].cols[this.order[pos.col].column] != v){
					update = true;
					this.data[pos.row].cols[this.order[pos.col].column] = v;
					this.updateCSV();
				}
			}
			return this;
		};
		this.updateCSV = function(nosave){
			this._csv = this.buildCSV();

			// Update original source
			if(opts.src && document.getElementById(opts.src)){
				var a = document.getElementById(opts.src);
				if(a.value !== this._csv){
					// Patch: tell listeners about the change (e.g. ProcessWire's
					// unsaved-changes tracking), except for the initial normalization
					// that happens when the editor is first opened.
					var reportChange = this._sourceInit === true;
					a.value = this._csv;
					if(reportChange){
						_syncing = true;
						try {
							a.dispatchEvent(new Event('change', {'bubbles':true}));
						} catch(e) {
							// ignore (Event constructor not available)
						} finally {
							_syncing = false;
						}
					}
				}
				this._sourceInit = true;
			}

			if(!nosave){
				// Store the current situation
				memory.unshift({'data':clone(this.data),'order':clone(this.order)});
				// Remove old steps
				if(memory.length > 20) memory = memory.slice(0,20);
			}
			return this;
		};
		this.buildCSV = function(){
			var csv = '',c,r,v;
			for(c = 0; c < this.order.length; c++){
				csv += (c > 0 ? ',':'')+csvValue(this.order[c].value);
			}
			csv += '\n';
			for(r = 0; r < this.data.length; r++){
				for(c = 0; c < this.order.length; c++){
					csv += (c > 0 ? ',':'')+csvValue(this.data[r].cols[this.order[c].column]);
				}
				csv += '\n';
			}
			return csv;
		};
		this.saveCSV = function(){
			var file,type;
			file = _url||"data.csv";
			file = file.substring(file.lastIndexOf("\/")+1,);
			type = "text/csv";

			if(this._csv!=this._csvoriginal) file = file.replace(/\.csv/,'_modified.csv');

			var textFileAsBlob = new Blob([this._csv||""], {type:type});
			function destroyClickedElement(event){ document.body.removeChild(event.target); }
			var dl = document.createElement("a");
			dl.download = file;
			dl.innerHTML = "Download File";
			if(window.webkitURL != null){
				// Chrome allows the link to be clicked without actually adding it to the DOM.
				dl.href = window.webkitURL.createObjectURL(textFileAsBlob);
			}else{
				// Firefox requires the link to be added to the DOM before it can be clicked.
				dl.href = window.URL.createObjectURL(textFileAsBlob);
				dl.onclick = destroyClickedElement;
				dl.style.display = "none";
				document.body.appendChild(dl);
			}
			dl.click();
			return this;
		};
		this.toggleMenu = function(e){
			return menu.toggle(e);
		};
		this.loadMemory = function(delta){
			_memory += delta;
			if(_memory < 0){
				_memory = 0;
				delta = 0;
			}else if(_memory >= memory.length){
				_memory = memory.length-1;
				delta = 0;
			}
			if(delta != 0){
				// Load memory
				this.data = clone(memory[_memory].data);
				this.order = clone(memory[_memory].order);
				this.updateTable(true);
			}
			return this;
		};
		addEventListener('keydown',function(e){
			if(_obj._focussed){
				if(e.key=="Delete") _obj.delete();
				if(e.key.toLowerCase()=="z" && e.ctrlKey){
					_obj.loadMemory(e.shiftKey ? -1 : 1);
				}
			}
		});
		return this;
	};

	// Patch: the default styles are no longer injected from JavaScript. They live in
	// assets/oi.csv.editor.css and are loaded by InputfieldCsvEditor.module with
	// $config->styles->add() (see assets/README.md).

	function getRow(el){ var row = (el.hasAttribute('data-row') ? el : el.closest('[data-row]')); return row ? parseInt(row.getAttribute('data-row')) : NaN; }
	function getCol(el){ var cel = (el.hasAttribute('data-col') ? el : el.closest('[data-col]'))||el; return parseInt(cel.getAttribute('data-col')); }
	function getPos(el){ return {'col':getCol(el),'row':getRow(el)}; }
	function clone(d){ return JSON.parse(JSON.stringify(d)); }
	function addButton(el,opt){
		if(!opt) opt = {};
		var btn = document.createElement('button');
		// Patch: buttons must not submit a surrounding form (e.g. the ProcessWire page editor)
		btn.setAttribute('type','button');
		// Patch: use the UIkit small button style so the toolbar matches the admin theme
		btn.className = 'uk-button uk-button-default uk-button-small';
		btn.innerHTML = opt.html||'Button';
		if(opt.label) btn.setAttribute('aria-label',opt.label);
		if(typeof opt.click) btn.addEventListener('click',opt.click);
		el.appendChild(btn);
		return btn;
	}

	// Set our default column-menu items
	if(!OI.CSVEditorMenuOptions) OI.CSVEditorMenuOptions = {};
	function addMenu(list){
		for(var id in list) OI.CSVEditorMenuOptions[id] = list[id];
	}
	addMenu({
		'select': {
			'type':'button','title':'Select column','icon': '<path d="M2,7v-2h5v-5h2v5h5v2h-5v5h-2v-5z"/>',
			'fn': function(el){
				var c = getCol(el);
				this.select("col",c,false,false);
				this.setFocus(c);
			}
		},
		'deselect':{
			'type':'button','title':'Deselect column','icon': '<path d="M2,7v-2h12v2h-12z"/>',
			'fn': function(el){
				var c = getCol(el);
				this.deselect("col",c,false,false);
				this.setFocus(c);
			}
		},
		'copycol':{
			'type':'button','title':'Copy column','icon':'<path d="M4,1h7l3,3v8h-10v-11zM5,2.5v9h7.5v-7l-2.5,-2h-5zM2,4h1.5v10h7v1.5h-8.5v-11.5z"/>',
			'fn': function(el){
				var c = getCol(el);
				this.copyColumn(c);
				this.setFocus(c);
			}
		},
		'sortup':{
			'type':'button','title':'Sort table (increasing)','icon': '<path d="M3,2h1.5v9l1,-1 1,1 -2.75,3 -2.75,-3 1,-1 1,1 v-9zM7,2h3.5v1.5h-3.5zM7,5h5v1.5h-5zM7,8h6.5v1.5h-6.5zM7,11h8v1.5h-8z"/>',
			'fn': function(el){
				var c = getCol(el);
				this.sortBy("col",c,false);
			}
		},
		'sortdown':{
			'type':'button','title':'Sort table (decreasing)','icon': '<path d="M3,2h1.5v9l1,-1 1,1 -2.75,3 -2.75,-3 1,-1 1,1 v-9zM7,2h8v1.5h-8zM7,5h6.5v1.5h-6.5zM7,8h5v1.5h-5zM7,11h3.5v1.5h-3.5z"/>',
			'fn': function(el){
				var c = getCol(el);
				this.sortBy("col",c,true);
			}
		},
		'moveleft':{
			'type':'button','title':'Move column left','icon': '<path d="M2,8l3,-2.75 1,1 -1,1h9v1.5h-9l1,1 -1,1z"/>',
			'fn': function(el){
				var c = getCol(el);
				this.shiftBy("col",c,-1);
			}
		},
		'moveright':{
			'type':'button','title':'Move column right','icon': '<path d="M2,7.25h9l-1,-1 1,-1 3,2.75 -3,2.75 -1,-1 1,-1h-9v-1.5z"/>',
			'fn': function(el){
				var c = getCol(el);
				this.shiftBy("col",c,1);
			}
		},
		'stripnonnumeric':{
			'type':'button','title':'Strip non-numeric characters',
			'fn': function(el){
				var c = getCol(el);
				this.strip("col",c,/[^0-9\.\-\+]/g);
			}
		},
		'delete':{
			'type':'button','title':'Delete column','icon': '<path d="M1,2h5v-1h4v1h5v1.5h-1v11.5h-12v-11.5h1.5v10h9v-10h-11.5M5.5,5h1.5v7h-1.5v-7M9,5h1.5v7h-1.5v-7z"/>',
			'fn': function(el){
				var c = getCol(el);
				this.delete("col",c);
				this.setFocus(c);
			}
		},
		'duplicate':{
			'type':'button','title':'Duplicate column','icon':'<path d="M5,1h10v10h-10v-8.5h1.5v7h7v-7h-8.5zM1,5h3v1.5h-1.5v7h7v-1.5h1.5v3h-10v-10z"/>',
			'fn': function(el){
				var c = getCol(el);
				this.duplicate("col",c);
			}
		},
		'addcol':{
			'type':'button','title':'Add column','icon':'<path d="M2,1h6l2,2v10h-8v-12zM3,2.5v9h6v-9.5l-1,-1h-5zM12.5,6h1.5v2.5h2.5v1.5h-2.5v2.5h-1.5v-2.5h-2.5v-1.5h2.5z"/>',
			'fn': function(el){
				var c = getCol(el);
				this.addColumn("col",c);
				this.setFocus(c+1);
			}
		},
		'separator':{
			'type':'separator'
		}
	});

	function Menu(holder,opts){
		if(!opts) opts = {};
		var ul = document.createElement('ul');
		ul.setAttribute('role','menu');
		ul.setAttribute('aria-orientation','vertical');
		ul.style.display = "none";
		if(opts.id) ul.id = opts.id;
		holder.appendChild(ul);
		ul.classList.add('oi-menu');
		// Patch: use the Popover API (top layer) where available so the menu is painted
		// above the admin's sticky bars; otherwise it is moved to <body> while open.
		var canPopover = (typeof ul.showPopover === 'function');
		if(canPopover) ul.setAttribute('popover','manual');
		this.get = function(){ return ul; };
		this.el = null;
		this.trigger = null;
		var menuObj = this;
		var mouseDownInside = false;
		var mouseDownOnTrigger = false;
		var isOpen = function(){
			if(canPopover){
				try { return ul.matches(':popover-open'); } catch(e) { return false; }
			}
			return ul.style.display !== "none";
		};

		// Patch: the menu is positioned `fixed` so it is never clipped by the scrolling
		// table holder; reposition it if the page/table scrolls or the window resizes.
		var reposition = function(){
			if(isOpen() && menuObj.el) menuObj.setPosition();
		};
		window.addEventListener('scroll', reposition, true);
		window.addEventListener('resize', reposition);

		var menuItems = function(){
			return Array.prototype.slice.call(ul.querySelectorAll('button.button'));
		};
		this.focusItem = function(i){
			var list = menuItems();
			if(!list.length) return this;
			if(i < 0) i = list.length - 1;
			if(i >= list.length) i = 0;
			try { list[i].focus({ preventScroll: true }); } catch(e) { list[i].focus(); }
			return this;
		};
		this.focusTrigger = function(){
			var t = this.trigger;
			if(!t || typeof t.focus !== 'function') return this;
			try { t.focus({ preventScroll: true }); } catch(e) { t.focus(); }
			return this;
		};
		this.addItems = function(items,ctx){
			var i,a,item,id;
			if(typeof items==="string") items = items.split(/,/);
			for(i = 0; i < items.length; i++){
				item = items[i];
				if(typeof item==="string" && item in OI.CSVEditorMenuOptions){
					id = item;
					item = OI.CSVEditorMenuOptions[item];
					item.id = 'oi-menu-'+id;
				}
				item['this'] = ctx||this;
				a = new MenuItem(this,item);
			}
			return this;
		};
		this.show = function(){
			// Patch: while open, the menu lives in <body> (and in the top layer when the
			// Popover API is available), so admin elements can never cover it.
			if(ul.parentNode !== document.body) document.body.appendChild(ul);
			ul.style.display = "";
			if(canPopover){
				try { if(!ul.matches(':popover-open')) ul.showPopover(); } catch(e) {}
			}
			if(this.trigger) this.trigger.setAttribute('aria-expanded','true');
			return this;
		};
		this.hide = function(focusTrigger){
			if(canPopover){
				try { if(ul.matches(':popover-open')) ul.hidePopover(); } catch(e) {}
			}
			ul.style.display = "none";
			// move it back so it is removed along with its inputfield (no body leak)
			if(ul.parentNode === document.body && holder && holder.appendChild) holder.appendChild(ul);
			if(this.trigger) this.trigger.setAttribute('aria-expanded','false');
			this.el = null;
			if(focusTrigger) this.focusTrigger();
			return this;
		};
		this.toggle = function(el){
			if(el != this.el){
				this.show();
				this.el = el;
				this.trigger = el;
				if(el){
					el.setAttribute('aria-haspopup','true');
					el.setAttribute('aria-expanded','true');
				}
				this.setPosition();
				this.focusItem(0);
			}else if(isOpen()){
				this.hide(true);
			}else{
				this.show();
				this.setPosition();
				this.focusItem(0);
			}
			return this;
		};
		this.setPosition = function(){
			// Patch: position the menu in viewport coordinates (position: fixed) and
			// keep it fully inside the window, below the trigger button if possible.
			var btn = this.el;
			if(!btn) return this;
			var pad = 4;
			var r = btn.getBoundingClientRect();
			ul.style.position = 'fixed';
			ul.style.transform = 'none';
			ul.style.left = '0px';
			ul.style.top = '0px';
			var m = ul.getBoundingClientRect();
			var left = Math.round(r.right - m.width);
			var top = Math.round(r.bottom + 2);
			if(left < pad) left = pad;
			if(left + m.width > window.innerWidth - pad) left = Math.max(pad, Math.round(window.innerWidth - m.width - pad));
			if(top + m.height > window.innerHeight - pad){
				var above = Math.round(r.top - m.height - 2);
				top = above >= pad ? above : Math.max(pad, Math.round(window.innerHeight - m.height - pad));
			}
			ul.style.left = left + 'px';
			ul.style.top = top + 'px';
			return this;
		};

		// Patch: keyboard support inside the menu (arrows/Home/End/Escape)
		ul.addEventListener('keydown', function(e){
			var list = menuItems();
			var i = list.indexOf(document.activeElement);
			var key = e.key || '';
			if(key === 'Escape'){
				e.preventDefault();
				e.stopPropagation();
				menuObj.hide(true);
			}else if(key === 'ArrowDown' || key === 'ArrowUp'){
				e.preventDefault();
				if(!list.length) return;
				i += (key === 'ArrowDown' ? 1 : -1);
				menuObj.focusItem(i);
			}else if(key === 'Home' || key === 'End'){
				e.preventDefault();
				menuObj.focusItem(key === 'Home' ? 0 : list.length - 1);
			}else if(key === 'Tab' && e.shiftKey && i <= 0){
				// Shift+Tab from the first item returns to the trigger and closes
				e.preventDefault();
				menuObj.hide(true);
			}
		});

		// Patch: Escape anywhere closes the open menu
		document.addEventListener('keydown', function(e){
			if((e.key || '') !== 'Escape') return;
			if(!isOpen() || !menuObj.el) return;
			menuObj.hide(true);
		});

		// Patch: clicking outside the menu (or its trigger) closes it
		document.addEventListener('mousedown', function(e){
			var t = e.target;
			mouseDownOnTrigger = !!(menuObj.trigger && t && (menuObj.trigger === t || menuObj.trigger.contains(t)));
			if(!isOpen() || !menuObj.el) return;
			if(!t || ul.contains(t)) return;
			if(mouseDownOnTrigger) return;
			menuObj.hide(false);
		}, true);

		// Patch: close when focus leaves the menu (e.g. tabbing past the last item),
		// but not when the focus change is the result of clicking inside the menu
		ul.addEventListener('mousedown', function(){ mouseDownInside = true; }, true);
		document.addEventListener('mouseup', function(){
			mouseDownInside = false;
			mouseDownOnTrigger = false;
		}, true);
		ul.addEventListener('focusout', function(e){
			if(mouseDownInside) return;
			if(!isOpen()) return;
			var to = e.relatedTarget;
			if(to && ul.contains(to)) return;
			// Clicking the trigger leaves the menu open (its click toggles it); moving
			// focus to the trigger with the keyboard (shift+tab) closes the menu.
			if(to && menuObj.trigger && to === menuObj.trigger && mouseDownOnTrigger) return;
			menuObj.hide(false);
		});

		return this;
	}

	function MenuItem(menu,opt){
		var _obj = this, ul = menu.get(), li = document.createElement('li'), btn;
		if(opt.type=="button"){
			li.setAttribute('role','none');
			li.classList.add('oi-menu-item');
			btn = document.createElement('button');
			// Patch: buttons must not submit a surrounding form (e.g. the ProcessWire page editor)
			btn.setAttribute('type','button');
			btn.setAttribute('role','menuitem');
			btn.setAttribute('aria-label',opt.title);
			btn.setAttribute('id',opt.id);
			btn.classList.add('button');
			btn.setAttribute('tabindex','0');
			btn.innerHTML = (opt.icon ? '<svg xmlns="http://www.w3.org/2000/svg" fill="currentColor" viewBox="0 0 16 16">'+opt.icon+'</svg>' : '')+'<span class="label">'+opt.title+'</span>'+(opt.key ? '<span class="key">'+opt.key.label+'</span>' : '');
			if(typeof opt.fn==="function"){
				btn.addEventListener('click',function(e){
					e.preventDefault();
					opt.fn.call(opt['this']||_obj,menu.el);
					// Patch: return focus to the trigger when the item was activated
					// from inside the menu (unless the action moved focus itself).
					var active = document.activeElement;
					var restore = !active || active === document.body || ul.contains(active);
					menu.hide(restore);
				});
			}
			if(opt.key && typeof opt.key.fn==="function"){
				addEventListener('keydown',function(e){
					if(e.key==opt.key.label){
						opt.key.fn.call(opt['this']||_obj,menu.el);
						menu.hide();
					}
				});
			}
			li.appendChild(btn);
		}else if(opt.type=="separator"){
			li.classList.add('separator');
			li.setAttribute('role','separator');
		}
		ul.appendChild(li);
		this.li = li;
		this.opt = opt;
		return this;
	}

	if(!OI.logger){
		OI.logger = function(title){
			title = title||"OI Logger";
			this.logging = (location.search.indexOf('debug=true') >= 0);
			if(console && typeof console.log==="function"){
				this.log = function(){ if(this.logging){ console.log.apply(null,getParam(arguments)); } };
				this.info = function(){ console.info.apply(null,getParam(arguments)); };
				this.warn = function(){ console.warn.apply(null,getParam(arguments)); };
				this.error = function(){ console.error.apply(null,getParam(arguments)); };
			}
			function getParam(){
				var a,str,ext,n;
				a = Array.prototype.slice.call(arguments[0], 0);
				str = (typeof a[0]==="string" ? a[0] : "");
				// Build basic result
				ext = ['%c'+title+'%c: '+str.replace(/<[^\>]*>/g,""),'font-weight:bold;',''];
				n = (str ? 1 : 0);
				// If there are extra parameters passed we add them
				return (a.length > n) ? ext.concat(a.splice(n)) : ext;
			}
			return this;
		};
	}

	function CSVToArray (CSV_string, delimiter) {
		CSV_string = String(CSV_string==null ? "" : CSV_string).replace(/[\n\r]+$/g,"");
		// Patch added when vendoring this library (see assets/README.md):
		// without this, an empty string produces a zero-length regex match in the loop
		// below and pushes into the array forever (RangeError: Invalid array length).
		if(!CSV_string.length) return [[]];
		delimiter = (delimiter || ",");
		var pattern = new RegExp(("(\\" + delimiter + "|\\r?\\n|\\r|^)" + "(?:\"([^\"]*(?:\"\"[^\"]*)*)\"|" + "([^\"\\" + delimiter + "\\r\\n]*))"), "gi");
		var rows = [[]];
		var matches = false;
		while(matches = pattern.exec( CSV_string )){
			var matched_delimiter = matches[1];
			if(matched_delimiter.length && matched_delimiter !== delimiter) rows.push([]);
			var matched_value;
			matched_value = (matches[2]) ? matches[2].replace(new RegExp( "\"\"", "g" ), "\"") : matches[3];
			rows[rows.length - 1].push(matched_value||"");
		}
		return rows;
	}

	/**
	 * Escape a value for safe insertion into HTML
	 *
	 * Patch added when vendoring this library (see assets/README.md).
	 *
	 * @param {string} str
	 * @returns {string}
	 *
	 */
	function escapeHTML (str) {
		return String(str==null ? "" : str)
			.replace(/&/g, "&amp;")
			.replace(/</g, "&lt;")
			.replace(/>/g, "&gt;")
			.replace(/"/g, "&quot;")
			.replace(/'/g, "&#39;");
	}

	/**
	 * Build a CSV field value, quoting it when necessary and escaping quotes
	 *
	 * Patch added when vendoring this library (see assets/README.md).
	 * Upstream only quoted values containing a comma, which lost quotes and
	 * line breaks inside values as soon as the CSV was written back.
	 *
	 * @param {string} val
	 * @returns {string}
	 *
	 */
	function csvValue (val) {
		val = String(val==null ? "" : val);
		if(/[",\r\n]/.test(val)) return '"' + val.replace(/"/g, '""') + '"';
		return val;
	}

	/**
	 * Copy text to the clipboard, with a fallback for browsers/permissions where the
	 * async Clipboard API is unavailable
	 *
	 * Patch added when vendoring this library (see assets/README.md).
	 *
	 * @param {string} text
	 * @param {function} callback called with true/false
	 *
	 */
	function copyText (text, callback) {
		var done = function(ok){ if(typeof callback === 'function') callback(!!ok); };
		var clipboard = navigator.clipboard;
		if(clipboard && typeof clipboard.writeText === 'function'){
			clipboard.writeText(text).then(function(){ done(true); }, function(){ done(legacyCopy(text)); });
		}else{
			done(legacyCopy(text));
		}
	}

	/**
	 * Legacy clipboard copy using a temporary textarea and document.execCommand('copy')
	 *
	 * @param {string} text
	 * @returns {boolean}
	 *
	 */
	function legacyCopy (text) {
		var ta = document.createElement('textarea');
		ta.value = text;
		ta.setAttribute('readonly','');
		ta.style.position = 'fixed';
		ta.style.top = '-1000px';
		ta.style.left = '-1000px';
		document.body.appendChild(ta);
		var ok = false;
		try {
			ta.select();
			ok = document.execCommand && document.execCommand('copy');
		} catch(e) {
			ok = false;
		}
		if(ta.parentNode) ta.parentNode.removeChild(ta);
		return !!ok;
	}

	root.OI = OI||root.OI||{};

})(window || this);