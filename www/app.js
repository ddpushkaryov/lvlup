// app.js — swipe navigation, save/load today, history + calendar.
(function () {
  'use strict';

  // Storage wrapper: use Capacitor Storage when available, fall back to
  // localStorage so the app works in the webview and in a browser too.
  var Storage = (function () {
    var native = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Storage;
    var useNative = !!native && typeof native.get === 'function';
    var mem = {};
    function ok(r) { return Promise.resolve(r); }
    function err() { return Promise.reject(new Error('storage unavailable')); }
    return {
      key: function () { return ok(); },
      get: function (o) {
        if (useNative) return native.get(o);
        try { var v = localStorage.getItem(o.key); return ok({ value: v }); }
        catch (e) { return err(); }
      },
      set: function (o) {
        if (useNative) return native.set(o);
        try { localStorage.setItem(o.key, o.value); return ok(); }
        catch (e) { mem[o.key] = o.value; return ok(); }
      },
      keys: function () {
        if (useNative) return native.keys();
        try {
          var out = [];
          for (var i = 0; i < localStorage.length; i++) {
            var k = localStorage.key(i);
            if (k) out.push(k);
          }
          return ok({ values: out });
        } catch (e) { return ok({ values: Object.keys(mem) }); }
      },
      remove: function (o) {
        if (useNative) return native.remove(o);
        try { localStorage.removeItem(o.key); delete mem[o.key]; return ok(); }
        catch (e) { delete mem[o.key]; return ok(); }
      },
      clear: function () {
        if (useNative) return native.clear();
        try { localStorage.clear(); mem = {}; return ok(); }
        catch (e) { mem = {}; return ok(); }
      }
    };
  })();
  var STORE = 'lvlup_entries'; // Storage key holding all saved days

  // ---------- helpers ----------
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function fmtDateKey(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  var UKRAINIAN = ['Неділя','Понеділок','Вівторок','Середа','Четвер','П’ятниця','Субота'];
  var MONTHS = ['Січень','Лютий','Березень','Квітень','Травень','Червень','Липень','Серпень','Вересень','Жовтень','Листопад','Грудень'];

  function dayOfYear(d) {
    var start = new Date(d.getFullYear(), 0, 1);
    var diff = d.getTime() - start.getTime();
    return Math.floor(diff / 86400000);
  }

  // Short summary of a saved day for the calendar cell.
  function summaryText(entry) {
    var parts = [];
    var p1 = entry.page1 || {}, p2 = entry.page2 || {};
    var checked = function (obj) {
      var n = 0;
      for (var k in obj) { if (obj[k] === true) n++; }
      return n;
    };
    var c1 = checked(p1);
    var c2 = checked(p2);
    var total = c1 + c2;
    if (p1['pri-1'] || p1['pri-2'] || p1['pri-3']) { parts.push('3 пріоритети'); }
    if (p2['learned-1'] || p2['learned-2'] || p2['learned-3']) { parts.push('роздуми'); }
    if (total > 0) { parts.push(total + ' ✓'); }
    if (parts.length === 0) { parts.push('заповнено'); }
    return parts.join(' · ');
  }

  // ---------- element refs ----------
  var $ = function (id) { return document.getElementById(id); };
  var viewToday = $('view-today'), viewHistory = $('view-history'), viewDay = $('view-day');

  // ---------- date header ----------
  var today = new Date();
  $('today-day').textContent = UKRAINIAN[today.getDay()];
  $('today-date').textContent = today.getDate() + ' ' + MONTHS[today.getMonth()] + ' ' + today.getFullYear();
  $('p1-dayname').textContent = UKRAINIAN[today.getDay()];
  $('p2-dayname').textContent = UKRAINIAN[today.getDay()];
  $('p1-daynum').textContent = dayOfYear(today) + 1;
  $('p2-daynum').textContent = dayOfYear(today) + 1;

  // ---------- swipe ----------
  function makeSwipe(trackId) {
    var track = $(trackId);
    var page = track.querySelectorAll('.swipe-page').length; // 2
    var index = 0;
    var startX = 0, startY = 0, dragging = false, moved = false;
    // Width of the visible swipe viewport. The track is translated in % of its own width,
    // so the drag must be measured against the viewport, not the window.
    function vpWidth() { var vp = track.parentElement; return vp && vp.clientWidth ? vp.clientWidth : window.innerWidth; }

    function render() {
      track.style.transform = 'translateX(' + (-index * 100) + '%)';
      keepViewportAtZero();
    }
    // The viewport must never be scrolled sideways: focusing a field off-screen
    // would otherwise shift both pages (styles.css .swipe-viewport is overflow:clip,
    // this is the guard for engines that still scroll it).
    function keepViewportAtZero() {
      var vp = track.parentElement;
      if (vp && vp.scrollLeft !== 0) vp.scrollLeft = 0;
    }
    (function () {
      var vp = track.parentElement;
      if (vp) vp.addEventListener('scroll', keepViewportAtZero);
    })();
    function updateIndicator() {
      if (trackId === 'swipe-track') {
        $('pn-indicator').textContent = (index + 1) + ' / 2';
      }
    }
    function onDown(e) {
      dragging = true; moved = false;
      var t = e.touches ? e.touches[0] : e;
      startX = t.clientX; startY = t.clientY;
      track.classList.add('drag');
    }
    function onMove(e) {
      if (!dragging) return;
      var t = e.touches ? e.touches[0] : e;
      var dx = t.clientX - startX;
      var dy = t.clientY - startY;
      if (!moved && Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 10) return; // vertical scroll
      moved = true;
      var pct = -index * 100 + (dx / vpWidth()) * 100;
      // resistance at edges
      if ((index === 0 && dx > 0) || (index === page - 1 && dx < 0)) pct = -index * 100 + (dx / vpWidth()) * 100 * 0.35;
      track.style.transform = 'translateX(' + pct + '%)';
      if (e.cancelable) e.preventDefault();
    }
    function onUp() {
      if (!dragging) return;
      dragging = false;
      track.classList.remove('drag');
      var t = track.querySelector('.swipe-page');
      var w = t ? t.offsetWidth : window.innerWidth;
      var dx = /* captured below */ 0;
      // use last delta via transform is unreliable; use moved + threshold on pointer
      if (moved) {
        // recompute delta from stored start
        if (lastDelta < -40 && index < page - 1) index++;
        else if (lastDelta > 40 && index > 0) index--;
      }
      render();
      updateIndicator();
    }
    var lastDelta = 0;
    function onDown2(e) {
      dragging = true; moved = false; lastDelta = 0;
      var tt = e.touches ? e.touches[0] : e;
      startX = tt.clientX; startY = tt.clientY;
      track.classList.add('drag');
    }
    function onMove2(e) {
      if (!dragging) return;
      var tt = e.touches ? e.touches[0] : e;
      var dx = tt.clientX - startX;
      // A mouse move with no button pressed means the mouseup was missed: end the drag.
      if (!e.touches && e.buttons === 0) { onUp2(); return; }
      var dy = tt.clientY - startY;
      if (!moved && Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 10) return;
      moved = true; lastDelta = dx;
      var pct;
      if ((index === 0 && dx > 0) || (index === page - 1 && dx < 0)) {
        pct = -index * 100 + (dx / vpWidth()) * 100 * 0.35;
      } else {
        pct = -index * 100 + (dx / vpWidth()) * 100;
      }
      track.style.transform = 'translateX(' + pct + '%)';
      if (e.cancelable) e.preventDefault();
    }
    function onUp2() {
      if (!dragging) return;
      dragging = false;
      track.classList.remove('drag');
      if (moved) {
        if (lastDelta < -40 && index < page - 1) index++;
        else if (lastDelta > 40 && index > 0) index--;
      }
      render();
      updateIndicator();
    }

    // A cancelled touch (system gesture, interruption) must not commit a page change:
    // it only releases the drag and snaps back to the current page.
    function onCancel2() {
      if (!dragging) return;
      dragging = false; moved = false; lastDelta = 0;
      track.classList.remove('drag');
      render();
    }
    track.addEventListener('touchstart', onDown2, { passive: true });
    track.addEventListener('touchmove', onMove2, { passive: false });
    track.addEventListener('touchend', onUp2);
    track.addEventListener('touchcancel', onCancel2);
    // mouse fallback (for desktop testing)
    track.addEventListener('mousedown', function (e) {
      // Clicks and text selection inside fields must not start a page drag.
      if (e.target && e.target.closest && e.target.closest('input,textarea,select,button,label,a')) return;
      onDown2(e);
    });
    window.addEventListener('mousemove', function (e) { if (dragging) onMove2(e); });
    window.addEventListener('mouseup', function (e) { if (dragging) onUp2(e); });

    return {
      go: function (i) { index = Math.max(0, Math.min(page - 1, i)); render(); updateIndicator(); },
      get index() { return index; }
    };
  }

  var sw = makeSwipe('swipe-track');

  // ---------- data collection ----------
  function collectPage(pageEl) {
    var data = {};
    pageEl.querySelectorAll('[data-field]').forEach(function (el) {
      var name = el.getAttribute('data-field');
      if (el.type === 'checkbox') {
        data[name] = el.checked;
      } else {
        data[name] = el.value || '';
      }
    });
    // ratings
    pageEl.querySelectorAll('.rating').forEach(function (r) {
      var group = r.getAttribute('data-group');
      var vals = [];
      r.querySelectorAll('.dot, .rdot').forEach(function (d) {
        vals.push(d.classList.contains('filled') ? +d.getAttribute('data-val') : 0);
      });
      data['rating:' + group] = vals;
    });
    return data;
  }

  function applyPage(pageEl, data) {
    pageEl.querySelectorAll('[data-field]').forEach(function (el) {
      var name = el.getAttribute('data-field');
      if (el.type === 'checkbox') {
        el.checked = !!data[name];
      } else {
        el.value = data[name] || '';
      }
    });
    pageEl.querySelectorAll('.rating').forEach(function (r) {
      var group = r.getAttribute('data-group');
      var vals = data['rating:' + group] || [];
      r.querySelectorAll('.dot, .rdot').forEach(function (d) {
        var v = +d.getAttribute('data-val');
        d.classList.toggle('filled', vals[v - 1] === v);
      });
    });
    growAll(pageEl);
  }

  // ---------- field layout: textareas grow with their text; time fields take 2 digits ----------
  function growField(el) {
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 'px';
  }
  function growAll(root) {
    (root || document).querySelectorAll('textarea.editable').forEach(growField);
  }
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t.tagName === 'TEXTAREA' && (t.classList.contains('editable') || t.classList.contains('rem-notes'))) growField(t);
    if (t.classList.contains('pnum-in')) onSlotInput(t, e);
  }, true);

  // ---------- time slots: 2 digits each, then the next slot / plan text ----------
  // A slot that was tapped to edit it is marked pointer-entered; typing into it must not jump.
  var pointerSlot = null;
  document.addEventListener('pointerdown', function (e) {
    var t = e.target;
    pointerSlot = (t && t.classList && t.classList.contains('pnum-in')) ? t : null;
  }, true);
  function nextSlot(el) {
    var all = Array.prototype.slice.call(document.querySelectorAll('.pnum-in'));
    var i = all.indexOf(el);
    return i >= 0 && i + 1 < all.length ? all[i + 1] : null;
  }
  function onSlotInput(t, e) {
    t.value = t.value.replace(/\D/g, '').slice(0, 2);
    if (t.value.length !== 2) return;
    if (e && e.inputType === 'deleteContentBackward') return;
    var tappedNow = pointerSlot === t;
    pointerSlot = null; // a tap only suppresses the next jump, not every later typing
    if (tappedNow) return;
    var field = t.getAttribute('data-field') || '';
    if (/from$/.test(field)) {
      // hour filled -> into the minutes slot of the same row
      var toSlot = nextSlot(t);
      if (toSlot) toSlot.focus();
    } else if (/to$/.test(field)) {
      // minutes filled -> into this row's plan text
      var row = t.closest('.planrow');
      var task = row && row.querySelector('textarea.ppl');
      if (task) task.focus();
    }
  }

  // rating tap handlers
  document.querySelectorAll('.rating').forEach(function (r) {
    r.addEventListener('click', function (e) {
      var dot = e.target.closest('.dot, .rdot');
      if (!dot) return;
      var v = +dot.getAttribute('data-val');
      var vals = [];
      r.querySelectorAll('.dot, .rdot').forEach(function (d) {
        vals.push(+d.getAttribute('data-val'));
        d.classList.toggle('filled', +d.getAttribute('data-val') <= v);
      });
    });
  });

  // ---------- save / load today ----------
  function collectToday() {
    return { page1: collectPage($('page1')), page2: collectPage($('page2')), savedAt: new Date().toISOString() };
  }

  $('btn-save').addEventListener('click', function () {
    var entry = collectToday();
    var key = fmtDateKey(today);
    Storage.key(STORE).then(function () {}).catch(function () {});
    Storage.set({ key: key, value: JSON.stringify(entry) });
    Storage.keys().then(function (r) {
      if (r.values.indexOf(key) === -1) {
        Storage.save({ key: key, value: JSON.stringify(entry) });
      }
    }).catch(function () {
      Storage.save({ key: key, value: JSON.stringify(entry) });
    });
    flashSave();
  });

  function flashSave() {
    var b = $('btn-save');
    var old = b.textContent;
    b.textContent = 'Saved ✓';
    setTimeout(function () { b.textContent = old; }, 1200);
  }

  function loadToday() {
    return Storage.get({ key: fmtDateKey(today) }).then(function (r) {
      if (!r.value) return null;
      return JSON.parse(r.value);
    }).catch(function () { return null; });
  }

  function applyEntryToToday(entry) {
    if (!entry) return;
    applyPage($('page1'), entry.page1 || {});
    applyPage($('page2'), entry.page2 || {});
  }

  // ---------- view switching ----------
  function show(view) {
    viewToday.classList.remove('view-active');
    viewHistory.classList.remove('view-active');
    viewDay.classList.remove('view-active');
    view.classList.add('view-active');
  }

  $('btn-history').addEventListener('click', function () {
    show(viewHistory);
    renderCalendar();
  });
  $('btn-back').addEventListener('click', function () { show(viewToday); });

  // ---------- reminders page ----------
  var viewReminders = $('view-reminders');

  function fmtDateLabel(key) {
    var p = key.split('-');
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return UKRAINIAN[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
  }

  function renderReminders() {
    var box = $('rem-list');
    box.innerHTML = '';
    loadReminders().then(function (list) {
      list.sort(function (a, b) {
        return (a.date + a.eventTime) < (b.date + b.eventTime) ? -1 : 1;
      });
      if (list.length === 0) {
        var none = document.createElement('div');
        none.className = 'rem-none';
        none.textContent = 'Нагадувань ще немає';
        box.appendChild(none);
        return;
      }
      list.forEach(function (r) {
        var row = document.createElement('div');
        row.className = 'rem-item';
        var head = document.createElement('div');
        head.className = 'rem-item-head';
        head.textContent = fmtDateLabel(r.date) + ' · ' + r.eventTime + ' — ' + r.title;
        var meta = document.createElement('div');
        meta.className = 'rem-item-meta';
        meta.textContent = 'нагадати о ' + r.remindAt + (r.notes ? ' · ' + r.notes : '');
        var del = document.createElement('button');
        del.type = 'button';
        del.className = 'tb-btn rem-del';
        del.textContent = 'Видалити';
        del.addEventListener('click', function () {
          if (!confirm('Видалити нагадування?')) return;
          deleteReminder(r.id).then(renderReminders).then(scheduleAllReminders).then(refreshDayPlanIfOpen).then(updateBellBadge);
        });
        row.appendChild(head);
        row.appendChild(meta);
        row.appendChild(del);
        box.appendChild(row);
      });
    });
  }

  // Bell badge: count of reminders whose notify time is still in the future.
  function updateBellBadge() {
    var badge = $('bell-badge');
    if (!badge) return;
    loadReminders().then(function (list) {
      var now = Date.now();
      var up = list.filter(function (r) {
        var at = new Date(r.date + 'T' + r.remindAt).getTime();
        return at > now;
      }).length;
      if (up > 0) {
        badge.textContent = up > 9 ? '9+' : '' + up;
        badge.hidden = false;
      } else {
        badge.hidden = true;
      }
    });
  }

  $('btn-reminders').addEventListener('click', function () {
    show(viewReminders);
    renderReminders();
  });
  $('rem-back').addEventListener('click', function () { show(viewHistory); });

  $('rem-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var input = {
      date: $('rem-date').value,
      eventTime: $('rem-event-time').value,
      remindAt: $('rem-remind-time').value,
      title: $('rem-title').value,
      notes: $('rem-notes').value,
      planDate: $('rem-plan-date').value || ''
    };
    $('rem-error').textContent = '';
    addReminder(input).then(function () {
      $('rem-title').value = '';
      $('rem-notes').value = '';
      $('rem-remind-time').value = '';
      $('rem-event-time').value = '';
      renderReminders();
      scheduleAllReminders();
      updateBellBadge();
      return refreshDayPlanIfOpen();
    }).catch(function (err) {
      $('rem-error').textContent = err.message;
    });
  });

  // ---------- local notifications for reminders (Capacitor plugin; no-op in a browser) ----------
  // Each reminder gets a stable int id (required by the plugin). Notifications for deleted
  // reminders are cancelled; the schedule is rebuilt from the stored list every time.
  function notifPlugin() {
    var p = window.Capacitor && window.Capacitor.Plugins;
    return p && p.LocalNotifications ? p.LocalNotifications : null;
  }
  function notifId(str) {
    var h = 0;
    for (var i = 0; i < str.length; i++) { h = (h * 31 + str.charCodeAt(i)) | 0; }
    return Math.abs(h) || 1;
  }
  function scheduleAllReminders() {
    var plugin = notifPlugin();
    if (!plugin) return Promise.resolve(false);
    return loadReminders().then(function (list) {
      var now = Date.now();
      var upcoming = list.filter(function (r) {
        var at = new Date(r.date + 'T' + r.remindAt).getTime();
        return at > now;
      });
      return Promise.resolve(plugin.checkPermissions()).then(function (st) {
        if (st && st.display === 'granted') return true;
        return Promise.resolve(plugin.requestPermissions()).then(function (rq) {
          return !!(rq && rq.display === 'granted');
        });
      }).then(function (granted) {
        if (!granted) return false;
        // cancel everything we scheduled before, then schedule the current list
        return Promise.resolve(plugin.getPending()).then(function (pending) {
          var ids = (pending && pending.notifications || []).map(function (n) { return { id: n.id }; });
          return ids.length ? plugin.cancel({ notifications: ids }) : null;
        }).then(function () {
          if (upcoming.length === 0) return true;
          return plugin.schedule({
            notifications: upcoming.map(function (r) {
              return {
                id: notifId(r.id),
                title: r.title,
                body: 'Подія о ' + r.eventTime + (r.notes ? ' · ' + r.notes : ''),
                schedule: { at: new Date(r.date + 'T' + r.remindAt), allowWhileIdle: true }
              };
            })
          }).then(function () { return true; });
        });
      });
    }).catch(function () { return false; });
  }

  // ---------- reminders -> day plan (Daily plans slots 1..8) ----------
  // A reminder of a date is written into the first free plan slot of that day,
  // starting at the event time. Existing slots are never overwritten.
  var PLAN_SLOTS = 8;
  function planEl(pageEl, n, part) {
    return pageEl.querySelector('[data-field="plan' + n + part + '"]');
  }

  // Reminder-owned plan slots, stored apart from the day entry so a day-reader save (which
  // rebuilds the entry from [data-field] elements and would otherwise drop the marker) can't
  // erase the ownership record. Keyed by dateKey -> [slot numbers].
  var REMINDER_SLOTS_KEY = 'lvlup_reminder_slots';
  function loadReminderSlotMap() {
    return Storage.get({ key: REMINDER_SLOTS_KEY }).then(function (r) {
      var map = {};
      if (r.value) { try { map = JSON.parse(r.value) || {}; } catch (e) { map = {}; } }
      return (typeof map === 'object' && map) ? map : {};
    }).catch(function () { return {}; });
  }
  function saveReminderSlotMap(map) {
    return Storage.set({ key: REMINDER_SLOTS_KEY, value: JSON.stringify(map) });
  }

  // Fills plan slots of pageEl with the reminders of dateKey. Returns the number of
  // reminders that now appear in the plan. Changed slots are also saved to the day entry.
  function applyRemindersToPlans(dateKey, pageEl) {
    if (!pageEl) return Promise.resolve(0);
    return loadReminders().then(function (list) {
      // A reminder is written into the plan of its own event date, and also into the
      // plan of any linked planDate (a reminder can be linked to a plan from any day).
      var mine = list.filter(function (r) { return r.date === dateKey || r.planDate === dateKey; })
        .sort(function (a, b) { return a.eventTime < b.eventTime ? -1 : (a.eventTime > b.eventTime ? 1 : 0); });
      // (eventTime, title) of the live reminders, used to find slots left over from a deleted one.
      var livePairs = new Set();
      mine.forEach(function (r) { livePairs.add(r.eventTime + ' ' + r.title); });
      var fills = {};
      var clears = {};
      var placed = 0;
      return loadReminderSlotMap().then(function (slotMap) {
        var owned = slotMap[dateKey] || [];
        // Clear any slot a previous fill marked as reminder-owned but that no longer matches a
        // live reminder — the ghost a deleted reminder would otherwise leave behind.
        owned.forEach(function (n) {
          var f = planEl(pageEl, n, 'from'), t = planEl(pageEl, n, 'task');
          if (!f || !t) return;
          var key = (f.value || '') + ' ' + (t.value || '');
          if (key && !livePairs.has(key)) {
            f.value = ''; t.value = '';
            clears['plan' + n + 'from'] = true;
            clears['plan' + n + 'task'] = true;
          }
        });
        mine.forEach(function (r) {
          var slots = [];
          for (var n = 1; n <= PLAN_SLOTS; n++) slots.push(n);
          // already present (from an earlier fill)?
          var present = slots.some(function (n) {
            return planEl(pageEl, n, 'task') && planEl(pageEl, n, 'task').value === r.title &&
                   planEl(pageEl, n, 'from') && planEl(pageEl, n, 'from').value === r.eventTime;
          });
          if (present) { placed++; return; }
          var free = slots.filter(function (n) {
            var f = planEl(pageEl, n, 'from'), t = planEl(pageEl, n, 'task');
            return f && t && !f.value && !t.value;
          })[0];
          if (free === undefined) return; // no free slot left
          planEl(pageEl, free, 'from').value = r.eventTime;
          planEl(pageEl, free, 'task').value = r.title;
          fills['plan' + free + 'from'] = r.eventTime;
          fills['plan' + free + 'task'] = r.title;
          placed++;
        });
        if (Object.keys(fills).length === 0 && Object.keys(clears).length === 0) return placed;
        // The slots that belong to live reminders, so a later delete can clear its own ghost:
        // slots we filled before and still match, plus slots filled in this run. (A slot the
        // user typed by hand is never marked here, so a matching reminder's delete won't clear it.)
        var reminderSlots = [];
        owned.forEach(function (n) {
          if (reminderSlots.indexOf(n) !== -1) return;
          var f = planEl(pageEl, n, 'from'), t = planEl(pageEl, n, 'task');
          if (f && t && f.value && t.value && livePairs.has(f.value + ' ' + t.value)) {
            reminderSlots.push(n);
          }
        });
        Object.keys(fills).forEach(function (k) {
          var n = parseInt(k.slice(4, 5), 10);
          if (reminderSlots.indexOf(n) === -1) reminderSlots.push(n);
        });
        // Persist newly filled slots into the day entry (only empty slots there), drop any slot
        // we just cleared, and refresh the decoupled ownership map.
        return Storage.get({ key: dateKey }).then(function (res) {
          var entry = res.value ? JSON.parse(res.value) : { page1: {}, page2: {} };
          entry.page1 = entry.page1 || {};
          Object.keys(fills).forEach(function (k) { if (!entry.page1[k]) entry.page1[k] = fills[k]; });
          Object.keys(clears).forEach(function (k) { delete entry.page1[k]; });
          entry.savedAt = new Date().toISOString();
          return Storage.set({ key: dateKey, value: JSON.stringify(entry) }).then(function () {
            slotMap[dateKey] = reminderSlots;
            return saveReminderSlotMap(slotMap);
          });
        });
      }).then(function () { return placed; });
    }).catch(function () { return 0; });
  }

  // Re-applies today's reminders to the live today page (after add/delete on the reminders page).
  function refreshDayPlanIfOpen() {
    return applyRemindersToPlans(fmtDateKey(today), $('page1'));
  }
  $('day-back').addEventListener('click', function () { show(viewHistory); });

  // ---------- day reader: edit a past entry in place ----------
  var dayEditing = false;
  function setDayEditing(on) {
    dayEditing = on;
    $('day-edit').hidden = on;
    $('day-save').hidden = !on;
  }

  $('day-edit').addEventListener('click', function () {
    if (!dayReaderKey) return;
    setDayEditing(true);
  });

  $('day-save').addEventListener('click', function () {
    if (!dayReaderKey) return;
    var entry = {
      page1: collectPage($('day-page1')),
      page2: collectPage($('day-page2')),
      savedAt: new Date().toISOString()
    };
    Storage.set({ key: dayReaderKey, value: JSON.stringify(entry) }).then(function () {
      dayReaderEntry = entry;
      $('day-reader-sub').textContent = 'Saved entry';
      setDayEditing(false);
    }).catch(function () { alert('Не вдалося зберегти зміни'); });
  });

  $('view-day').addEventListener('click', function (e) {
    if (!dayEditing) return;
    var dot = e.target.closest ? e.target.closest('.dot, .rdot') : null;
    if (!dot) return;
    var r = dot.closest('.rating');
    if (!r) return;
    var v = +dot.getAttribute('data-val');
    r.querySelectorAll('.dot, .rdot').forEach(function (d) {
      d.classList.toggle('filled', +d.getAttribute('data-val') <= v);
    });
  });

  $('day-delete').addEventListener('click', function () {
    if (!dayReaderKey || !dayReaderEntry) { show(viewHistory); return; }
    if (!confirm('Delete this day\u2019s entry?')) return;
    Storage.remove({ key: dayReaderKey }).then(function () {
      show(viewHistory);
      renderCalendar();
    }).catch(function () {
      show(viewHistory);
      renderCalendar();
    });
  });

  // ---------- reminders: events with a reminder, stored apart from day entries ----------
  // { id, date: 'YYYY-MM-DD', eventTime: 'HH:MM', remindAt: 'YYYY-MM-DDTHH:MM', title, notes }
  var REMIND_KEY = 'lvlup_reminders';
  var TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  function loadReminders() {
    return Storage.get({ key: REMIND_KEY }).then(function (r) {
      if (!r.value) return [];
      try {
        var arr = JSON.parse(r.value);
        return Array.isArray(arr) ? arr : [];
      } catch (e) { return []; }
    }).catch(function () { return []; });
  }

  function saveReminders(list) {
    return Storage.set({ key: REMIND_KEY, value: JSON.stringify(list) });
  }

  // Validates one reminder. Returns an error message in Ukrainian, or '' if valid.
  function validateReminder(r) {
    if (!DATE_RE.test(r.date)) return 'Оберіть дату';
    if (!TIME_RE.test(r.eventTime)) return 'Вкажіть час події';
    if (!TIME_RE.test(r.remindAt)) return 'Вкажіть час нагадування';
    if (!r.title || !r.title.trim()) return 'Введіть назву події';
    // reminder may be earlier than the event (same day or a previous day), but not after it
    var ev = new Date(r.date + 'T' + r.eventTime);
    var rem = new Date(r.date + 'T' + r.remindAt);
    if (rem.getTime() > ev.getTime()) return 'Нагадування не може бути пізніше за подію';
    return '';
  }

  function addReminder(input) {
    var r = {
      id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      date: input.date,
      eventTime: input.eventTime,
      remindAt: input.remindAt,
      title: (input.title || '').trim(),
      notes: (input.notes || '').trim(),
      planDate: (input.planDate || '').trim()
    };
    var err = validateReminder(r);
    if (err) return Promise.reject(new Error(err));
    return loadReminders().then(function (list) {
      list.push(r);
      return saveReminders(list).then(function () { return r; });
    });
  }

  function deleteReminder(id) {
    return loadReminders().then(function (list) {
      return saveReminders(list.filter(function (r) { return r.id !== id; }));
    });
  }

  // ---------- backup: export / import (JSON) ----------
  var BACKUP_FORMAT = 'lvlup-backup';
  var BACKUP_VERSION = 1;
  var DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

  function isValidEntry(e) {
    return e && typeof e === 'object' && !Array.isArray(e) &&
      typeof e.page1 === 'object' && typeof e.page2 === 'object';
  }

  function exportBackup() {
    return loadAll().then(function (all) {
      var days = {};
      Object.keys(all).sort().forEach(function (k) {
        if (DAY_KEY_RE.test(k) && isValidEntry(all[k])) days[k] = all[k];
      });
      return {
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        exportedAt: new Date().toISOString(),
        count: Object.keys(days).length,
        days: days
      };
    });
  }

  // Native (Capacitor) apps: a blob <a download> does nothing in an Android WebView, so the
  // backup is written to the app cache and handed to the system share sheet instead.
  function nativePlugins() {
    var p = window.Capacitor && window.Capacitor.Plugins;
    return (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() && p) ? p : null;
  }

  function downloadBackup(obj) {
    var name = 'lvlup-backup-' + fmtDateKey(new Date()) + '.json';
    var text = JSON.stringify(obj, null, 2);
    var plugins = nativePlugins();
    if (plugins && plugins.Filesystem && plugins.Share) {
      return plugins.Filesystem.writeFile({
        path: name,
        data: text,
        directory: 'CACHE',
        encoding: 'utf8'
      }).then(function (res) {
        return plugins.Share.share({
          title: 'LvlUP backup',
          text: 'LvlUP backup ' + fmtDateKey(new Date()),
          url: res.uri,
          dialogTitle: 'Save backup'
        });
      });
    }
    var blob = new Blob([text], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
    return Promise.resolve();
  }

  function parseBackup(text) {
    var data;
    try { data = JSON.parse(text); } catch (e) { throw new Error('Файл не є коректним JSON'); }
    if (!data || data.format !== BACKUP_FORMAT || typeof data.days !== 'object' || data.days === null) {
      throw new Error('Це не резервна копія LvlUP');
    }
    if (data.version !== BACKUP_VERSION) throw new Error('Непідтримувана версія резервної копії');
    var valid = {};
    Object.keys(data.days).forEach(function (k) {
      if (DAY_KEY_RE.test(k) && isValidEntry(data.days[k])) valid[k] = data.days[k];
    });
    if (Object.keys(valid).length === 0) throw new Error('У файлі немає жодного дійсного запису');
    return valid;
  }

  function importBackup(days) {
    var keys = Object.keys(days);
    var p = Promise.resolve();
    keys.forEach(function (k) {
      p = p.then(function () {
        return Storage.set({ key: k, value: JSON.stringify(days[k]) });
      });
    });
    return p.then(function () { return keys.length; });
  }

  $('btn-export').addEventListener('click', function () {
    exportBackup().then(function (obj) {
      if (obj.count === 0) { alert('Немає записів для експорту'); return; }
      return downloadBackup(obj);
    }).catch(function (err) {
      // A user dismissing the share sheet is not a failure; anything else is.
      var msg = String(err && (err.message || err));
      if (/cancel/i.test(msg)) return;
      alert('Не вдалося створити резервну копію: ' + msg);
    });
  });

  $('btn-import').addEventListener('click', function () {
    $('import-file').click();
  });

  $('import-file').addEventListener('change', function (ev) {
    var file = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var days;
      try { days = parseBackup(String(reader.result)); }
      catch (e) { alert(e.message); return; }
      if (!confirm('Імпортувати записи (' + Object.keys(days).length + ')? Записи з такими ж датами буде замінено.')) return;
      importBackup(days).then(function (n) {
        alert('Імпортовано записів: ' + n);
        renderCalendar();
      }).catch(function () { alert('Не вдалося зберегти записи'); });
    };
    reader.onerror = function () { alert('Не вдалося прочитати файл'); };
    reader.readAsText(file);
  });

  // ---------- history / calendar ----------
  var calView = new Date();
  var dayReaderKey = null, dayReaderEntry = null;

  function loadAll() {
    return Storage.keys().then(function (r) {
      var arr = r.values || [];
      var out = {};
      var p = Promise.resolve();
      arr.forEach(function (k) {
        p = p.then(function () {
          return Storage.get({ key: k }).then(function (res) {
            if (res.value) out[k] = JSON.parse(res.value);
          }).catch(function () {});
        });
      });
      return p.then(function () { return out; });
    }).catch(function () { return {}; });
  }

  // ---------- statistics for the shown month ----------
  var RITUAL_KEYS = ['mr-water', 'mr-movement', 'mr-meditation', 'mr-planday',
                     'er-screens', 'er-tidy', 'er-drink', 'er-read'];

  function ritualDone(entry) {
    var p1 = entry.page1 || {}, p2 = entry.page2 || {};
    var n = 0;
    RITUAL_KEYS.forEach(function (k) {
      var src = k.indexOf('mr-') === 0 ? p1 : p2;
      if (src[k] === true) n++;
    });
    return n;
  }

  function energyOf(entry) {
    var vals = (entry.page2 || {})['rating:energy'];
    if (!vals || !vals.length) return null;
    var max = 0;
    vals.forEach(function (v) { if (v > max) max = v; });
    return max || null;
  }

  function currentStreak(all, now) {
    var d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    // today may not be filled yet: start counting from yesterday then
    if (!all[fmtDateKey(d)]) d.setDate(d.getDate() - 1);
    var n = 0;
    while (all[fmtDateKey(d)]) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }

  function renderStats(all, year, month) {
    var el = $('cal-stats');
    if (!el) return;
    var days = 0, ritualSum = 0, energySum = 0, energyDays = 0;
    var daysInMonth = new Date(year, month + 1, 0).getDate();
    for (var d = 1; d <= daysInMonth; d++) {
      var e = all[year + '-' + pad(month + 1) + '-' + pad(d)];
      if (!e) continue;
      days++;
      ritualSum += ritualDone(e);
      var en = energyOf(e);
      if (en) { energySum += en; energyDays++; }
    }
    var streak = currentStreak(all, new Date());
    var ritualPct = days ? Math.round(ritualSum / (days * RITUAL_KEYS.length) * 100) : 0;
    var energyAvg = energyDays ? (energySum / energyDays).toFixed(1) : '—';
    el.innerHTML = '';
    [
      ['Серія днів', streak],
      ['Записів за місяць', days],
      ['Ритуали', ritualPct + '%'],
      ['Енергія (сер.)', energyAvg + (energyDays ? ' / 5' : '')]
    ].forEach(function (pair) {
      var box = document.createElement('div');
      box.className = 'stat';
      var v = document.createElement('div');
      v.className = 'stat-val';
      v.textContent = pair[1];
      var l = document.createElement('div');
      l.className = 'stat-lbl';
      l.textContent = pair[0];
      box.appendChild(v);
      box.appendChild(l);
      el.appendChild(box);
    });
  }

  function renderCalendar() {
    var grid = $('cal-grid');
    grid.innerHTML = '';
    $('cal-month').textContent = MONTHS[calView.getMonth()] + ' ' + calView.getFullYear();
    var year = calView.getFullYear(), month = calView.getMonth();
    var first = new Date(year, month, 1);
    var startDow = first.getDay(); // 0 Sun
    var daysInMonth = new Date(year, month + 1, 0).getDate();
    var todayKey = fmtDateKey(new Date());

    loadAll().then(function (all) {
      renderStats(all, year, month);
      // leading empties
      for (var i = 0; i < startDow; i++) {
        var e = document.createElement('div');
        e.className = 'cal-cell empty';
        grid.appendChild(e);
      }
      for (var d = 1; d <= daysInMonth; d++) {
        (function (day) {
          var key = year + '-' + pad(month + 1) + '-' + pad(day);
          var cell = document.createElement('div');
          cell.className = 'cal-cell';
          if (key === todayKey) cell.classList.add('today');
          if (all[key]) {
            cell.classList.add('has');
            var dot = document.createElement('span');
            dot.className = 'dot';
            cell.appendChild(dot);
            var sum = document.createElement('span');
            sum.className = 'cal-summary';
            sum.textContent = summaryText(all[key]);
            cell.appendChild(sum);
          }
          var num = document.createElement('span');
          num.className = 'num';
          num.textContent = day;
          cell.appendChild(num);
          // future day: a small clock badge so it stands out as "plan ahead"
          if (key > todayKey) {
            var badge = document.createElement('span');
            badge.className = 'cal-future';
            badge.textContent = '🕒';
            badge.title = 'План наперед';
            cell.appendChild(badge);
          }
          cell.addEventListener('click', function () {
            var editFuture = key > todayKey;
            // Read the entry fresh from Storage on each click: the `all` captured
            // when the calendar first rendered is stale after a save, so re-opening
            // a day (future plans, edited priorities) would otherwise show old data.
            Storage.get({ key: key }).then(function (res) {
              openDay(key, res.value ? JSON.parse(res.value) : null, editFuture);
            }).catch(function () { openDay(key, null, editFuture); });
          });
          grid.appendChild(cell);
        })(d);
      }
      $('cal-empty').hidden = !grid.querySelector('.cal-cell:not(.empty)');
    });
  }

  function openDay(key, entry, editFuture) {
    dayReaderKey = key;
    entry = entry || {};
    dayReaderEntry = entry;
    // A future day opens straight into edit mode so the user can plan ahead.
    setDayEditing(!!editFuture);
    var parts = key.split('-');
    var d = new Date(+parts[0], +parts[1] - 1, +parts[2]);
    $('day-title').textContent = UKRAINIAN[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
    $('day-reader-sub').textContent = editFuture
      ? 'План наперед — заповніть і збережіть'
      : (entry ? 'Saved entry' : 'No data saved');
    // clear reader pages then fill
    $('day-page1').innerHTML = '';
    $('day-page2').innerHTML = '';
    // clone live page markup into reader
    var p1 = $('page1').cloneNode(true); p1.id = 'day-page1';
    var p2 = $('page2').cloneNode(true); p2.id = 'day-page2';
    $('day-page1').appendChild(p1);
    $('day-page2').appendChild(p2);
    applyPage($('day-page1'), entry.page1 || {});
    applyPage($('day-page2'), entry.page2 || {});
    show(viewDay);
    swDay.go(0);
    // the day's reminders fill its plan slots (shown with the event time)
    applyRemindersToPlans(key, $('day-page1'));
  }

  $('cal-prev').addEventListener('click', function () {
    calView = new Date(calView.getFullYear(), calView.getMonth() - 1, 1);
    renderCalendar();
  });
  $('cal-next').addEventListener('click', function () {
    calView = new Date(calView.getFullYear(), calView.getMonth() + 1, 1);
    renderCalendar();
  });

  // swipe for day reader
  var swDay = makeSwipe('day-track');

  // ---------- search across saved entries ----------
  function entryTexts(entry) {
    var out = [];
    ['page1', 'page2'].forEach(function (p) {
      var obj = entry[p] || {};
      Object.keys(obj).forEach(function (k) {
        var v = obj[k];
        if (typeof v === 'string' && v.trim()) out.push(v);
      });
    });
    return out;
  }

  function snippetAround(text, q) {
    var i = text.toLowerCase().indexOf(q);
    var start = Math.max(0, i - 30);
    var end = Math.min(text.length, i + q.length + 30);
    return (start > 0 ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '');
  }

  function runSearch(q) {
    var box = $('search-results');
    box.innerHTML = '';
    if (!q) { box.hidden = true; return; }
    loadAll().then(function (all) {
      var keys = Object.keys(all).sort().reverse();
      var found = 0;
      keys.forEach(function (key) {
        if (found >= 50) return;
        var hit = null;
        entryTexts(all[key]).some(function (t) {
          if (t.toLowerCase().indexOf(q) !== -1) { hit = t; return true; }
          return false;
        });
        if (!hit) return;
        found++;
        var row = document.createElement('div');
        row.className = 'search-hit';
        var dt = document.createElement('div');
        dt.className = 'search-date';
        dt.textContent = key;
        var sn = document.createElement('div');
        sn.className = 'search-snip';
        sn.textContent = snippetAround(hit, q);
        row.appendChild(dt);
        row.appendChild(sn);
        row.addEventListener('click', function () {
          openDay(key, all[key]);
          show(viewDay);
        });
        box.appendChild(row);
      });
      if (found === 0) {
        var none = document.createElement('div');
        none.className = 'search-none';
        none.textContent = 'Нічого не знайдено';
        box.appendChild(none);
      }
      box.hidden = false;
    }).catch(function () { box.hidden = true; });
  }

  $('search-input').addEventListener('input', function (e) {
    runSearch(e.target.value.trim().toLowerCase());
  });

  // ---------- appearance: theme + font (saved locally) ----------
  var PREF_KEY = 'lvlup_prefs';
  function loadPrefs() {
    try { return JSON.parse(localStorage.getItem(PREF_KEY)) || {}; }
    catch (e) { return {}; }
  }
  function savePrefs(p) {
    try { localStorage.setItem(PREF_KEY, JSON.stringify(p)); } catch (e) { /* ignore */ }
  }
  function applyPrefs(p) {
    var root = document.documentElement;
    if (p.theme === 'dark') root.setAttribute('data-theme', 'dark');
    else root.removeAttribute('data-theme');
    if (p.font === 'sans') root.setAttribute('data-font', 'sans');
    else root.removeAttribute('data-font');
  }
  var prefs = loadPrefs();
  applyPrefs(prefs);

  $('btn-theme').addEventListener('click', function () {
    prefs.theme = prefs.theme === 'dark' ? 'light' : 'dark';
    savePrefs(prefs);
    applyPrefs(prefs);
  });

  // ---------- haptics: short tick when a square is checked ----------
  // Uses the Capacitor Haptics plugin when present, otherwise the Vibration API.
  function tick() {
    var cap = window.Capacitor && window.Capacitor.Plugins;
    if (cap && cap.Haptics && typeof cap.Haptics.impact === 'function') {
      cap.Haptics.impact({ style: 'LIGHT' }).catch(function () {});
      return;
    }
    if (navigator.vibrate) navigator.vibrate(10);
  }

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t && t.type === 'checkbox' && t.checked && t.closest('.editable-check, .pri-check')) tick();
  });

  // ---------- quick note mode (one field, no swipe) ----------
  var QUICK_KEY = 'quick';
  function setQuickMode(on) {
    $('quick-note').hidden = !on;
    $('swipe-viewport').hidden = on;
    $('pn-indicator').parentNode.hidden = on;
    $('btn-quick').classList.toggle('tb-active', on);
    try { localStorage.setItem('lvlup_quick_mode', on ? '1' : '0'); } catch (e) { /* ignore */ }
  }

  $('btn-quick').addEventListener('click', function () {
    setQuickMode($('quick-note').hidden);
  });

  // quick note is stored as the page1 field "quick" so it appears in history/export
  function loadQuick() {
    return loadToday().then(function (entry) {
      $('quick-field').value = (entry && entry.page1 && entry.page1[QUICK_KEY]) || '';
    });
  }

  $('btn-save').addEventListener('click', function () {
    if ($('quick-note').hidden) return;
    var key = fmtDateKey(today);
    loadToday().then(function (entry) {
      var base = entry || { page1: {}, page2: {} };
      base.page1 = base.page1 || {};
      base.page1[QUICK_KEY] = $('quick-field').value;
      base.savedAt = new Date().toISOString();
      return Storage.set({ key: key, value: JSON.stringify(base) });
    }).then(function () { flashSave(); });
  }, true);

  // ---------- breathing practice (4-7-8, 6 cycles, with bamboo tick sound) ----------
  // A guided breathing exercise for the evening "Practise" section. The circle grows
  // while breathing in, holds, then shrinks while breathing out. A soft bamboo "tick"
  // plays at each phase change. Uses the Web Audio API so no audio files are needed.
  (function initBreath() {
    var PHASES = [
      { name: 'in', label: 'Вдих', dur: 4 },
      { name: 'hold', label: 'Зупинка', dur: 7 },
      { name: 'out', label: 'Видих', dur: 8 }
    ];
    var CYCLES = +($('breath-circle').getAttribute('data-cycles')) || 6;
    var circle = $('breath-circle'), phaseEl = $('breath-phase'),
        countEl = $('breath-count'), cycleEl = $('breath-cycle'),
        cyclesEl = $('breath-cycles'),
        resumeBtn = $('breath-resume'), pauseBtn = $('breath-pause'), stopBtn = $('breath-stop');
    if (!circle) return;

    var audioCtx = null;
    function ensureAudio() {
      if (audioCtx) return audioCtx;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
      return audioCtx;
    }
    // Soft bamboo tick: a short decaying sine at a pentatonic pitch.
    function tick(freq) {
      var ctx = ensureAudio();
      if (!ctx) return;
      if (ctx.state === 'suspended') { ctx.resume(); }
      var t = ctx.currentTime;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.55);
    }
    function tickForPhase(phase) {
      if (phase === 'in') tick(523.25);      // C5
      else if (phase === 'hold') tick(440.0); // A4
      else tick(329.63);                       // E4
    }

    var timer = null, running = false, paused = false;
    var cycle = 0, phaseIdx = 0, remaining = 0;

    function buildDots() {
      cyclesEl.innerHTML = '';
      for (var i = 0; i < CYCLES; i++) {
        var d = document.createElement('span');
        d.className = 'bdot';
        cyclesEl.appendChild(d);
      }
    }
    function updateDots() {
      var dots = cyclesEl.querySelectorAll('.bdot');
      for (var i = 0; i < dots.length; i++) {
        dots[i].classList.remove('done', 'now');
        if (i < cycle) dots[i].classList.add('done');
        else if (i === cycle) dots[i].classList.add('now');
      }
    }

    function render() {
      phaseEl.textContent = PHASES[phaseIdx].label;
      countEl.textContent = remaining;
      // Three fixed states (in = large, hold = large & still, out = small). Motion is a
      // separate class, and its duration is the full length of the phase.
      var ph = PHASES[phaseIdx];
      var motion = ph.name === 'in' ? 'grow' : (ph.name === 'out' ? 'shrink' : '');
      circle.style.setProperty('--breath-dur', ph.dur + 's');
      circle.className = 'breath-circle ' + ph.name + (motion ? ' ' + motion : '');
      circle.classList.add('running');
      cycleEl.textContent = 'Цикл ' + (cycle + 1) + ' / ' + CYCLES;
      updateDots();
    }

    function advancePhase() {
      phaseIdx++;
      if (phaseIdx >= PHASES.length) {
        phaseIdx = 0;
        cycle++;
        if (cycle >= CYCLES) { finishBreath(); return; }
      }
      remaining = PHASES[phaseIdx].dur;
      tickForPhase(PHASES[phaseIdx].name);
      render();
      startTick();
    }

    function startTick() {
      circle.classList.remove('paused');
      if (timer) clearInterval(timer);
      timer = setInterval(function () {
        remaining--;
        if (remaining <= 0) { advancePhase(); return; }
        countEl.textContent = remaining;
      }, 1000);
    }

    // Tap the circle to start / resume. Pause, Resume and Stop live inside the circle.
    function startBreath() {
      ensureAudio();
      if (running && !paused) return;
      running = true; paused = false;
      circle.classList.add('running');
      cycle = 0; phaseIdx = 0;
      remaining = PHASES[0].dur;
      pauseBtn.hidden = false; stopBtn.hidden = false; resumeBtn.hidden = true;
      render();
      tickForPhase(PHASES[0].name);
      startTick();
    }

    function pauseBreath() {
      if (!running || paused) return;
      paused = true;
      if (timer) { clearInterval(timer); timer = null; }
      pauseBtn.hidden = true; resumeBtn.hidden = false; stopBtn.hidden = false;
      circle.classList.add('paused');
    }

    function resumeBreath() {
      if (!running || !paused) return;
      paused = false;
      circle.classList.remove('paused');
      resumeBtn.hidden = true; pauseBtn.hidden = false; stopBtn.hidden = false;
      startTick();
    }

    function stopBreath() {
      running = false; paused = false;
      if (timer) { clearInterval(timer); timer = null; }
      cycle = 0; phaseIdx = 0; remaining = 0;
      pauseBtn.hidden = true; stopBtn.hidden = true; resumeBtn.hidden = true;
      circle.classList.remove('running', 'paused');
      circle.className = 'breath-circle';
      phaseEl.textContent = 'Старт';
      countEl.textContent = '';
      cycleEl.textContent = '';
      buildDots();
    }

    function finishBreath() {
      running = false; paused = false;
      if (timer) { clearInterval(timer); timer = null; }
      pauseBtn.hidden = true; stopBtn.hidden = true; resumeBtn.hidden = true;
      circle.classList.remove('running', 'paused');
      circle.className = 'breath-circle';
      phaseEl.textContent = 'Готово';
      countEl.textContent = '';
      cycleEl.textContent = '6 циклів завершено';
      updateDots();
    }

    // Tap the circle to start / resume (nothing running yet, or paused).
    circle.addEventListener('click', function (e) {
      if (e.target.closest('.breath-ctrl')) return;
      if (!running || paused) startBreath();
    });
    resumeBtn.addEventListener('click', resumeBreath);
    pauseBtn.addEventListener('click', pauseBreath);
    stopBtn.addEventListener('click', stopBreath);
    buildDots();
  })();

  // ---------- app lock: biometry first, PIN fallback ----------
  // The PIN is never stored in plain text: we keep salt + SHA-256(salt + pin).
  var LOCK_KEY = 'lvlup_lock';

  function hex(buf) {
    return Array.prototype.map.call(new Uint8Array(buf), function (b) {
      return ('0' + b.toString(16)).slice(-2);
    }).join('');
  }
  function randomSalt() {
    var a = new Uint8Array(16);
    crypto.getRandomValues(a);
    return hex(a);
  }
  function hashPin(salt, pin) {
    var data = new TextEncoder().encode(salt + ':' + pin);
    return crypto.subtle.digest('SHA-256', data).then(hex);
  }
  function getLock() {
    try { return JSON.parse(localStorage.getItem(LOCK_KEY)) || null; }
    catch (e) { return null; }
  }
  function setLock(obj) {
    localStorage.setItem(LOCK_KEY, JSON.stringify(obj));
  }

  function showLock(mode) {
    var el = $('lock-screen');
    el.hidden = false;
    $('lock-title').textContent = mode === 'set' ? 'Створіть PIN' : 'Розблокуйте LvlUP';
    $('lock-pin').value = '';
    $('lock-error').textContent = '';
    $('lock-pin').focus();
  }
  function hideLock() { $('lock-screen').hidden = true; }

  function tryBiometry() {
    var bio = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.BiometricAuthNative;
    if (!bio || typeof bio.authenticate !== 'function') return Promise.resolve(false);
    return bio.checkBiometry().then(function (info) {
      if (!info || !info.isAvailable) return false;
      return bio.authenticate({
        reason: 'Розблокуйте щоденник',
        cancelTitle: 'Ввести PIN',
        allowDeviceCredential: false,
        androidTitle: 'LvlUP',
        androidSubtitle: 'Підтвердьте особу',
        androidConfirmationRequired: false
      }).then(function () { return true; }, function () { return false; });
    }, function () { return false; });
  }

  function unlockFlow() {
    var lock = getLock();
    if (!lock) { hideLock(); return startApp(); }
    if (lock.mode === 'set') { showLock('set'); return; }
    tryBiometry().then(function (ok) {
      if (ok) { hideLock(); startApp(); }
      else showLock('unlock');
    });
  }

  $('lock-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var pin = $('lock-pin').value;
    if (!/^\d{4,8}$/.test(pin)) { $('lock-error').textContent = 'PIN — від 4 до 8 цифр'; return; }
    var lock = getLock();
    if (!lock || lock.mode !== 'set') {
      var salt = randomSalt();
      hashPin(salt, pin).then(function (h) {
        setLock({ mode: 'pin', salt: salt, hash: h });
        hideLock(); startApp();
      });
      return;
    }
    hashPin(lock.salt, pin).then(function (h) {
      if (h === lock.hash) { hideLock(); startApp(); }
      else { $('lock-error').textContent = 'Невірний PIN'; $('lock-pin').value = ''; }
    });
  });

  $('lock-biometry').addEventListener('click', function () {
    tryBiometry().then(function (ok) { if (ok) { hideLock(); startApp(); } });
  });

  // ---------- init ----------
  var appStarted = false;
  function startApp() {
    if (appStarted) return;
    appStarted = true;
    loadToday().then(function (entry) {
      applyEntryToToday(entry);
    }).then(function () {
      return applyRemindersToPlans(fmtDateKey(today), $('page1'));
    }).then(function () {
      return scheduleAllReminders();
    }).then(function () {
      updateBellBadge();
    });
  }

  function init() {
    if (!getLock()) {
      // first launch: no PIN yet, app opens without lock; PIN can be set in settings
      startApp();
      return;
    }
    unlockFlow();
  }
  init();
})();
