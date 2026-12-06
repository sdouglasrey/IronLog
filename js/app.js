/**
 * app.js
 * Main application controller (v63).
 */

const app = {
    VERSION: 'v64',
    BUILD_DATE: 'December 5, 2026',
    currentView: 'dashboard',

    init: function () {
        console.log('IronLog initialized', this.VERSION);

        // Request persistent storage once (Fix 6)
        if (navigator.storage && typeof navigator.storage.persist === 'function') {
            navigator.storage.persist().then(persisted => {
                if (!store.data.userSettings) store.data.userSettings = {};
                store.data.userSettings.persisted = !!persisted;
                store.save();
                if (this.currentView === 'data') this.renderDataManagement();
            }).catch(() => {});
        }

        // Browser level navigation guard for tab close / reload
        window.addEventListener('beforeunload', (e) => {
            if (this.activeLog) {
                e.preventDefault();
                e.returnValue = '';
            }
        });

        // Browser back button handling (Fix 3: free navigation between views; guard only when leaving app)
        window.addEventListener('popstate', (e) => {
            if (e.state && e.state.rootSentinel) {
                if (app.activeLog) {
                    const fallbackView = app.currentView || 'active-workout';
                    history.pushState({ viewId: fallbackView }, null, window.location.pathname);
                    app.showLeaveAppGuardModal();
                } else {
                    history.pushState({ viewId: 'dashboard' }, null, window.location.pathname);
                    app.navigateTo('dashboard', true);
                }
                return;
            }

            if (e.state && e.state.viewId) {
                const destination = e.state.viewId;
                if (destination === 'active-workout' && !app.activeLog) {
                    app.navigateTo('dashboard', true);
                    return;
                }
                if (destination === 'routine-detail' && app.state.activeRoutineId) {
                    app.openRoutineDetail(app.state.activeRoutineId, true);
                } else if (destination === 'workout-plan' && app.state.activeRoutineId && app.state.activeWorkoutId) {
                    app.openWorkoutPlan(app.state.activeRoutineId, app.state.activeWorkoutId, true);
                } else {
                    app.navigateTo(destination, true);
                }
            } else {
                app.navigateTo('dashboard', true);
            }
        });

        // Root sentinel + initial dashboard history entry
        history.replaceState({ rootSentinel: true }, null, window.location.pathname);
        history.pushState({ viewId: 'dashboard' }, null, window.location.pathname);

        // Initial renders
        this.renderDashboard();
        this.renderRoutines();
        this.renderCalendar();
        this.renderBodyMetrics();
        this.updateAppChrome('dashboard');

        // Resume active session if one exists
        const savedSession = store.getActiveSession();
        if (savedSession) {
            this.showResumeSessionModal(savedSession);
        }
    },

    state: {
        activeRoutineId: null,
        activeWorkoutId: null,
        planOpenedFrom: null,
        logOpenedFrom: 'calendar',
        lastNonWorkoutView: 'dashboard',
        addExerciseContext: null,
        addExercisePrefillName: '',
        calendarMonthOffset: 0,
        selectedCalendarDate: null,
        viewingLog: null,
        viewingLogOriginalId: null,
        uniqueWorkout: null,
        expandedNotes: {},
        expandedCompletedCards: {},
        expandedPBs: {},
        pickerFiltersOpen: false,
        deletedLogUndo: null,
        bodyStats: {
            weightTrendDays: 93,
            weightTrendUnit: 'lb',
            lbmBfmRatioDays: 0,
            muscleTrendsDays: 0,
            muscleToggles: { smm: true, dlm: true, lbm: true },
            compositionDays: 0,
            compositionToggles: { lbm: true, bfm: true, weight: true, pbf: true, bmi: false },
            segmentalScanId: null,
            segmentalMode: 'values',
            measurementDays: 0,
            measurementUnit: 'in',
            measurementToggles: {
                waist: true,
                chest: true,
                right_bicep: true,
                left_bicep: true,
                right_thigh: true,
                left_thigh: true,
                hip: false,
                neck: false,
                shoulder: false,
                right_forearm: false,
                left_forearm: false,
                right_calf: false,
                left_calf: false
            }
        },
        tempChartConfig: null
    },

    // --- Shared UI Primitives: Escape, Toast, Confirm Dialog, Action Sheet, Input Shake ---

    escapeHtml: function (str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },

    flagInvalidInput: function (elOrId) {
        const el = typeof elOrId === 'string' ? document.getElementById(elOrId) : elOrId;
        if (!el) return;
        el.classList.remove('input-invalid');
        void el.offsetWidth;
        el.classList.add('input-invalid');
        if (typeof el.focus === 'function') el.focus();
        const clear = () => {
            el.classList.remove('input-invalid');
            el.removeEventListener('input', clear);
        };
        el.addEventListener('input', clear);
        setTimeout(() => el.classList.remove('input-invalid'), 1600);
    },

    toast: function (msg, opts = {}) {
        const container = document.getElementById('toast-container');
        if (!container) return;
        const duration = opts.duration || 3500;

        const item = document.createElement('div');
        item.className = 'toast-item';

        const textSpan = document.createElement('span');
        textSpan.textContent = msg;
        item.appendChild(textSpan);

        let timer = null;
        const dismiss = () => {
            if (timer) clearTimeout(timer);
            if (item.parentNode) item.parentNode.removeChild(item);
        };

        if (opts.actionLabel && typeof opts.onAction === 'function') {
            const btn = document.createElement('button');
            btn.className = 'toast-action-btn';
            btn.textContent = opts.actionLabel;
            btn.onclick = () => {
                dismiss();
                opts.onAction();
            };
            item.appendChild(btn);
        }

        container.appendChild(item);
        timer = setTimeout(dismiss, duration);
    },

    confirmDialog: function ({ title = 'Confirm', message = '', confirmLabel = 'Confirm', cancelLabel = 'Cancel', danger = false } = {}) {
        return new Promise((resolve) => {
            const overlay = document.getElementById('confirm-overlay');
            if (!overlay) {
                resolve(false);
                return;
            }
            const confirmBtnClass = danger ? 'btn btn-danger' : 'btn btn-primary';
            overlay.innerHTML = `
                <div class="confirm-dialog-card">
                    <h2 style="font-size: 18px; margin-bottom: 8px;">${this.escapeHtml(title)}</h2>
                    <p class="text-secondary" style="font-size: 14px; margin-bottom: 20px; line-height: 1.45;">${this.escapeHtml(message)}</p>
                    <div class="flex-row" style="gap: 10px;">
                        <button class="btn" id="confirm-dialog-cancel" style="flex: 1;">${this.escapeHtml(cancelLabel)}</button>
                        <button class="${confirmBtnClass}" id="confirm-dialog-ok" style="flex: 1;">${this.escapeHtml(confirmLabel)}</button>
                    </div>
                </div>
            `;
            overlay.classList.remove('hidden');

            const cleanup = (val) => {
                overlay.classList.add('hidden');
                overlay.innerHTML = '';
                resolve(val);
            };

            document.getElementById('confirm-dialog-cancel').onclick = () => cleanup(false);
            document.getElementById('confirm-dialog-ok').onclick = () => cleanup(true);
            overlay.onclick = (e) => {
                if (e.target === overlay) cleanup(false);
            };
        });
    },

    _actionSheetHandlers: [],

    showActionSheet: function ({ title = '', subtitle = '', actions = [] } = {}) {
        const overlay = document.getElementById('action-sheet-overlay');
        if (!overlay) return;
        this._actionSheetHandlers = actions.map(a => a.onClick);

        const headerHtml = title ? `
            <div style="padding: 2px 6px 8px 6px; border-bottom: 1px solid var(--border-color); margin-bottom: 4px;">
                <div style="font-size: 15px; font-weight: 700; color: var(--text-primary);">${this.escapeHtml(title)}</div>
                ${subtitle ? `<div class="text-secondary" style="font-size: 12px; margin-top: 2px;">${this.escapeHtml(subtitle)}</div>` : ''}
            </div>
        ` : '';

        const itemsHtml = actions.map((act, idx) => `
            <button class="action-sheet-item ${act.danger ? 'danger' : ''}" onclick="app._triggerActionSheet(${idx})">
                <span>${this.escapeHtml(act.label)}</span>
                ${act.meta ? `<span class="text-secondary" style="font-size: 13px; font-weight: 500;">${this.escapeHtml(act.meta)}</span>` : ''}
            </button>
        `).join('');

        overlay.innerHTML = `
            <div class="action-sheet-panel">
                ${headerHtml}
                ${itemsHtml}
                <button class="btn" style="width: 100%; margin-top: 4px;" onclick="app.closeActionSheet()">Cancel</button>
            </div>
        `;
        overlay.classList.remove('hidden');
    },

    _triggerActionSheet: function (idx) {
        const fn = this._actionSheetHandlers[idx];
        this.closeActionSheet();
        if (typeof fn === 'function') fn();
    },

    closeActionSheet: function () {
        const overlay = document.getElementById('action-sheet-overlay');
        if (overlay) {
            overlay.classList.add('hidden');
            overlay.innerHTML = '';
        }
        this._actionSheetHandlers = [];
    },

    // --- Formatters & Render-Time Helpers ---

    formatShortExerciseName: function (exId, fallbackName = '') {
        const exDef = exId ? store.getExercises().find(e => e.id === exId) : null;
        if (exDef) return store.getExerciseShortName(exDef);
        return String(fallbackName || 'Archived Exercise').replace(/\s*\(bilateral\)/ig, '').trim();
    },

    getExerciseTypeLabel: function (type) {
        const map = {
            weight_reps: 'Weight × Reps',
            reps_only: 'Reps',
            duration: 'Time',
            laps: 'Laps',
            distance: 'Distance',
            weight_distance: 'Weight × Distance',
            weight_duration: 'Weight × Time'
        };
        return map[type] || 'Weight × Reps';
    },

    // Render-time view of a log containing only completed sets & exercises with >=1 completed set (Fix 2)
    getCompletedView: function (log) {
        if (!log) return null;
        const exercises = (log.exercises || []).map(ex => {
            const completedSets = (ex.sets || []).filter(s => s && s.completed);
            return {
                ...ex,
                sets: completedSets.map(s => ({ ...s }))
            };
        }).filter(ex => ex.sets.length > 0);

        return {
            ...log,
            exercises
        };
    },

    // Due workout logic shared by Dashboard (Fix 24) and Start Workout (Fix 25)
    getDueWorkoutInfo: function (routine) {
        if (!routine || !Array.isArray(routine.workouts) || routine.workouts.length === 0) {
            return null;
        }
        const history = store.getLogs() || [];
        const weekdayPatterns = [
            /\b(sun|sunday)\b/i,
            /\b(mon|monday)\b/i,
            /\b(tue|tues|tuesday)\b/i,
            /\b(wed|weds|wednesday)\b/i,
            /\b(thu|thur|thurs|thursday)\b/i,
            /\b(fri|friday)\b/i,
            /\b(sat|saturday)\b/i
        ];
        const todayIdx = new Date().getDay();
        const todayPattern = weekdayPatterns[todayIdx];

        const enriched = routine.workouts.map((workout, index) => {
            const matching = history.filter(log => log.routine_id === routine.id && log.workout_id === workout.id);
            let lastLog = null;
            let lastTime = -Infinity;
            matching.forEach(l => {
                const t = new Date(l.end_time || l.start_time || 0).getTime();
                if (t > lastTime) {
                    lastTime = t;
                    lastLog = l;
                }
            });
            return {
                workout,
                index,
                lastLog,
                lastTime,
                matchesToday: todayPattern.test(workout.name || '')
            };
        });

        let dueItem = enriched.find(item => item.matchesToday);
        if (!dueItem) {
            dueItem = enriched.reduce((oldest, curr) => {
                if (curr.lastTime < oldest.lastTime) return curr;
                return oldest;
            }, enriched[0]);
        }

        return {
            due: dueItem,
            all: enriched
        };
    },

    // --- Dashboard (Fixes 6, 24) ---

    dismissBackupReminder: function () {
        if (!store.data.userSettings) store.data.userSettings = {};
        store.data.userSettings.backupReminderSnoozedUntil = new Date(Date.now() + 7 * 86400000).toISOString();
        store.save();
        this.renderDashboard();
    },

    toggleDashboardHeatmap: function () {
        if (!store.data.userSettings) store.data.userSettings = {};
        store.data.userSettings.dashboardHeatmapCollapsed = !store.data.userSettings.dashboardHeatmapCollapsed;
        store.save();
        this.applyDashboardHeatmapCollapseState();
    },

    applyDashboardHeatmapCollapseState: function () {
        const collapsed = !!(store.data.userSettings && store.data.userSettings.dashboardHeatmapCollapsed);
        const body = document.getElementById('dashboard-heatmap-body');
        const chevron = document.getElementById('dashboard-heatmap-chevron');
        if (body) body.classList.toggle('hidden', collapsed);
        if (chevron) chevron.textContent = collapsed ? '▸' : '▾';
        if (!collapsed) {
            this.renderMuscleHeatmap('dashboard-heatmap-container', new Date(), 'dashboard-heatmap-detail');
        }
    },

    renderDashboard: function () {
        const listEl = document.getElementById('recent-activity-list');
        if (!listEl) return;

        const logs = store.getLogs() || [];
        const nowObj = new Date();

        // 1. Backup reminder banner (Fix 6)
        const reminderEl = document.getElementById('dashboard-backup-reminder');
        if (reminderEl) {
            const settings = store.data.userSettings || {};
            const snoozedUntil = settings.backupReminderSnoozedUntil ? new Date(settings.backupReminderSnoozedUntil).getTime() : 0;
            const lastBackupMs = settings.lastFullBackupAt ? new Date(settings.lastFullBackupAt).getTime() : null;
            const fourteenDaysMs = 14 * 86400000;
            const hasWorkoutSinceBackup = lastBackupMs
                ? logs.some(l => new Date(l.end_time || l.start_time || 0).getTime() > lastBackupMs)
                : logs.length > 0;
            const shouldShow = Date.now() >= snoozedUntil && (
                (!lastBackupMs && logs.length > 0) ||
                (lastBackupMs && (Date.now() - lastBackupMs > fourteenDaysMs) && hasWorkoutSinceBackup)
            );

            if (shouldShow) {
                const daysAgo = lastBackupMs ? Math.floor((Date.now() - lastBackupMs) / 86400000) : null;
                const msg = lastBackupMs
                    ? `Back up your data. Last backup ${daysAgo} day${daysAgo === 1 ? '' : 's'} ago.`
                    : `Back up your data. No full backup saved yet.`;
                reminderEl.classList.remove('hidden');
                reminderEl.innerHTML = `
                    <div class="flex-row justify-between align-center" style="gap: 8px; margin-bottom: 10px;">
                        <div style="font-size: 14px; font-weight: 600; color: var(--text-primary);">${this.escapeHtml(msg)}</div>
                        <button class="header-icon-btn" style="font-size: 14px; color: var(--text-secondary);" onclick="app.dismissBackupReminder()" aria-label="Dismiss backup reminder">✕</button>
                    </div>
                    <button class="btn btn-primary btn-sm" style="width: 100%;" onclick="app.executeExport('full')">Back up now</button>
                `;
            } else {
                reminderEl.classList.add('hidden');
                reminderEl.innerHTML = '';
            }
        }

        // 2. Next workout card (Fix 24)
        const nextCardEl = document.getElementById('dashboard-next-workout');
        if (nextCardEl) {
            const defaultRoutine = store.getDefaultRoutine();
            const dueInfo = defaultRoutine ? this.getDueWorkoutInfo(defaultRoutine) : null;
            if (!defaultRoutine || !dueInfo) {
                nextCardEl.innerHTML = `
                    <div class="text-secondary" style="font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px;">Next Workout</div>
                    <div style="font-size: 16px; font-weight: 600; margin-bottom: 12px;">${defaultRoutine ? 'Add workout days to your routine' : 'Select a default routine to see your next session'}</div>
                    <div class="flex-row" style="gap: 8px;">
                        <button class="btn btn-primary" style="flex: 1;" onclick="app.navigateTo('workouts')">Choose a routine</button>
                        <button class="btn btn-secondary" onclick="app.startUniqueSession()">Freestyle</button>
                    </div>
                `;
            } else {
                const { workout, lastLog } = dueInfo.due;
                const lastDoneText = lastLog
                    ? `Last done ${new Date(lastLog.end_time || lastLog.start_time).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
                    : 'Never completed';
                nextCardEl.innerHTML = `
                    <div class="flex-row justify-between align-center" style="margin-bottom: 4px;">
                        <span style="font-size: 12px; font-weight: 700; color: var(--primary-color); text-transform: uppercase; letter-spacing: 0.5px;">Next Workout</span>
                        <span class="text-secondary" style="font-size: 12px;">${this.escapeHtml(defaultRoutine.name)}</span>
                    </div>
                    <div style="font-size: 20px; font-weight: 700; margin-bottom: 2px; cursor: pointer;" onclick="app.openWorkoutPlanFrom('dashboard', '${defaultRoutine.id}', '${workout.id}')">${this.escapeHtml(workout.name)}</div>
                    <div class="text-secondary" style="font-size: 13px; margin-bottom: 14px;">${this.escapeHtml(lastDoneText)} · ${(workout.exercises || []).length} exercises</div>
                    <div class="flex-row" style="gap: 10px;">
                        <button class="btn btn-primary" style="flex: 1; min-height: 48px;" onclick="app.directStartWorkout('${defaultRoutine.id}', '${workout.id}')">Begin</button>
                        <button class="btn btn-secondary" onclick="app.navigateTo('workout-selection')">Other workout</button>
                    </div>
                `;
            }
        }

        // 3. This Week strip (Mon–Sun) + At-a-Glance
        const weekStripEl = document.getElementById('dashboard-week-strip');
        if (weekStripEl) {
            const todayDateStr = nowObj.toLocaleDateString('en-CA');
            const dayOfWeek = nowObj.getDay(); // 0=Sun, 1=Mon...
            const diffToMon = dayOfWeek === 0 ? -6 : (1 - dayOfWeek);
            const monday = new Date(nowObj.getFullYear(), nowObj.getMonth(), nowObj.getDate() + diffToMon);
            const dayLabels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
            const trainedDates = new Set(logs.map(l => new Date(l.end_time || l.start_time).toLocaleDateString('en-CA')));

            let trainedThisWeek = 0;
            let stripHtml = '';
            for (let i = 0; i < 7; i++) {
                const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
                const dStr = d.toLocaleDateString('en-CA');
                const isTrained = trainedDates.has(dStr);
                if (isTrained) trainedThisWeek++;
                const isToday = dStr === todayDateStr;
                stripHtml += `
                    <div class="week-day-pill">
                        <span class="text-secondary" style="font-size: 11px; font-weight: 600;">${dayLabels[i]}</span>
                        <div class="week-day-circle ${isTrained ? 'trained' : ''} ${isToday ? 'today' : ''}">
                            ${isTrained ? '✓' : d.getDate()}
                        </div>
                    </div>
                `;
            }
            weekStripEl.innerHTML = stripHtml;
            const weekSummaryEl = document.getElementById('glance-week-summary');
            if (weekSummaryEl) weekSummaryEl.textContent = `${trainedThisWeek} day${trainedThisWeek === 1 ? '' : 's'} active`;
        }

        const glanceBodyweightEl = document.getElementById('glance-bodyweight');
        if (glanceBodyweightEl) {
            const latest = store.getLatestBodyweightEntry();
            if (!latest) {
                glanceBodyweightEl.innerText = 'none recorded';
            } else {
                const dateStr = new Date(latest.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
                glanceBodyweightEl.innerText = `${latest.weight} lbs (${dateStr})`;
            }
        }

        const sevenDaysAgo = new Date(nowObj);
        sevenDaysAgo.setDate(nowObj.getDate() - 7);
        const thisMonth = nowObj.getMonth();
        const thisYear = nowObj.getFullYear();
        const monthShort = nowObj.toLocaleDateString(undefined, { month: 'short' });

        const monthLabelEl = document.getElementById('glance-month-label');
        if (monthLabelEl) monthLabelEl.textContent = `Since ${monthShort} 1`;

        let count7Day = 0;
        let countMonth = 0;
        logs.forEach(log => {
            const d = new Date(log.end_time || log.start_time);
            if (d >= sevenDaysAgo && d <= nowObj) count7Day++;
            if (d.getMonth() === thisMonth && d.getFullYear() === thisYear) countMonth++;
        });

        const glance7El = document.getElementById('glance-7day-count');
        const glanceMonthEl = document.getElementById('glance-month-count');
        if (glance7El) glance7El.innerText = String(count7Day);
        if (glanceMonthEl) glanceMonthEl.innerText = String(countMonth);

        // 4. Recent Activity (tappable cards, pass ID not JSON)
        if (logs.length === 0) {
            listEl.innerHTML = `<p class="text-secondary" style="margin-top: 4px; font-size: 14px;">No recent workouts.</p>`;
        } else {
            const recent = logs
                .map((log, idx) => ({ log, idx }))
                .sort((a, b) => new Date(b.log.end_time || b.log.start_time) - new Date(a.log.end_time || a.log.start_time))
                .slice(0, 4);

            listEl.innerHTML = '';
            recent.forEach(({ log, idx }) => {
                const stats = this.calculateWorkoutStats(log);
                const dateStr = new Date(log.end_time || log.start_time).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric'
                });
                const item = document.createElement('div');
                item.className = 'card flex-row justify-between align-center';
                item.style.marginBottom = '8px';
                item.style.padding = '12px 14px';
                item.style.background = 'var(--surface-highlight)';
                item.style.cursor = 'pointer';
                item.onclick = () => app.openLogDetailById(log.id, idx, 'dashboard');
                item.innerHTML = `
                    <div style="flex:1; min-width: 0; padding-right: 8px;">
                        <div style="font-weight:600; font-size:15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${this.escapeHtml(log.name)}</div>
                        <div class="text-secondary" style="font-size:12px; margin-top: 2px;">${dateStr} · ${stats.duration} · ${stats.sets} sets · ${Math.round(stats.volume).toLocaleString()} lbs</div>
                    </div>
                    <span class="text-secondary" style="font-size: 18px; flex-shrink: 0;">›</span>
                `;
                listEl.appendChild(item);
            });
        }

        // 5. Muscle Heat Map
        this.applyDashboardHeatmapCollapseState();
    },

    calculateWorkoutStats: function (log) {
        let totalSets = 0;
        let totalVolume = 0;
        let exercisesCompleted = 0;
        const bodyweight = store.getLatestBodyweight() || 180;

        (log.exercises || []).forEach(ex => {
            const completedSets = (ex.sets || []).filter(s => s && s.completed);
            if (completedSets.length > 0) {
                exercisesCompleted++;
                totalSets += completedSets.length;

                const exId = ex.exercise_id || ex.id;
                const libDef = store.getExercises().find(e => e.id === exId);
                const isUnilateral = (libDef && libDef.split === 'unilateral') || /unilateral/i.test(ex.name || '');

                completedSets.forEach(set => {
                    const w = parseFloat(set.weight);
                    const repInfo = store.parseReps(set.reps, isUnilateral);

                    if (!isNaN(w) && set.distance) {
                        const dist = parseFloat(set.distance);
                        if (!isNaN(dist) && dist > 0) {
                            const unit = (set.unit || 'feet').toLowerCase();
                            let feet = dist;
                            if (unit === 'meters') feet = dist * 3.28084;
                            else if (unit === 'yards') feet = dist * 3.0;
                            else if (unit === 'kilometers' || unit === 'km') feet = dist * 3280.84;
                            else if (unit === 'miles') feet = dist * 5280.0;
                            const distanceReps = Math.round(feet / 20.0);
                            const uniMult = isUnilateral ? 2 : 1;
                            totalVolume += w * distanceReps * uniMult;
                        }
                    } else if (!isNaN(w) && w > 0 && repInfo.volumeReps > 0) {
                        totalVolume += w * repInfo.volumeReps;
                    } else if (repInfo.volumeReps > 0) {
                        totalVolume += bodyweight * repInfo.volumeReps;
                    }
                });
            }
        });

        let durationStr = '--:--';
        if (log.start_time && log.end_time) {
            const diff = Math.max(0, new Date(log.end_time) - new Date(log.start_time));
            const hours = Math.floor(diff / 3600000);
            const mins = Math.floor((diff % 3600000) / 60000);
            const secs = Math.floor((diff % 60000) / 1000);
            durationStr = `${hours > 0 ? hours + 'h ' : ''}${mins}m ${secs}s`;
        }

        return {
            volume: totalVolume,
            sets: totalSets,
            exercises: exercisesCompleted,
            duration: durationStr
        };
    },

    // --- Exercise Library (Fix 27) ---

    toggleSpecificMuscleFilter: function () {
        const panel = document.getElementById('db-specific-muscles-panel');
        const arrow = document.getElementById('db-specific-toggle-arrow');
        if (!panel) return;
        const isHidden = panel.classList.contains('hidden');
        panel.classList.toggle('hidden', !isHidden);
        if (arrow) arrow.innerText = isHidden ? '▴' : '▾';
    },

    clearSpecificMuscleFilter: function () {
        document.querySelectorAll('.db-filter-specific-checkbox').forEach(cb => cb.checked = false);
        this.handleSpecificMuscleFilterChange();
    },

    handleSpecificMuscleFilterChange: function () {
        const selected = Array.from(document.querySelectorAll('.db-filter-specific-checkbox:checked')).map(cb => cb.value);
        const label = document.getElementById('db-specific-filter-label');
        if (label) {
            label.innerText = selected.length > 0 ? `Specific Muscles (${selected.length} selected)` : 'Filter Specific Muscles (0 selected)';
        }
        this.renderExerciseDatabase();
    },

    renderExerciseDatabase: function () {
        const listEl = document.getElementById('db-exercise-list');
        if (!listEl) return;

        listEl.innerHTML = '';
        const exercises = store.getExercises();

        const searchInput = document.getElementById('db-exercise-search');
        const searchText = searchInput ? searchInput.value.toLowerCase().trim() : '';
        const groupEl = document.getElementById('db-filter-muscle-group');
        const filterGroup = groupEl ? groupEl.value : '';
        const eqEl = document.getElementById('db-filter-equipment');
        const filterEquipment = eqEl ? eqEl.value : '';
        const selectedSpecifics = Array.from(document.querySelectorAll('.db-filter-specific-checkbox:checked')).map(cb => cb.value);

        const baseFiltered = exercises.filter(ex => {
            const displayName = store.getExerciseDisplayName(ex).toLowerCase();
            const shortName = store.getExerciseShortName(ex).toLowerCase();
            const matchesSearch = !searchText || displayName.includes(searchText) || shortName.includes(searchText) || (ex.name && ex.name.toLowerCase().includes(searchText));
            const exEq = (ex.equipment || '').toLowerCase();
            const matchesEquipment = !filterEquipment || exEq === filterEquipment.toLowerCase();
            const exGroup = ex.muscleGroup || ex.primaryBodyPart || '';
            const matchesGroup = !filterGroup || exGroup === filterGroup;
            return matchesSearch && matchesEquipment && matchesGroup;
        });

        let finalExercises = [];
        if (selectedSpecifics.length === 0) {
            finalExercises = [...baseFiltered].sort((a, b) =>
                store.getExerciseShortName(a).localeCompare(store.getExerciseShortName(b))
            );
        } else {
            const exactMatches = [];
            const partialMatches = [];
            baseFiltered.forEach(ex => {
                const exMuscles = ex.specificMuscles || ex.secondaryBodyParts || [];
                const hasAll = selectedSpecifics.every(sm => exMuscles.includes(sm));
                const hasSome = selectedSpecifics.some(sm => exMuscles.includes(sm));
                if (hasAll) exactMatches.push(ex);
                else if (hasSome) partialMatches.push(ex);
            });
            exactMatches.sort((a, b) => store.getExerciseShortName(a).localeCompare(store.getExerciseShortName(b)));
            partialMatches.sort((a, b) => store.getExerciseShortName(a).localeCompare(store.getExerciseShortName(b)));
            finalExercises = [...exactMatches, ...partialMatches];
        }

        if (finalExercises.length === 0) {
            listEl.innerHTML = `<div class="card text-center text-secondary">No exercises match your criteria.</div>`;
            return;
        }

        finalExercises.forEach(ex => {
            const item = document.createElement('div');
            item.className = 'card flex-row justify-between align-center';
            item.style.marginBottom = '8px';
            item.style.padding = '12px 14px';
            item.style.cursor = 'pointer';
            item.onclick = () => app.showEditExerciseModal(ex.id);

            const exGroup = ex.muscleGroup || ex.primaryBodyPart || 'Whole Body';
            const specifics = ex.specificMuscles || ex.secondaryBodyParts || [];
            const typeLabel = this.getExerciseTypeLabel(ex.type || 'weight_reps');

            item.innerHTML = `
                <div style="flex: 1; min-width: 0; padding-right: 10px;">
                    <div style="font-weight:600; font-size:15px;">${this.escapeHtml(store.getExerciseShortName(ex))}</div>
                    <div class="text-secondary" style="font-size:12px; margin-top:2px;">
                        <span style="color:var(--primary-color); font-weight:600;">${this.escapeHtml(exGroup)}</span> · ${this.escapeHtml(ex.equipment || 'Bodyweight')} · ${this.escapeHtml(typeLabel)}
                    </div>
                    ${specifics.length > 0 ? `<div class="text-secondary" style="font-size:11px; margin-top:2px; opacity:0.85;">${this.escapeHtml(specifics.slice(0, 4).join(', '))}${specifics.length > 4 ? ` +${specifics.length - 4} more` : ''}</div>` : ''}
                </div>
                <span class="text-secondary" style="font-size: 18px; flex-shrink: 0;">›</span>
            `;
            listEl.appendChild(item);
        });
    },

    renderExercises: function () {
        if (this.currentView === 'exercises') this.renderExerciseDatabase();
    },

    getExerciseFormHTML: function (exercise = null, prefillName = '') {
        const muscleGroups = ['Abdominals', 'Arms', 'Back', 'Chest', 'Legs', 'Shoulders', 'Whole Body'];
        const specificMusclesList = [
            'Upper Chest', 'Lower Chest', 'Lats', 'Traps', 'Rhomboids', 'Lower Back',
            'Front Delts', 'Side Delts', 'Rear Delts', 'Rotator Cuff', 'Biceps', 'Triceps',
            'Forearms', 'Quadriceps', 'Hamstrings', 'Glutes', 'Calves', 'Hip Flexors', 'Groin', 'Shins',
            'Neck', 'Abdominals'
        ];
        const equipments = ['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Cable Machine', 'Plate Machine', 'Medicine Ball', 'Kettlebell', 'Bodyweight', 'Other'];
        const types = [
            { id: 'weight_reps', label: 'Weight × Reps' },
            { id: 'reps_only', label: 'Reps' },
            { id: 'weight_distance', label: 'Weight × Distance' },
            { id: 'duration', label: 'Time' },
            { id: 'laps', label: 'Laps' },
            { id: 'distance', label: 'Distance' },
            { id: 'weight_duration', label: 'Weight × Time' }
        ];
        const movements = ['Push', 'Pull', 'Squat', 'Hinge', 'Carry'];
        const splits = [
            { id: 'bilateral', label: 'Bilateral (Both sides)' },
            { id: 'unilateral', label: 'Unilateral (One side)' }
        ];

        const ex = exercise || {
            name: prefillName || '',
            type: 'weight_reps',
            equipment: 'Barbell',
            muscleGroup: '',
            specificMuscles: [],
            movement: '',
            split: ''
        };

        const currentGroup = ex.muscleGroup || ex.primaryBodyPart || '';
        const currentSpecifics = ex.specificMuscles || ex.secondaryBodyParts || [];

        let html = `
            <h2 style="margin-bottom: 12px;">${exercise ? 'Edit Exercise' : 'New Exercise'}</h2>
            <div class="flex-col" style="max-height: 60dvh; overflow-y: auto; padding-right: 4px; text-align: left;">
                <div class="input-group">
                    <label>Name *</label>
                    <input type="text" id="ex-name" value="${this.escapeHtml(ex.name)}" placeholder="E.g. Squat">
                </div>

                <div class="flex-row" style="gap: 10px; margin-bottom: 14px;">
                    <div class="input-group" style="flex: 1; margin-bottom: 0;">
                        <label>Type *</label>
                        <select id="ex-type">
                            ${types.map(t => `<option value="${t.id}" ${ex.type === t.id ? 'selected' : ''}>${t.label}</option>`).join('')}
                        </select>
                    </div>
                    <div class="input-group" style="flex: 1; margin-bottom: 0;">
                        <label>Equipment *</label>
                        <select id="ex-equipment">
                            ${equipments.map(eq => `<option value="${eq}" ${ex.equipment === eq ? 'selected' : ''}>${eq}</option>`).join('')}
                        </select>
                    </div>
                </div>

                <div class="input-group">
                    <label>Muscle Group * (Required)</label>
                    <select id="ex-muscle-group">
                        <option value="">Select a Muscle Group...</option>
                        ${muscleGroups.map(g => `<option value="${g}" ${currentGroup === g ? 'selected' : ''}>${g}</option>`).join('')}
                    </select>
                </div>

                <div class="flex-row" style="gap: 10px; margin-bottom: 14px;">
                    <div class="input-group" style="flex: 1; margin-bottom: 0;">
                        <label>Movement (Optional)</label>
                        <select id="ex-movement">
                            <option value="">None</option>
                            ${movements.map(m => `<option value="${m}" ${ex.movement === m ? 'selected' : ''}>${m}</option>`).join('')}
                        </select>
                    </div>
                    <div class="input-group" style="flex: 1; margin-bottom: 0;">
                        <label>Split (Optional)</label>
                        <select id="ex-split">
                            <option value="">None</option>
                            ${splits.map(s => `<option value="${s.id}" ${(ex.split || '').toLowerCase() === s.id ? 'selected' : ''}>${s.label}</option>`).join('')}
                        </select>
                    </div>
                </div>

                <div class="input-group">
                    <label style="margin-bottom: 8px; display: block;">Specific Muscles</label>
                    <div style="background: var(--bg-color); border-radius: 8px; padding: 12px; border: 1px solid var(--border-color);">
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
                            ${specificMusclesList.map(m => {
                                const isChecked = currentSpecifics.includes(m);
                                return `
                                    <label style="display: flex; align-items: center; min-height: 36px; font-size: 13px; cursor: pointer;">
                                        <input type="checkbox" class="ex-specific-checkbox" value="${m}" ${isChecked ? 'checked' : ''} style="margin-right: 8px; width: auto; min-height: 20px;">
                                        ${m}
                                    </label>
                                `;
                            }).join('')}
                        </div>
                    </div>
                </div>

                ${exercise ? `
                    <div style="margin-top: 8px; border-top: 1px solid var(--border-color); padding-top: 12px;">
                        <button class="btn btn-danger" type="button" style="width: 100%;" onclick="app.confirmDeleteGlobalExercise('${exercise.id}')">Delete exercise</button>
                    </div>
                ` : ''}
            </div>
            <div class="flex-row justify-between" style="margin-top: 16px; gap: 10px;">
                <button class="btn" style="flex: 1;" onclick="app.cancelExerciseModal()">Cancel</button>
                <button class="btn btn-primary" style="flex: 1;" onclick="${exercise ? `app.saveEditedExercise('${exercise.id}')` : 'app.saveNewExercise()'}">Save</button>
            </div>
        `;
        return html;
    },

    cancelExerciseModal: function () {
        const context = this.state.addExerciseContext;
        this.state.addExerciseContext = null;
        if (context && context.fromPicker) {
            this.showAddExercisePickerModal(context.isActiveSession, context.previousSearch || '');
        } else {
            closeModal();
        }
    },

    showAddExerciseModal: function (fromPicker = false, isActiveSession = false, prefillName = '') {
        this.state.addExerciseContext = { fromPicker, isActiveSession, previousSearch: prefillName };
        const modal = document.getElementById('modal-overlay');
        modal.classList.remove('modal-fullscreen');
        const content = document.getElementById('modal-content');
        content.innerHTML = this.getExerciseFormHTML(null, prefillName);
        modal.classList.remove('hidden');
    },

    getExerciseFormData: function () {
        const name = (document.getElementById('ex-name').value || '').trim();
        const type = document.getElementById('ex-type').value;
        const equipment = document.getElementById('ex-equipment').value;
        const muscleGroup = document.getElementById('ex-muscle-group').value;
        const movement = document.getElementById('ex-movement').value;
        const split = document.getElementById('ex-split').value;

        const specificMuscles = [];
        document.querySelectorAll('.ex-specific-checkbox:checked').forEach(cb => {
            specificMuscles.push(cb.value);
        });

        if (!name) {
            this.flagInvalidInput('ex-name');
            this.toast('Please enter an exercise name.');
            return null;
        }
        if (!muscleGroup) {
            this.flagInvalidInput('ex-muscle-group');
            this.toast('Please select a Muscle Group.');
            return null;
        }

        return {
            name,
            type,
            equipment,
            muscleGroup,
            specificMuscles,
            primaryBodyPart: muscleGroup,
            secondaryBodyParts: specificMuscles,
            movement,
            split
        };
    },

    saveNewExercise: function () {
        const data = this.getExerciseFormData();
        if (!data) return;

        const newEx = store.addExercise(data);
        const context = this.state.addExerciseContext;
        this.state.addExerciseContext = null;

        if (context && context.fromPicker) {
            closeModal();
            this.handleExercisePicked(newEx.id, context.isActiveSession);
        } else {
            closeModal();
            this.toast('Exercise created');
        }
        this.renderExerciseDatabase();
    },

    showEditExerciseModal: function (id) {
        const exercise = store.getExercises().find(ex => ex.id === id);
        if (!exercise) return;
        this.state.addExerciseContext = null;
        const modal = document.getElementById('modal-overlay');
        modal.classList.remove('modal-fullscreen');
        const content = document.getElementById('modal-content');
        content.innerHTML = this.getExerciseFormHTML(exercise);
        modal.classList.remove('hidden');
    },

    saveEditedExercise: function (id) {
        const data = this.getExerciseFormData();
        if (!data) return;

        store.updateExercise(id, data);
        closeModal();
        this.renderExerciseDatabase();
        this.toast('Exercise updated');
    },

    restoreLibrary: async function () {
        const ok = await this.confirmDialog({
            title: 'Restore default library?',
            message: 'This will add any missing exercises from the default library without deleting your custom exercises.',
            confirmLabel: 'Restore',
            danger: false
        });
        if (ok) {
            const res = store.importExerciseLibrary();
            if (this.currentView === 'exercises') this.renderExerciseDatabase();
            this.toast(`Library restored (${res.addedCount} added)`);
        }
    },

    // --- Routines, Start Workout & Workout Plan (Fixes 8, 9, 10, 25, 30) ---

    renderRoutines: function () {
        const listEl = document.getElementById('routines-list');
        if (!listEl) return;

        listEl.innerHTML = '';
        const routines = store.getRoutines();

        if (routines.length === 0) {
            listEl.innerHTML = `<div class="card text-center text-secondary" style="padding: 24px;">No routines yet.<br>Create one to get started!</div>`;
            return;
        }

        routines.forEach(r => {
            listEl.appendChild(this.createRoutineCard(r, r.id === store.data.defaultRoutineId));
        });
    },

    createRoutineCard: function (r, isDefault) {
        const item = document.createElement('div');
        item.className = 'card flex-row justify-between align-center';
        item.style.marginBottom = '10px';
        if (isDefault) item.style.border = '1px solid var(--accent-color)';

        item.innerHTML = `
            <div style="flex:1; min-width: 0; cursor:pointer; padding-right: 8px;" onclick="app.openRoutineDetail('${r.id}')">
                <div style="font-weight:700; font-size: 16px;">${this.escapeHtml(r.name)} ${isDefault ? '<span style="color:#FFD700;">★</span>' : ''}</div>
                <div class="text-secondary" style="font-size:12px; margin-top: 2px;">${(r.workouts || []).length} workout day${(r.workouts || []).length === 1 ? '' : 's'}${isDefault ? ' · Default' : ''}</div>
            </div>
            <button class="row-more-btn" aria-label="Routine options" onclick="event.stopPropagation(); app.showRoutineRowActions('${r.id}')">⋯</button>
        `;
        return item;
    },

    showRoutineRowActions: function (routineId) {
        const routine = store.getRoutines().find(r => r.id === routineId);
        if (!routine) return;
        const isDefault = store.data.defaultRoutineId === routineId;
        this.showActionSheet({
            title: routine.name,
            actions: [
                {
                    label: isDefault ? '★ Current default routine' : 'Set as default routine',
                    onClick: () => {
                        store.setDefaultRoutine(routineId);
                        this.renderRoutines();
                        this.renderDashboard();
                        if (this.currentView === 'routine-detail') this.updateAppChrome('routine-detail');
                        this.toast(`"${routine.name}" set as default`);
                    }
                },
                { label: 'Rename routine', onClick: () => this.showRenameRoutineModal(routineId) },
                {
                    label: 'Duplicate routine',
                    onClick: () => {
                        const copy = store.duplicateRoutine(routineId);
                        this.renderRoutines();
                        if (copy) this.toast(`Duplicated "${copy.name}"`);
                    }
                },
                { label: 'Share routine (JSON)', onClick: () => this.shareRoutine(routineId) },
                { label: 'Delete routine', danger: true, onClick: () => this.confirmDeleteRoutine(routineId) }
            ]
        });
    },

    showRenameRoutineModal: function (routineId) {
        const routine = store.getRoutines().find(r => r.id === routineId);
        if (!routine) return;
        const modal = document.getElementById('modal-overlay');
        modal.classList.remove('modal-fullscreen');
        const content = document.getElementById('modal-content');
        content.innerHTML = `
            <h2 style="margin-bottom: 12px;">Rename Routine</h2>
            <div class="input-group">
                <label>Routine Name</label>
                <input type="text" id="rename-routine-input" value="${this.escapeHtml(routine.name)}">
            </div>
            <div class="flex-row justify-between" style="gap: 10px; margin-top: 16px;">
                <button class="btn" style="flex: 1;" onclick="closeModal()">Cancel</button>
                <button class="btn btn-primary" style="flex: 1;" onclick="app.saveRenamedRoutine('${routineId}')">Save</button>
            </div>
        `;
        modal.classList.remove('hidden');
    },

    saveRenamedRoutine: function (routineId) {
        const val = (document.getElementById('rename-routine-input')?.value || '').trim();
        if (!val) {
            this.flagInvalidInput('rename-routine-input');
            return;
        }
        store.renameRoutine(routineId, val);
        closeModal();
        this.renderRoutines();
        if (this.currentView === 'routine-detail' && this.state.activeRoutineId === routineId) {
            this.openRoutineDetail(routineId, true);
        }
        this.toast('Routine renamed');
    },

    renderWorkoutSelection: function () {
        const container = document.getElementById('workout-selection-content');
        if (!container) return;

        const routines = store.getRoutines();
        const defaultRoutineId = store.data.defaultRoutineId;
        const defaultRoutine = routines.find(r => r.id === defaultRoutineId);

        let html = '';

        if (!defaultRoutine) {
            html += `
                <div class="text-center text-secondary" style="padding: 24px; border: 1px dashed var(--border-color); border-radius: 12px; margin-bottom: 20px;">
                    <p style="margin-bottom: 16px;">You don't have a default routine set.</p>
                    <button class="btn btn-primary" onclick="app.navigateTo('workouts')">Choose a Routine</button>
                </div>
            `;
        } else {
            html += `<div class="text-secondary" style="font-size: 13px; font-weight: 600; margin-bottom: 10px;">Routine: <span style="color: var(--text-primary);">${this.escapeHtml(defaultRoutine.name)}</span></div>`;

            const dueInfo = this.getDueWorkoutInfo(defaultRoutine);
            if (!dueInfo) {
                html += `<div class="card text-center text-secondary" style="margin-bottom: 16px;">This routine has no workout days yet.</div>`;
            } else {
                const ordered = [
                    dueInfo.due,
                    ...dueInfo.all.filter(item => item.workout.id !== dueInfo.due.workout.id)
                ];

                ordered.forEach((item, idx) => {
                    const isUpNext = idx === 0;
                    const { workout, lastLog } = item;
                    const lastCompletedStr = lastLog
                        ? `Last completed: ${new Date(lastLog.end_time || lastLog.start_time).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`
                        : 'Never completed';

                    const borderStyle = isUpNext ? 'border: 1.5px solid var(--primary-color);' : '';
                    const upNextBadge = isUpNext
                        ? `<span style="display: inline-block; font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; color: #000; background: var(--primary-color); padding: 2px 7px; border-radius: 10px; margin-bottom: 4px;">Up next</span>`
                        : '';

                    html += `
                        <div class="card flex-row justify-between align-center" style="margin-bottom: 10px; ${borderStyle}">
                            <div style="flex: 1; min-width: 0; cursor: pointer; padding-right: 10px;" onclick="app.openWorkoutPlanFrom('workout-selection', '${defaultRoutine.id}', '${workout.id}')">
                                ${upNextBadge}
                                <div style="font-weight: 700; font-size: 16px;">${this.escapeHtml(workout.name)}</div>
                                <div class="text-secondary" style="font-size: 12px; margin-top: 3px;">${this.escapeHtml(lastCompletedStr)}</div>
                            </div>
                            <button class="btn btn-sm btn-primary" onclick="app.directStartWorkout('${defaultRoutine.id}', '${workout.id}')">Begin</button>
                        </div>
                    `;
                });
            }
        }

        html += `
            <div class="flex-col" style="gap: 10px; margin-top: 16px;">
                <button class="btn btn-secondary" style="width: 100%;" onclick="app.startUniqueSession()">Freestyle workout</button>
                <button class="btn btn-secondary" style="width: 100%;" onclick="app.navigateTo('workouts')">Change Routine</button>
            </div>
        `;

        container.innerHTML = html;
    },

    directStartWorkout: function (routineId, workoutId) {
        this.state.activeRoutineId = routineId;
        this.state.activeWorkoutId = workoutId;
        this.startWorkoutSession();
    },

    openRoutineDetail: function (id, skipHistory = false) {
        this.state.activeRoutineId = id;
        const routine = store.getRoutines().find(r => r.id === id);
        if (!routine) return;

        const titleEl = document.getElementById('routine-detail-title');
        if (titleEl) titleEl.innerText = routine.name;

        this.renderRoutineWorkouts(routine);
        this.navigateTo('routine-detail', skipHistory);
    },

    toggleDefaultRoutineHeader: function () {
        const id = this.state.activeRoutineId;
        if (!id) return;
        const isCurrent = store.data.defaultRoutineId === id;
        store.setDefaultRoutine(isCurrent ? null : id);
        this.updateAppChrome('routine-detail');
        this.renderDashboard();
        this.toast(isCurrent ? 'Removed as default routine' : 'Set as default routine');
    },

    setAsDefaultRoutine: function () {
        this.toggleDefaultRoutineHeader();
    },

    renderRoutineWorkouts: function (routine) {
        const listEl = document.getElementById('routine-workout-list');
        if (!listEl) return;
        listEl.innerHTML = '';

        if (!routine.workouts || routine.workouts.length === 0) {
            listEl.innerHTML = `<div class="card text-center text-secondary">No workout days in this routine yet.</div>`;
            return;
        }

        routine.workouts.forEach(workout => {
            const item = document.createElement('div');
            item.className = 'card flex-row justify-between align-center';
            item.style.marginBottom = '8px';
            item.style.padding = '12px 14px';
            item.innerHTML = `
                <div style="flex:1; min-width: 0; cursor:pointer; padding-right: 8px;" onclick="app.openWorkoutPlanFrom('routine-detail', '${routine.id}', '${workout.id}')">
                    <div style="font-weight:600; font-size: 16px;">${this.escapeHtml(workout.name)}</div>
                    <div class="text-secondary" style="font-size:12px; margin-top: 2px;">${(workout.exercises || []).length} exercise${(workout.exercises || []).length === 1 ? '' : 's'}</div>
                </div>
                <button class="row-more-btn" aria-label="Workout options" onclick="event.stopPropagation(); app.showWorkoutDayRowActions('${routine.id}', '${workout.id}')">⋯</button>
            `;
            listEl.appendChild(item);
        });
    },

    showWorkoutDayRowActions: function (routineId, workoutId) {
        const routine = store.getRoutines().find(r => r.id === routineId);
        const workout = routine ? routine.workouts.find(w => w.id === workoutId) : null;
        if (!workout) return;
        this.showActionSheet({
            title: workout.name,
            actions: [
                { label: 'Start workout', onClick: () => this.directStartWorkout(routineId, workoutId) },
                { label: 'Edit workout plan', onClick: () => this.openWorkoutPlanFrom('routine-detail', routineId, workoutId) },
                { label: 'Rename workout day', onClick: () => this.showRenameWorkoutModal(routineId, workoutId) },
                {
                    label: 'Duplicate workout day',
                    onClick: () => {
                        const copy = store.duplicateWorkout(routineId, workoutId);
                        this.openRoutineDetail(routineId, true);
                        if (copy) this.toast(`Duplicated "${copy.name}"`);
                    }
                },
                { label: 'Delete workout day', danger: true, onClick: () => this.confirmDeleteWorkout(routineId, workoutId) }
            ]
        });
    },

    showRenameWorkoutModal: function (routineId, workoutId) {
        const routine = store.getRoutines().find(r => r.id === routineId);
        const workout = routine ? routine.workouts.find(w => w.id === workoutId) : null;
        if (!workout) return;
        const modal = document.getElementById('modal-overlay');
        modal.classList.remove('modal-fullscreen');
        const content = document.getElementById('modal-content');
        content.innerHTML = `
            <h2 style="margin-bottom: 12px;">Rename Workout Day</h2>
            <div class="input-group">
                <label>Workout Name</label>
                <input type="text" id="rename-workout-input" value="${this.escapeHtml(workout.name)}">
            </div>
            <div class="flex-row justify-between" style="gap: 10px; margin-top: 16px;">
                <button class="btn" style="flex: 1;" onclick="closeModal()">Cancel</button>
                <button class="btn btn-primary" style="flex: 1;" onclick="app.saveRenamedWorkout('${routineId}', '${workoutId}')">Save</button>
            </div>
        `;
        modal.classList.remove('hidden');
    },

    saveRenamedWorkout: function (routineId, workoutId) {
        const val = (document.getElementById('rename-workout-input')?.value || '').trim();
        if (!val) {
            this.flagInvalidInput('rename-workout-input');
            return;
        }
        store.renameWorkout(routineId, workoutId, val);
        closeModal();
        this.openRoutineDetail(routineId, true);
        this.toast('Workout renamed');
    },

    showCreateRoutineModal: function () {
        const modal = document.getElementById('modal-overlay');
        modal.classList.remove('modal-fullscreen');
        const content = document.getElementById('modal-content');
        content.innerHTML = `
            <h2 style="margin-bottom: 12px;">New Routine</h2>
            <div class="input-group">
                <label>Routine Name</label>
                <input type="text" id="new-routine-name" placeholder="E.g. Upper / Lower Split">
            </div>
            <div class="flex-row justify-between" style="margin-top:16px; gap: 10px;">
                <button class="btn" style="flex: 1;" onclick="closeModal()">Cancel</button>
                <button class="btn btn-primary" style="flex: 1;" onclick="app.saveNewRoutine()">Create</button>
            </div>
        `;
        modal.classList.remove('hidden');
    },

    saveNewRoutine: function () {
        const name = (document.getElementById('new-routine-name')?.value || '').trim();
        if (!name) {
            this.flagInvalidInput('new-routine-name');
            this.toast('Routine name is required.');
            return;
        }
        store.addRoutine({
            name: name,
            workouts: [],
            schedule_type: 'days_of_week'
        });
        closeModal();
        this.renderRoutines();
        this.toast('Routine created');
    },

    showAddWorkoutModal: function () {
        const modal = document.getElementById('modal-overlay');
        modal.classList.remove('modal-fullscreen');
        const content = document.getElementById('modal-content');
        content.innerHTML = `
            <h2 style="margin-bottom: 12px;">Add Workout Day</h2>
            <div class="input-group">
                <label>Workout Name</label>
                <input type="text" id="new-workout-name" placeholder="E.g. Lower Body (Fri)">
            </div>
            <div class="flex-row justify-between" style="margin-top:16px; gap: 10px;">
                <button class="btn" style="flex: 1;" onclick="closeModal()">Cancel</button>
                <button class="btn btn-primary" style="flex: 1;" onclick="app.saveNewWorkout()">Add</button>
            </div>
        `;
        modal.classList.remove('hidden');
    },

    saveNewWorkout: function () {
        const name = (document.getElementById('new-workout-name')?.value || '').trim();
        if (!name) {
            this.flagInvalidInput('new-workout-name');
            this.toast('Workout name is required.');
            return;
        }
        const createdWorkout = store.addWorkoutToRoutine(this.state.activeRoutineId, { name });
        closeModal();
        if (createdWorkout) {
            this.openWorkoutPlanFrom('routine-detail', this.state.activeRoutineId, createdWorkout.id);
        } else {
            this.openRoutineDetail(this.state.activeRoutineId);
        }
    },

    startUniqueSession: function () {
        this.state.planOpenedFrom = 'workout-selection';
        this.state.activeRoutineId = '__unique__';
        this.state.activeWorkoutId = 'unique_session';
        if (!this.state.uniqueWorkout) {
            this.state.uniqueWorkout = {
                id: 'unique_session',
                name: 'Freestyle workout',
                exercises: [],
                notes: ''
            };
        }
        this.openWorkoutPlan('__unique__', 'unique_session');
    },

    openWorkoutPlanFrom: function (sourceView, routineId, workoutId) {
        this.state.planOpenedFrom = sourceView;
        this.openWorkoutPlan(routineId, workoutId);
    },

    getCurrentPlanWorkout: function () {
        if (this.state.activeRoutineId === '__unique__') {
            return this.state.uniqueWorkout;
        }
        const routine = store.getRoutines().find(r => r.id === this.state.activeRoutineId);
        return routine ? routine.workouts.find(w => w.id === this.state.activeWorkoutId) : null;
    },

    openWorkoutPlan: function (routineId, workoutId, skipHistory = false) {
        this.state.activeRoutineId = routineId;
        this.state.activeWorkoutId = workoutId;

        const workout = this.getCurrentPlanWorkout();
        if (!workout) return;

        const titleEl = document.getElementById('workout-plan-title');
        if (titleEl) titleEl.innerText = workout.name;

        this.renderWorkoutPlan(workout);
        this.navigateTo('workout-plan', skipHistory);
    },

    goBackFromWorkoutPlan: function () {
        if (this.state.planOpenedFrom === 'dashboard') {
            this.navigateTo('dashboard');
        } else if (this.state.planOpenedFrom === 'workout-selection' || this.state.activeRoutineId === '__unique__') {
            this.navigateTo('workout-selection');
        } else if (this.state.activeRoutineId) {
            this.openRoutineDetail(this.state.activeRoutineId);
        } else {
            this.navigateTo('workouts');
        }
    },

    // Group consecutive exercises sharing supersetGroup and assign A1/A2, B1/B2 labels (Fix 10)
    buildExerciseRenderUnits: function (exercises) {
        const units = [];
        let supersetCounter = 0;
        let i = 0;
        while (i < (exercises || []).length) {
            const item = exercises[i];
            const groupKey = (typeof item === 'object' && item) ? item.supersetGroup : null;
            if (groupKey) {
                const members = [{ item, index: i }];
                let j = i + 1;
                while (j < exercises.length) {
                    const next = exercises[j];
                    const nextKey = (typeof next === 'object' && next) ? next.supersetGroup : null;
                    if (nextKey === groupKey) {
                        members.push({ item: next, index: j });
                        j++;
                    } else {
                        break;
                    }
                }
                if (members.length >= 2) {
                    const letter = String.fromCharCode(65 + (supersetCounter % 26));
                    supersetCounter++;
                    units.push({
                        isSuperset: true,
                        supersetGroup: groupKey,
                        letter,
                        members: members.map((m, mIdx) => ({ ...m, label: `${letter}${mIdx + 1}` })),
                        indices: members.map(m => m.index)
                    });
                    i = j;
                    continue;
                }
            }
            units.push({
                isSuperset: false,
                members: [{ item, index: i, label: null }],
                indices: [i]
            });
            i++;
        }
        return units;
    },

    togglePlanNotesExpand: function (workoutId) {
        const key = `plan_${workoutId}`;
        this.state.expandedNotes[key] = !this.state.expandedNotes[key];
        const workout = this.getCurrentPlanWorkout();
        if (workout) this.renderWorkoutPlan(workout);
    },

    renderWorkoutPlan: function (workout) {
        const listEl = document.getElementById('workout-plan-list');
        if (!listEl) return;
        listEl.innerHTML = '';

        // Collapsible Plan Notes (Fix 8)
        const notesContainer = document.getElementById('workout-plan-notes-container');
        if (notesContainer) {
            const notesText = workout.notes || '';
            const isEditing = notesContainer.dataset.editing === 'true';
            const expandKey = `plan_${workout.id}`;
            const isExpanded = !!this.state.expandedNotes[expandKey];

            if (isEditing) {
                notesContainer.innerHTML = `
                    <div class="card" style="padding: 12px; margin-bottom: 0;">
                        <label class="text-secondary" style="font-size: 12px; display: block; margin-bottom: 6px;">Workout Plan Notes</label>
                        <textarea id="workout-notes-edit" style="width:100%; min-height:96px; margin-bottom:10px;" placeholder="Warmup, pacing, tempo, or URLs...">${this.escapeHtml(notesText)}</textarea>
                        <div class="flex-row" style="gap: 8px;">
                            <button class="btn btn-primary btn-sm" style="flex: 1;" onclick="app.saveWorkoutNotes('${workout.id}')">Save notes</button>
                            <button class="btn btn-sm" onclick="app.cancelNotesEdit('${workout.id}')">Cancel</button>
                        </div>
                    </div>
                `;
            } else if (notesText) {
                const formatted = this.linkify(this.escapeHtml(notesText));
                notesContainer.innerHTML = `
                    <div class="plan-notes-bar" onclick="app.togglePlanNotesExpand('${workout.id}')">
                        <div class="flex-row justify-between align-center" style="margin-bottom: 4px;">
                            <span style="font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.4px; color: var(--primary-color);">Plan ${isExpanded ? '▴' : '▾'}</span>
                            <button class="btn btn-sm btn-secondary" style="min-height: 36px; padding: 4px 10px; font-size: 12px;" onclick="event.stopPropagation(); app.toggleNotesEdit('${workout.id}')">Edit notes</button>
                        </div>
                        <div class="plan-notes-preview ${isExpanded ? '' : 'collapsed'}">${formatted}</div>
                    </div>
                `;
            } else {
                notesContainer.innerHTML = `
                    <div class="flex-row justify-between align-center" style="background: var(--bg-card); border: 1px dashed var(--border-color); border-radius: 10px; padding: 6px 12px;">
                        <span class="text-secondary" style="font-size: 13px;">No plan notes</span>
                        <button class="btn btn-sm" style="background: transparent; color: var(--primary-color); padding: 4px 10px;" onclick="app.toggleNotesEdit('${workout.id}')">+ Edit notes</button>
                    </div>
                `;
            }
        }

        if (!workout.exercises || workout.exercises.length === 0) {
            listEl.innerHTML = `<div class="card text-center text-secondary" style="padding: 24px;">No exercises yet. Tap "+ Add exercise" below.</div>`;
            return;
        }

        const allExercises = store.getExercises();
        const units = this.buildExerciseRenderUnits(workout.exercises);

        const renderSinglePlanCard = (member, insideSuperset) => {
            const { item: exItem, index: idx, label: ssLabel } = member;
            const exId = typeof exItem === 'string' ? exItem : exItem.id;
            const targetSets = typeof exItem === 'string' ? 3 : (exItem.targetSets || 3);
            const note = (typeof exItem === 'object' && exItem.note) ? exItem.note : '';
            const restSeconds = (typeof exItem === 'object' && exItem.restSeconds !== undefined) ? exItem.restSeconds : null;

            const exerciseData = allExercises.find(e => e.id === exId) || {
                id: exId,
                name: (typeof exItem === 'object' && exItem.name) ? exItem.name : 'Archived Exercise',
                equipment: '',
                type: 'weight_reps'
            };

            const shortBase = exerciseData.name === 'Archived Exercise'
                ? 'Archived Exercise'
                : store.getExerciseShortName(exerciseData);
            const equipLabel = exerciseData.equipment && !shortBase.toLowerCase().startsWith(exerciseData.equipment.toLowerCase())
                ? ` · ${exerciseData.equipment}`
                : '';

            const metaBits = [];
            if (note) metaBits.push(note);
            if (restSeconds !== null) metaBits.push(restSeconds === 0 ? 'Rest: Off' : `Rest: ${restSeconds}s`);

            const card = document.createElement('div');
            card.className = 'card flex-col';
            card.style.marginBottom = insideSuperset ? '6px' : '8px';
            card.style.padding = '10px 12px';

            card.innerHTML = `
                <div class="flex-row justify-between align-center" style="gap: 4px;">
                    <div class="flex-row align-center" style="flex: 1; min-width: 0; gap: 4px;">
                        ${insideSuperset ? '' : '<div class="drag-handle" aria-label="Drag to reorder">≡</div>'}
                        ${ssLabel ? `<span class="superset-badge">${ssLabel}</span>` : ''}
                        <div style="flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 600; font-size: 15px;">
                            ${this.escapeHtml(shortBase)}<span class="text-secondary" style="font-size: 12px; font-weight: 400;">${this.escapeHtml(equipLabel)}</span>
                        </div>
                    </div>
                    <button class="row-more-btn" aria-label="Exercise options" onclick="app.showPlanExerciseActions('${workout.id}', ${idx})">⋯</button>
                </div>
                ${metaBits.length > 0 ? `<div class="text-secondary" style="font-size: 12px; padding-left: ${insideSuperset ? '4px' : '44px'}; margin-top: -2px; margin-bottom: 4px;">${this.escapeHtml(metaBits.join(' · '))}</div>` : ''}
                <div class="flex-row justify-between align-center" style="padding-left: ${insideSuperset ? '4px' : '44px'}; margin-top: 2px;">
                    <span class="text-secondary" style="font-size: 13px;">Target sets</span>
                    <div class="stepper-ctrl">
                        <button class="stepper-btn" onclick="app.adjustTargetSets('${workout.id}', ${idx}, -1)" aria-label="Decrease target sets">−</button>
                        <span class="stepper-val">${targetSets}</span>
                        <button class="stepper-btn" onclick="app.adjustTargetSets('${workout.id}', ${idx}, 1)" aria-label="Increase target sets">+</button>
                    </div>
                </div>
            `;
            return card;
        };

        units.forEach((unit, unitIdx) => {
            if (unit.isSuperset) {
                const wrapper = document.createElement('div');
                wrapper.className = 'superset-plan-group draggable-unit';
                wrapper.dataset.unitIndex = unitIdx;
                wrapper.dataset.indices = unit.indices.join(',');

                const headerBar = document.createElement('div');
                headerBar.className = 'flex-row align-center justify-between';
                headerBar.style.padding = '0 8px 4px 0';
                headerBar.innerHTML = `
                    <div class="flex-row align-center" style="gap: 4px;">
                        <div class="drag-handle" aria-label="Drag superset">≡</div>
                        <span style="font-size: 12px; font-weight: 700; color: var(--primary-color); text-transform: uppercase; letter-spacing: 0.4px;">Superset ${unit.letter}</span>
                    </div>
                `;
                wrapper.appendChild(headerBar);

                unit.members.forEach(m => {
                    wrapper.appendChild(renderSinglePlanCard(m, true));
                });

                this.attachTouchReorder(wrapper, listEl, 'plan');
                listEl.appendChild(wrapper);
            } else {
                const card = renderSinglePlanCard(unit.members[0], false);
                card.classList.add('draggable-unit');
                card.dataset.unitIndex = unitIdx;
                card.dataset.indices = unit.indices.join(',');
                this.attachTouchReorder(card, listEl, 'plan');
                listEl.appendChild(card);
            }
        });
    },

    showPlanExerciseActions: function (workoutId, index) {
        const workout = this.getCurrentPlanWorkout();
        if (!workout || !workout.exercises[index]) return;
        const exItem = workout.exercises[index];
        const exObj = typeof exItem === 'string' ? { id: exItem, targetSets: 3 } : exItem;
        const exName = this.formatShortExerciseName(exObj.id, exObj.name);
        const nextItem = workout.exercises[index + 1];
        const nextObj = nextItem ? (typeof nextItem === 'string' ? { id: nextItem, targetSets: 3 } : nextItem) : null;
        const canSupersetNext = !!nextObj && (!exObj.supersetGroup || exObj.supersetGroup !== nextObj.supersetGroup);
        const inSuperset = !!exObj.supersetGroup;

        const actions = [
            {
                label: exObj.note ? 'Edit exercise note' : 'Add exercise note',
                meta: exObj.note ? 'Set' : '',
                onClick: () => this.showExerciseNoteModal('plan', index)
            },
            {
                label: 'Rest timer',
                meta: exObj.restSeconds !== undefined ? (exObj.restSeconds === 0 ? 'Off' : `${exObj.restSeconds}s`) : `Default (${store.data.userSettings?.defaultRestSeconds ?? 90}s)`,
                onClick: () => this.showExerciseRestConfigSheet('plan', index)
            }
        ];

        if (canSupersetNext) {
            actions.push({
                label: 'Superset with next',
                onClick: () => this.linkSupersetWithNext(index)
            });
        }
        if (inSuperset) {
            actions.push({
                label: 'Remove from superset',
                onClick: () => this.removeFromSuperset(index)
            });
        }
        actions.push({
            label: 'Remove exercise',
            danger: true,
            onClick: () => this.confirmRemoveExercise(this.state.activeRoutineId, workoutId, index)
        });

        this.showActionSheet({ title: exName, actions });
    },

    linkSupersetWithNext: function (index) {
        const workout = this.getCurrentPlanWorkout();
        if (!workout || index < 0 || index >= workout.exercises.length - 1) return;
        const normalize = (e) => typeof e === 'string' ? { id: e, targetSets: 3 } : { ...e };
        const curr = normalize(workout.exercises[index]);
        const next = normalize(workout.exercises[index + 1]);
        const groupId = curr.supersetGroup || next.supersetGroup || ('ss_' + Math.random().toString(36).slice(2, 8));
        curr.supersetGroup = groupId;
        next.supersetGroup = groupId;
        workout.exercises[index] = curr;
        workout.exercises[index + 1] = next;
        if (this.state.activeRoutineId !== '__unique__') {
            store.setWorkoutExercises(this.state.activeRoutineId, workout.id, workout.exercises);
        }
        this.renderWorkoutPlan(workout);
        this.toast('Grouped as superset');
    },

    removeFromSuperset: function (index) {
        const workout = this.getCurrentPlanWorkout();
        if (!workout || !workout.exercises[index]) return;
        const normalize = (e) => typeof e === 'string' ? { id: e, targetSets: 3 } : { ...e };
        const curr = normalize(workout.exercises[index]);
        const oldGroup = curr.supersetGroup;
        delete curr.supersetGroup;
        workout.exercises[index] = curr;

        // Clean up any isolated single-exercise superset group
        if (oldGroup) {
            for (let i = 0; i < workout.exercises.length; i++) {
                const item = workout.exercises[i];
                if (typeof item === 'object' && item.supersetGroup === oldGroup) {
                    const prevSame = i > 0 && typeof workout.exercises[i - 1] === 'object' && workout.exercises[i - 1].supersetGroup === oldGroup;
                    const nextSame = i < workout.exercises.length - 1 && typeof workout.exercises[i + 1] === 'object' && workout.exercises[i + 1].supersetGroup === oldGroup;
                    if (!prevSame && !nextSame) {
                        const clean = { ...item };
                        delete clean.supersetGroup;
                        workout.exercises[i] = clean;
                    }
                }
            }
        }

        if (this.state.activeRoutineId !== '__unique__') {
            store.setWorkoutExercises(this.state.activeRoutineId, workout.id, workout.exercises);
        }
        this.renderWorkoutPlan(workout);
        this.toast('Removed from superset');
    },

    showExerciseNoteModal: function (mode, index) {
        let currentNote = '';
        let title = 'Exercise Note';
        if (mode === 'plan') {
            const workout = this.getCurrentPlanWorkout();
            const ex = workout && workout.exercises[index];
            if (!ex) return;
            currentNote = typeof ex === 'object' ? (ex.note || '') : '';
            title = this.formatShortExerciseName(typeof ex === 'string' ? ex : ex.id, ex.name);
        } else if (mode === 'active') {
            const ex = this.activeLog && this.activeLog.exercises[index];
            if (!ex) return;
            currentNote = ex.note || '';
            title = this.formatShortExerciseName(ex.exercise_id, ex.name);
        }

        const modal = document.getElementById('modal-overlay');
        modal.classList.remove('modal-fullscreen');
        const content = document.getElementById('modal-content');
        content.innerHTML = `
            <h2 style="font-size: 18px; margin-bottom: 4px;">${this.escapeHtml(title)}</h2>
            <p class="text-secondary" style="font-size: 13px; margin-bottom: 12px;">Shown under the exercise name during workouts.</p>
            <div class="input-group">
                <input type="text" id="exercise-note-input" value="${this.escapeHtml(currentNote)}" placeholder="E.g. 60 / 80 / 90% of 1RM, pause at bottom">
            </div>
            <div class="flex-row justify-between" style="gap: 10px; margin-top: 16px;">
                <button class="btn" style="flex: 1;" onclick="closeModal()">Cancel</button>
                <button class="btn btn-primary" style="flex: 1;" onclick="app.saveExerciseNote('${mode}', ${index})">Save</button>
            </div>
        `;
        modal.classList.remove('hidden');
    },

    saveExerciseNote: function (mode, index) {
        const note = (document.getElementById('exercise-note-input')?.value || '').trim();
        if (mode === 'plan') {
            const workout = this.getCurrentPlanWorkout();
            if (workout && workout.exercises[index]) {
                if (this.state.activeRoutineId === '__unique__') {
                    let ex = workout.exercises[index];
                    if (typeof ex === 'string') ex = { id: ex, targetSets: 3 };
                    if (note) ex.note = note; else delete ex.note;
                    workout.exercises[index] = ex;
                } else {
                    store.updateWorkoutExerciseMeta(this.state.activeRoutineId, workout.id, index, { note: note || null });
                }
                closeModal();
                this.renderWorkoutPlan(this.getCurrentPlanWorkout());
            }
        } else if (mode === 'active') {
            if (this.activeLog && this.activeLog.exercises[index]) {
                if (note) this.activeLog.exercises[index].note = note;
                else delete this.activeLog.exercises[index].note;
                store.saveActiveSession(this.activeLog);
                closeModal();
                this.renderActiveSession();
            }
        }
    },

    showExerciseRestConfigSheet: function (mode, index) {
        const defaultSec = store.data.userSettings?.defaultRestSeconds ?? 90;
        const presets = [
            { label: `Default (${defaultSec}s)`, val: null },
            { label: '30 seconds', val: 30 },
            { label: '60 seconds', val: 60 },
            { label: '90 seconds', val: 90 },
            { label: '2 minutes (120s)', val: 120 },
            { label: '3 minutes (180s)', val: 180 },
            { label: 'Off', val: 0 }
        ];
        this.showActionSheet({
            title: 'Rest Timer Duration',
            actions: presets.map(p => ({
                label: p.label,
                onClick: () => {
                    if (mode === 'plan') {
                        const workout = this.getCurrentPlanWorkout();
                        if (!workout) return;
                        if (this.state.activeRoutineId === '__unique__') {
                            let ex = workout.exercises[index];
                            if (typeof ex === 'string') ex = { id: ex, targetSets: 3 };
                            if (p.val === null) delete ex.restSeconds; else ex.restSeconds = p.val;
                            workout.exercises[index] = ex;
                        } else {
                            store.updateWorkoutExerciseMeta(this.state.activeRoutineId, workout.id, index, { restSeconds: p.val });
                        }
                        this.renderWorkoutPlan(this.getCurrentPlanWorkout());
                    } else if (mode === 'active' && this.activeLog && this.activeLog.exercises[index]) {
                        if (p.val === null) delete this.activeLog.exercises[index].restSeconds;
                        else this.activeLog.exercises[index].restSeconds = p.val;
                        store.saveActiveSession(this.activeLog);
                        this.toast(`Rest timer set to ${p.label}`);
                    }
                }
            }))
        });
    },

    adjustTargetSets: function (workoutId, index, delta) {
        let workout;
        if (this.state.activeRoutineId === '__unique__') {
            let ex = this.state.uniqueWorkout.exercises[index];
            if (typeof ex === 'string') ex = { id: ex, targetSets: 3 };
            if (ex) {
                ex.targetSets = Math.max(1, (ex.targetSets || 3) + delta);
                this.state.uniqueWorkout.exercises[index] = ex;
            }
            workout = this.state.uniqueWorkout;
        } else {
            store.updateExerciseTargetSets(this.state.activeRoutineId, workoutId, index, delta);
            workout = this.getCurrentPlanWorkout();
        }
        if (workout) this.renderWorkoutPlan(workout);
    },

    toggleNotesEdit: function (workoutId) {
        const notesContainer = document.getElementById('workout-plan-notes-container');
        if (!notesContainer) return;
        notesContainer.dataset.editing = 'true';
        const workout = this.getCurrentPlanWorkout();
        if (workout) this.renderWorkoutPlan(workout);
        setTimeout(() => {
            const ta = document.getElementById('workout-notes-edit');
            if (ta) ta.focus();
        }, 40);
    },

    cancelNotesEdit: function () {
        const notesContainer = document.getElementById('workout-plan-notes-container');
        if (notesContainer) notesContainer.dataset.editing = 'false';
        const workout = this.getCurrentPlanWorkout();
        if (workout) this.renderWorkoutPlan(workout);
    },

    saveWorkoutNotes: function (workoutId) {
        const ta = document.getElementById('workout-notes-edit');
        if (!ta) return;
        const newNotes = ta.value.trim();

        if (this.state.activeRoutineId === '__unique__') {
            this.state.uniqueWorkout.notes = newNotes;
        } else {
            store.updateWorkoutNotes(this.state.activeRoutineId, workoutId, newNotes);
        }

        const notesContainer = document.getElementById('workout-plan-notes-container');
        if (notesContainer) notesContainer.dataset.editing = 'false';

        const workout = this.getCurrentPlanWorkout();
        if (workout) this.renderWorkoutPlan(workout);
    },

    linkify: function (text) {
        const urlRegex = /(https?:\/\/[^\s<]+)/g;
        return text.replace(urlRegex, function (url) {
            return `<a href="${url}" target="_blank" rel="noopener noreferrer" style="color: var(--primary-color); text-decoration: underline;" onclick="event.stopPropagation()">${url}</a>`;
        });
    },

    // --- Full-Screen Exercise Picker Sheet (Fix 18) ---

    _pickerIsActiveSession: false,

    showAddExercisePickerModal: function (isActiveSession = false, filter = '') {
        this._pickerIsActiveSession = !!isActiveSession;
        this.state.pickerFiltersOpen = false;
        const modal = document.getElementById('modal-overlay');
        const content = document.getElementById('modal-content');
        modal.classList.add('modal-fullscreen');

        const muscleGroups = ['Abdominals', 'Arms', 'Back', 'Chest', 'Legs', 'Shoulders', 'Whole Body'];
        const equipments = ['Barbell', 'Dumbbell', 'Kettlebell', 'Machine', 'Cable', 'Cable Machine', 'Plate Machine', 'Medicine Ball', 'Bodyweight', 'Other'];
        const specificMusclesList = [
            'Upper Chest', 'Lower Chest', 'Lats', 'Traps', 'Rhomboids', 'Lower Back',
            'Front Delts', 'Side Delts', 'Rear Delts', 'Rotator Cuff', 'Biceps', 'Triceps',
            'Forearms', 'Quadriceps', 'Hamstrings', 'Glutes', 'Calves', 'Hip Flexors', 'Groin', 'Shins',
            'Neck', 'Abdominals'
        ];

        content.innerHTML = `
            <div class="flex-row align-center" style="gap: 8px; margin-bottom: 10px; flex-shrink: 0;">
                <input type="text" placeholder="Search exercises..." value="${this.escapeHtml(filter)}"
                    oninput="app.renderPickerExerciseList()" id="picker-search" style="flex: 1;">
                <button class="btn btn-sm" onclick="closeModal()">Cancel</button>
            </div>

            <div style="margin-bottom: 8px; flex-shrink: 0;">
                <div class="flex-row align-center justify-between">
                    <button class="btn btn-sm btn-secondary" id="picker-filters-chip" type="button" onclick="app.togglePickerFiltersPanel()" style="font-size: 13px; padding: 6px 12px;">
                        Filters ▾
                    </button>
                    <button class="btn btn-sm" id="picker-clear-filters-btn" type="button" onclick="app.clearAllPickerFilters()" style="display: none; font-size: 12px; background: transparent; color: var(--primary-color);">
                        Reset filters
                    </button>
                </div>

                <div id="picker-filters-panel" class="hidden" style="background: var(--bg-color); border: 1px solid var(--border-color); border-radius: 10px; padding: 10px; margin-top: 8px; max-height: 42dvh; overflow-y: auto;">
                    <div class="flex-row" style="gap: 8px; margin-bottom: 8px;">
                        <select id="picker-filter-muscle-group" onchange="app.renderPickerExerciseList()" style="flex: 1;">
                            <option value="">All Muscle Groups</option>
                            ${muscleGroups.map(g => `<option value="${g}">${g}</option>`).join('')}
                        </select>
                        <select id="picker-filter-equipment" onchange="app.renderPickerExerciseList()" style="flex: 1;">
                            <option value="">All Equipment</option>
                            ${equipments.map(eq => `<option value="${eq}">${eq}</option>`).join('')}
                        </select>
                    </div>
                    <div style="font-size: 12px; font-weight: 600; color: var(--text-secondary); margin-bottom: 6px;">Specific Muscles</div>
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px;">
                        ${specificMusclesList.map(m => `
                            <label style="display: flex; align-items: center; min-height: 34px; font-size: 12px; cursor: pointer;">
                                <input type="checkbox" class="picker-filter-specific-checkbox" value="${m}" onchange="app.renderPickerExerciseList()" style="margin-right: 6px; width: auto; min-height: 18px;">
                                ${m}
                            </label>
                        `).join('')}
                    </div>
                </div>
            </div>

            <div id="picker-list" style="flex: 1; overflow-y: auto; min-height: 0; padding-bottom: 8px;"></div>
        `;

        modal.classList.remove('hidden');
        this.renderPickerExerciseList();
        // Deliberately do NOT auto-focus search so keyboard stays closed and >=8 rows are visible!
    },

    togglePickerFiltersPanel: function () {
        this.state.pickerFiltersOpen = !this.state.pickerFiltersOpen;
        const panel = document.getElementById('picker-filters-panel');
        if (panel) panel.classList.toggle('hidden', !this.state.pickerFiltersOpen);
        this.updatePickerFilterChipLabel();
    },

    clearAllPickerFilters: function () {
        const g = document.getElementById('picker-filter-muscle-group');
        const eq = document.getElementById('picker-filter-equipment');
        if (g) g.value = '';
        if (eq) eq.value = '';
        document.querySelectorAll('.picker-filter-specific-checkbox').forEach(cb => cb.checked = false);
        this.renderPickerExerciseList();
    },

    updatePickerFilterChipLabel: function () {
        const g = document.getElementById('picker-filter-muscle-group')?.value || '';
        const eq = document.getElementById('picker-filter-equipment')?.value || '';
        const specifics = document.querySelectorAll('.picker-filter-specific-checkbox:checked').length;
        const count = (g ? 1 : 0) + (eq ? 1 : 0) + specifics;
        const chip = document.getElementById('picker-filters-chip');
        const clearBtn = document.getElementById('picker-clear-filters-btn');
        const arrow = this.state.pickerFiltersOpen ? '▴' : '▾';
        if (chip) {
            chip.innerText = count > 0 ? `Filters (${count}) ${arrow}` : `Filters ${arrow}`;
            chip.style.borderColor = count > 0 ? 'var(--primary-color)' : 'var(--border-color)';
        }
        if (clearBtn) clearBtn.style.display = count > 0 ? 'inline-flex' : 'none';
        return count;
    },

    getRecentExercisesForPicker: function (allExercises, limit = 8) {
        const logs = [...(store.getLogs() || [])].sort((a, b) =>
            new Date(b.end_time || b.start_time || 0) - new Date(a.end_time || a.start_time || 0)
        );
        const byId = {};
        const byName = {};
        allExercises.forEach(e => {
            byId[e.id] = e;
            byName[store.getExerciseDisplayName(e).toLowerCase()] = e;
            byName[store.getExerciseShortName(e).toLowerCase()] = e;
            if (e.name) byName[e.name.toLowerCase()] = e;
        });
        const seen = new Set();
        const recent = [];

        for (const log of logs) {
            for (const ex of (log.exercises || [])) {
                const hasCompleted = (ex.sets || []).some(s => s && s.completed);
                if (!hasCompleted) continue;
                const exId = ex.exercise_id || ex.id;
                const cleanName = String(ex.name || '').replace(/\s*\(bilateral\)/ig, '').trim().toLowerCase();
                const resolved = (exId && byId[exId]) || (ex.name && byName[ex.name.toLowerCase()]) || (cleanName && byName[cleanName]);
                if (resolved && !seen.has(resolved.id)) {
                    seen.add(resolved.id);
                    recent.push(resolved);
                    if (recent.length >= limit) return recent;
                }
            }
        }
        return recent;
    },

    renderPickerExerciseList: function () {
        const listEl = document.getElementById('picker-list');
        if (!listEl) return;

        const filterCount = this.updatePickerFilterChipLabel();
        const exercises = store.getExercises();
        const searchInput = document.getElementById('picker-search');
        const rawQuery = searchInput ? searchInput.value.trim() : '';
        const searchText = rawQuery.toLowerCase();
        const filterGroup = document.getElementById('picker-filter-muscle-group')?.value || '';
        const filterEquipment = document.getElementById('picker-filter-equipment')?.value || '';
        const selectedSpecifics = Array.from(document.querySelectorAll('.picker-filter-specific-checkbox:checked')).map(cb => cb.value);

        const baseFiltered = exercises.filter(ex => {
            const displayName = store.getExerciseDisplayName(ex).toLowerCase();
            const shortName = store.getExerciseShortName(ex).toLowerCase();
            const matchesSearch = !searchText || displayName.includes(searchText) || shortName.includes(searchText) || (ex.name && ex.name.toLowerCase().includes(searchText));
            const exEq = (ex.equipment || '').toLowerCase();
            const matchesEquipment = !filterEquipment || exEq === filterEquipment.toLowerCase();
            const exGroup = ex.muscleGroup || ex.primaryBodyPart || '';
            const matchesGroup = !filterGroup || exGroup === filterGroup;
            return matchesSearch && matchesEquipment && matchesGroup;
        });

        let finalExercises = [];
        if (selectedSpecifics.length === 0) {
            finalExercises = [...baseFiltered].sort((a, b) =>
                store.getExerciseShortName(a).localeCompare(store.getExerciseShortName(b))
            );
        } else {
            const exactMatches = [];
            const partialMatches = [];
            baseFiltered.forEach(ex => {
                const exMuscles = ex.specificMuscles || ex.secondaryBodyParts || [];
                const hasAll = selectedSpecifics.every(sm => exMuscles.includes(sm));
                const hasSome = selectedSpecifics.some(sm => exMuscles.includes(sm));
                if (hasAll) exactMatches.push(ex);
                else if (hasSome) partialMatches.push(ex);
            });
            exactMatches.sort((a, b) => store.getExerciseShortName(a).localeCompare(store.getExerciseShortName(b)));
            partialMatches.sort((a, b) => store.getExerciseShortName(a).localeCompare(store.getExerciseShortName(b)));
            finalExercises = [...exactMatches, ...partialMatches];
        }

        const isActiveSession = this._pickerIsActiveSession;
        const renderRow = (ex) => {
            const exGroup = ex.muscleGroup || ex.primaryBodyPart || '';
            const groupHtml = exGroup ? `<span style="color:var(--primary-color); font-weight:600;">${this.escapeHtml(exGroup)}</span> · ` : '';
            return `
                <div style="border-bottom: 1px solid var(--border-color); padding: 10px 4px; cursor: pointer; min-height: 52px; display: flex; align-items: center; justify-content: space-between;"
                     onclick="app.handleExercisePicked('${ex.id}', ${isActiveSession})">
                    <div style="min-width: 0; padding-right: 8px;">
                        <div style="font-weight: 600; font-size: 15px; color: var(--text-primary);">${this.escapeHtml(store.getExerciseShortName(ex))}</div>
                        <div style="font-size: 12px; color: var(--text-secondary); margin-top: 1px;">${groupHtml}${this.escapeHtml(ex.equipment || 'Bodyweight')}</div>
                    </div>
                    <span style="color: var(--primary-color); font-size: 18px; font-weight: 700; flex-shrink: 0;">+</span>
                </div>
            `;
        };

        const createBtnLabel = rawQuery ? `+ Create "${this.escapeHtml(rawQuery)}"` : '+ Create new exercise';
        const createBtnHtml = `
            <div style="padding: 16px 0 8px 0;">
                <button class="btn btn-secondary" style="width: 100%;" onclick="app.showAddExerciseModal(true, ${isActiveSession}, '${this.escapeHtml(rawQuery).replace(/'/g, "\\'")}')">${createBtnLabel}</button>
            </div>
        `;

        if (finalExercises.length === 0) {
            listEl.innerHTML = `
                <div class="text-center text-secondary" style="padding: 28px 12px;">
                    <p style="margin-bottom: 12px;">No exercises match your search.</p>
                    ${createBtnHtml}
                </div>
            `;
            return;
        }

        let html = '';
        if (!searchText && filterCount === 0) {
            const recents = this.getRecentExercisesForPicker(exercises, 8);
            if (recents.length > 0) {
                html += `<div style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: var(--text-secondary); padding: 6px 4px 4px 4px;">Recent</div>`;
                recents.forEach(ex => { html += renderRow(ex); });
            }
            html += `<div style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: var(--text-secondary); padding: ${recents.length > 0 ? '14px' : '6px'} 4px 4px 4px;">All Exercises (A–Z)</div>`;
        }

        finalExercises.forEach(ex => {
            html += renderRow(ex);
        });
        html += createBtnHtml;

        listEl.innerHTML = html;
    },

    handleExercisePicked: function (exId, isActiveSession) {
        if (isActiveSession) {
            this.showAddExerciseToSessionModal(exId);
        } else {
            this.addExerciseToActiveWorkout(exId);
        }
    },

    addExerciseToActiveWorkout: function (exId) {
        if (this.state.activeRoutineId === '__unique__') {
            this.state.uniqueWorkout.exercises.push({ id: exId, targetSets: 3 });
        } else {
            store.addExerciseToWorkout(this.state.activeRoutineId, this.state.activeWorkoutId, exId);
        }
        closeModal();
        const workout = this.getCurrentPlanWorkout();
        if (workout) this.renderWorkoutPlan(workout);
    },

    showAddExerciseToSessionModal: function (exId) {
        if (!this.activeLog) return;
        const exDef = store.getExercises().find(e => e.id === exId);
        const exName = exDef ? store.getExerciseShortName(exDef) : 'Exercise';

        if (this.activeLog.routine_id === '__unique__') {
            this.confirmAddExerciseToActiveSession(exId, false);
            return;
        }

        const routine = store.getRoutines().find(r => r.id === this.activeLog.routine_id);
        const workout = routine && routine.workouts ? routine.workouts.find(w => w.id === this.activeLog.workout_id) : null;
        if (!workout) {
            this.confirmAddExerciseToActiveSession(exId, false);
            return;
        }

        const modal = document.getElementById('modal-overlay');
        modal.classList.remove('modal-fullscreen');
        const content = document.getElementById('modal-content');
        content.innerHTML = `
            <h2 style="font-size: 18px; margin-bottom: 8px;">Add Exercise</h2>
            <p class="text-secondary" style="font-size:14px; margin-bottom:20px;">Add <strong>${this.escapeHtml(exName)}</strong> to this session only, or permanently to <strong>${this.escapeHtml(workout.name)}</strong>?</p>
            <div class="flex-col" style="gap: 10px;">
                <button class="btn btn-primary" style="width:100%;" onclick="app.confirmAddExerciseToActiveSession('${exId}', false)">This Session Only</button>
                <button class="btn btn-secondary" style="width:100%;" onclick="app.confirmAddExerciseToActiveSession('${exId}', true)">Add Permanently to Plan</button>
                <button class="btn" style="width:100%;" onclick="closeModal()">Cancel</button>
            </div>
        `;
        modal.classList.remove('hidden');
    },

    confirmAddExerciseToActiveSession: function (exId, addPermanently = false) {
        if (!this.activeLog) {
            closeModal();
            return;
        }
        const exDef = store.getExercises().find(e => e.id === exId);
        const exType = exDef ? exDef.type : 'weight_reps';
        const lastLog = store.getLastLogForExercise(exId);
        const targetSets = 3;
        const sets = [];

        for (let i = 0; i < targetSets; i++) {
            const nextSet = { weight: '', reps: '', completed: false };
            const refSet = (lastLog && lastLog.sets[i]) ? lastLog.sets[i] : (lastLog && lastLog.sets[0] ? lastLog.sets[0] : null);
            if (refSet) {
                if (refSet.weight !== undefined && refSet.weight !== '') nextSet.placeholderWeight = refSet.weight;
                if (refSet.reps !== undefined && refSet.reps !== '') nextSet.placeholderReps = refSet.reps;
                if (refSet.distance) nextSet.placeholderDistance = refSet.distance;
                if (refSet.unit) nextSet.unit = refSet.unit;
            }
            if (exType === 'weight_distance' || exType === 'distance') {
                nextSet.distance = '';
                nextSet.unit = nextSet.unit || 'feet';
            }
            sets.push(nextSet);
        }

        this.activeLog.exercises.push({
            exercise_id: exId,
            name: exDef ? store.getExerciseDisplayName(exDef) : 'Exercise',
            sets
        });

        if (addPermanently && this.activeLog.routine_id !== '__unique__') {
            store.addExerciseToWorkout(this.activeLog.routine_id, this.activeLog.workout_id, exId);
        }

        store.saveActiveSession(this.activeLog);
        closeModal();
        this.renderActiveSession();
    },

    // --- Active Workout Engine, Rest Timer & Finish Flow (Fixes 1, 2, 3, 8-17) ---

    activeLog: null,
    activeTimerInterval: null,
    restTimerInterval: null,

    startWorkoutSession: function (forceStart = false) {
        let routine, workout;
        if (this.state.activeRoutineId === '__unique__') {
            routine = { id: '__unique__', name: 'Unique Session' };
            workout = this.state.uniqueWorkout || { id: 'unique_session', name: 'Freestyle workout', exercises: [], notes: '' };
        } else {
            routine = store.getRoutines().find(r => r.id === this.state.activeRoutineId);
            workout = routine ? routine.workouts.find(w => w.id === this.state.activeWorkoutId) : null;
        }
        if (!workout) return;

        // Guard if an active workout is already running (Fix 3)
        if (this.activeLog && !forceStart) {
            const isSame = this.activeLog.routine_id !== '__unique__' &&
                           this.activeLog.routine_id === routine.id &&
                           this.activeLog.workout_id === workout.id;
            if (isSame) {
                this.navigateTo('active-workout');
                return;
            }
            this.showActiveWorkoutConflictModal(routine.id, workout.id, workout.name);
            return;
        }

        this.state.expandedCompletedCards = {};
        this.activeLog = {
            routine_id: routine.id,
            routine_name: routine.name,
            workout_id: workout.id,
            name: workout.name,
            start_time: new Date().toISOString(),
            exercises: (workout.exercises || []).map(exItem => {
                const exId = typeof exItem === 'string' ? exItem : exItem.id;
                const targetSets = typeof exItem === 'string' ? 3 : (exItem.targetSets || 3);
                const exDef = store.getExercises().find(e => e.id === exId);
                const exType = exDef ? exDef.type : 'weight_reps';
                const lastLog = store.getLastLogForExercise(exId);

                const sets = [];
                for (let i = 0; i < targetSets; i++) {
                    const nextSet = { weight: '', reps: '', completed: false };
                    const refSet = (lastLog && lastLog.sets[i]) ? lastLog.sets[i] : (lastLog && lastLog.sets[0] ? lastLog.sets[0] : null);
                    if (refSet) {
                        if (refSet.weight !== undefined && refSet.weight !== '') nextSet.placeholderWeight = refSet.weight;
                        if (refSet.reps !== undefined && refSet.reps !== '') nextSet.placeholderReps = refSet.reps;
                        if (refSet.distance) nextSet.placeholderDistance = refSet.distance;
                        if (refSet.unit) nextSet.unit = refSet.unit;
                    }
                    if (exType === 'weight_distance' || exType === 'distance') {
                        nextSet.distance = '';
                        nextSet.unit = nextSet.unit || 'feet';
                    }
                    sets.push(nextSet);
                }

                const entry = {
                    exercise_id: exId,
                    name: exDef ? store.getExerciseDisplayName(exDef) : ((typeof exItem === 'object' && exItem.name) ? exItem.name : 'Archived Exercise'),
                    sets
                };
                if (typeof exItem === 'object' && exItem) {
                    if (exItem.note) entry.note = exItem.note;
                    if (exItem.supersetGroup) entry.supersetGroup = exItem.supersetGroup;
                    if (exItem.restSeconds !== undefined) entry.restSeconds = exItem.restSeconds;
                }
                return entry;
            }),
            notes: workout.notes || ''
        };

        this.startTimer();
        store.saveActiveSession(this.activeLog);
        this.renderActiveSession();
        this.navigateTo('active-workout');
    },

    showActiveWorkoutConflictModal: function (targetRoutineId, targetWorkoutId, targetWorkoutName) {
        const modal = document.getElementById('modal-overlay');
        modal.classList.remove('modal-fullscreen');
        const content = document.getElementById('modal-content');
        content.innerHTML = `
            <h2 style="font-size: 18px; margin-bottom: 8px;">Workout in Progress</h2>
            <p class="text-secondary" style="font-size: 14px; margin-bottom: 20px;">
                You are currently doing <strong>${this.escapeHtml(this.activeLog.name)}</strong>. What would you like to do before starting <strong>${this.escapeHtml(targetWorkoutName)}</strong>?
            </p>
            <div class="flex-col" style="gap: 10px;">
                <button class="btn btn-primary" onclick="closeModal(); app.navigateTo('active-workout')">Resume current workout</button>
                <button class="btn btn-secondary" onclick="closeModal(); app.navigateTo('active-workout'); app.showFinishWorkoutSummary()">Finish current workout</button>
                <button class="btn btn-danger" onclick="app.discardAndStartNewWorkout('${targetRoutineId}', '${targetWorkoutId}')">Discard &amp; start new</button>
                <button class="btn" onclick="closeModal()">Cancel</button>
            </div>
        `;
        modal.classList.remove('hidden');
    },

    discardAndStartNewWorkout: async function (targetRoutineId, targetWorkoutId) {
        const ok = await this.confirmDialog({
            title: 'Discard current workout?',
            message: `Discard "${this.activeLog ? this.activeLog.name : 'current workout'}" without saving and start the new session?`,
            confirmLabel: 'Discard & start',
            danger: true
        });
        if (!ok) return;
        closeModal();
        this.clearSessionState();
        this.state.activeRoutineId = targetRoutineId;
        this.state.activeWorkoutId = targetWorkoutId;
        this.startWorkoutSession(true);
    },

    minimizeActiveWorkout: function () {
        const target = this.state.lastNonWorkoutView || 'dashboard';
        this.navigateTo(target);
    },

    formatElapsedFromStart: function (startIso) {
        const startMs = new Date(startIso).getTime();
        const diffSecs = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
        const hrs = Math.floor(diffSecs / 3600);
        const mins = Math.floor((diffSecs % 3600) / 60);
        const secs = diffSecs % 60;
        if (hrs > 0) {
            return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        }
        return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    },

    startTimer: function () {
        if (this.activeTimerInterval) clearInterval(this.activeTimerInterval);
        const tick = () => {
            if (!this.activeLog) return;
            const timeStr = this.formatElapsedFromStart(this.activeLog.start_time);
            const timerEl = document.getElementById('active-timer');
            if (timerEl) timerEl.innerText = timeStr;
            const pillTimerEl = document.getElementById('session-pill-timer');
            if (pillTimerEl) pillTimerEl.innerText = `Elapsed ${timeStr}`;
        };
        tick();
        this.activeTimerInterval = setInterval(tick, 1000);
        this.syncRestTimerLoop();
    },

    // --- Rest Timer (Fix 13) ---

    startRestTimer: function (seconds) {
        if (!this.activeLog || !seconds || seconds <= 0) return;
        this.activeLog.restDuration = seconds;
        this.activeLog.restEndsAt = Date.now() + (seconds * 1000);
        store.saveActiveSession(this.activeLog);
        this.syncRestTimerLoop();
    },

    adjustRestTimer: function (deltaSeconds) {
        if (!this.activeLog || !this.activeLog.restEndsAt) return;
        const newEnd = this.activeLog.restEndsAt + (deltaSeconds * 1000);
        if (newEnd <= Date.now()) {
            this.skipRestTimer();
            return;
        }
        this.activeLog.restEndsAt = newEnd;
        store.saveActiveSession(this.activeLog);
        this.updateRestTimerDisplay();
    },

    skipRestTimer: function () {
        if (this.activeLog) {
            delete this.activeLog.restEndsAt;
            delete this.activeLog.restDuration;
            store.saveActiveSession(this.activeLog);
        }
        if (this.restTimerInterval) {
            clearInterval(this.restTimerInterval);
            this.restTimerInterval = null;
        }
        const bar = document.getElementById('rest-timer-bar');
        if (bar) {
            bar.classList.remove('rest-flash');
            bar.classList.add('hidden');
        }
    },

    syncRestTimerLoop: function () {
        if (this.restTimerInterval) {
            clearInterval(this.restTimerInterval);
            this.restTimerInterval = null;
        }
        if (!this.activeLog || !this.activeLog.restEndsAt) {
            const bar = document.getElementById('rest-timer-bar');
            if (bar) bar.classList.add('hidden');
            return;
        }
        this.updateRestTimerDisplay();
        this.restTimerInterval = setInterval(() => this.updateRestTimerDisplay(), 250);
    },

    updateRestTimerDisplay: function () {
        const bar = document.getElementById('rest-timer-bar');
        const countdownEl = document.getElementById('rest-timer-countdown');
        if (!bar || !countdownEl || !this.activeLog || !this.activeLog.restEndsAt) {
            if (bar && !bar.classList.contains('rest-flash')) bar.classList.add('hidden');
            return;
        }

        const remainingMs = this.activeLog.restEndsAt - Date.now();
        if (remainingMs <= 0) {
            delete this.activeLog.restEndsAt;
            delete this.activeLog.restDuration;
            store.saveActiveSession(this.activeLog);
            if (this.restTimerInterval) {
                clearInterval(this.restTimerInterval);
                this.restTimerInterval = null;
            }
            if (navigator.vibrate) {
                try { navigator.vibrate(200); } catch (_) {}
            }
            countdownEl.textContent = 'Done!';
            bar.classList.remove('hidden');
            bar.classList.add('rest-flash');
            setTimeout(() => {
                bar.classList.remove('rest-flash');
                if (!this.activeLog || !this.activeLog.restEndsAt) {
                    bar.classList.add('hidden');
                }
            }, 1600);
            return;
        }

        const totalSecs = Math.ceil(remainingMs / 1000);
        const mins = Math.floor(totalSecs / 60);
        const secs = totalSecs % 60;
        countdownEl.textContent = `${mins}:${String(secs).padStart(2, '0')}`;
        bar.classList.remove('hidden');
    },

    dismissRecordHint: function () {
        if (!store.data.userSettings) store.data.userSettings = {};
        store.data.userSettings.hintRecordDismissed = true;
        store.save();
        const hintEl = document.getElementById('active-record-hint');
        if (hintEl) hintEl.classList.add('hidden');
    },

    toggleActiveNotesExpand: function () {
        if (!this.activeLog) return;
        const key = `active_${this.activeLog.workout_id || 'session'}`;
        this.state.expandedNotes[key] = !this.state.expandedNotes[key];
        this.renderActiveSession();
    },

    toggleCompletedCardExpand: function (cardKey) {
        const current = this.state.expandedCompletedCards[cardKey];
        this.state.expandedCompletedCards[cardKey] = !current;
        this.renderActiveSession();
    },

    getBestLastAndPBLine: function (exLog, exDef, exType) {
        const parts = [];
        const lastLog = store.getLastLogForExercise(exLog.exercise_id);
        const isUni = (exDef && exDef.split === 'unilateral') || /unilateral/i.test(exLog.name || '');

        if (lastLog && Array.isArray(lastLog.sets) && lastLog.sets.length > 0) {
            const isNonEmpty = (v) => v !== undefined && v !== null && String(v).trim() !== '';
            const toNum = (v) => {
                const n = parseFloat(v);
                return Number.isFinite(n) ? n : -Infinity;
            };

            let validSets = lastLog.sets.filter(s => s && s.completed);
            if (exType === 'weight_reps') validSets = validSets.filter(s => isNonEmpty(s.weight) || isNonEmpty(s.reps));
            else if (exType === 'reps_only') validSets = validSets.filter(s => isNonEmpty(s.reps));
            else if (exType === 'duration') validSets = validSets.filter(s => isNonEmpty(s.duration) || isNonEmpty(s.reps));
            else if (exType === 'laps') validSets = validSets.filter(s => isNonEmpty(s.laps) || isNonEmpty(s.reps));
            else if (exType === 'distance') validSets = validSets.filter(s => isNonEmpty(s.distance) || isNonEmpty(s.reps));
            else if (exType === 'weight_distance') validSets = validSets.filter(s => isNonEmpty(s.weight) || isNonEmpty(s.distance));
            else if (exType === 'weight_duration') validSets = validSets.filter(s => isNonEmpty(s.weight) || isNonEmpty(s.duration) || isNonEmpty(s.reps));

            let bestSet = null;
            if (validSets.length > 0) {
                if (exType === 'reps_only') {
                    bestSet = validSets.reduce((prev, curr) =>
                        (store.parseReps(curr.reps, isUni).oneRMReps || 0) > (store.parseReps(prev.reps, isUni).oneRMReps || 0) ? curr : prev
                    , validSets[0]);
                } else if (exType === 'laps') {
                    bestSet = validSets.reduce((prev, curr) => toNum(curr.laps ?? curr.reps) > toNum(prev.laps ?? prev.reps) ? curr : prev, validSets[0]);
                } else if (exType === 'distance') {
                    bestSet = validSets.reduce((prev, curr) => toNum(curr.distance ?? curr.reps) > toNum(prev.distance ?? prev.reps) ? curr : prev, validSets[0]);
                } else if (exType === 'duration') {
                    bestSet = validSets[validSets.length - 1];
                } else {
                    bestSet = validSets.reduce((prev, curr) => {
                        const prevW = toNum(prev.weight);
                        const currW = toNum(curr.weight);
                        if (currW !== prevW) return currW > prevW ? curr : prev;
                        const prevR = store.parseReps(prev.reps, isUni).oneRMReps || 0;
                        const currR = store.parseReps(curr.reps, isUni).oneRMReps || 0;
                        return currR > prevR ? curr : prev;
                    }, validSets[0]);
                }
            }

            if (bestSet) {
                if (exType === 'duration') parts.push(`Last ${bestSet.duration || bestSet.reps || '00:00:00'}`);
                else if (exType === 'laps') parts.push(`Last ${bestSet.laps || bestSet.reps || 0} laps`);
                else if (exType === 'distance') parts.push(`Last ${bestSet.distance ? `${bestSet.distance} ${bestSet.unit || 'ft'}` : (bestSet.reps || '0')}`);
                else if (exType === 'weight_distance') parts.push(`Last ${bestSet.weight || 0}×${bestSet.distance || 0}${bestSet.unit || 'ft'}`);
                else if (exType === 'weight_duration') parts.push(`Last ${bestSet.weight || 0}×${bestSet.duration || bestSet.reps || '00:00:00'}`);
                else if (exType === 'reps_only') parts.push(`Last ${bestSet.reps || 0} reps`);
                else {
                    const wStr = bestSet.weight ? `${bestSet.weight}` : 'BW';
                    parts.push(`Last ${wStr}×${bestSet.reps}`);
                }
            }
        }

        if (exType === 'weight_reps') {
            const est1RM = store.getEstimated1RMForExercise(exLog.exercise_id, exLog.name);
            if (est1RM && est1RM.pb1RM !== null) parts.push(`PB ${est1RM.pb1RM}`);
            if (est1RM && est1RM.mostRecent1RM !== null) parts.push(`e1RM ${est1RM.mostRecent1RM}`);
        }

        return parts.join(' · ');
    },

    formatCompletedSetCompact: function (set, exType) {
        if (exType === 'reps_only') return `${set.reps || 0} reps`;
        if (exType === 'laps') return `${set.laps || set.reps || 0} laps`;
        if (exType === 'distance') return `${set.distance || 0} ${set.unit || 'ft'}`;
        if (exType === 'weight_distance') return `${set.weight || 0}×${set.distance || 0}${set.unit || 'ft'}`;
        if (exType === 'duration') return `${set.duration || set.reps || '00:00:00'}`;
        if (exType === 'weight_duration') return `${set.weight || 0}×${set.duration || set.reps || '00:00:00'}`;
        const w = (set.weight !== undefined && String(set.weight).trim() !== '') ? set.weight : 'BW';
        return `${w}×${set.reps}`;
    },

    handleSetInputKeydown: function (event) {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        const allInputs = Array.from(document.querySelectorAll('#active-exercise-list .set-nav-input'));
        const idx = allInputs.indexOf(event.target);
        if (idx >= 0 && idx < allInputs.length - 1) {
            allInputs[idx + 1].focus();
            if (typeof allInputs[idx + 1].select === 'function') allInputs[idx + 1].select();
        } else {
            event.target.blur();
        }
    },

    buildSetRowHTML: function (index, setIdx, set, exType, isUnilateral, rowLabel = null) {
        const pWeight = (set.placeholderWeight !== undefined && String(set.placeholderWeight).trim() !== '') ? set.placeholderWeight : '–';
        const pReps = (set.placeholderReps !== undefined && String(set.placeholderReps).trim() !== '') ? set.placeholderReps : (isUnilateral ? '10/10' : '–');
        const pDist = (set.placeholderDistance !== undefined && String(set.placeholderDistance).trim() !== '') ? set.placeholderDistance : '–';

        let inputsHTML = '';
        if (exType === 'reps_only') {
            const imode = isUnilateral ? 'text' : 'numeric';
            const pat = isUnilateral ? '' : 'pattern="[0-9]*"';
            inputsHTML = `
                <input type="text" inputmode="${imode}" ${pat} enterkeyhint="next"
                    id="active-reps-${index}-${setIdx}"
                    class="set-row-input set-nav-input" style="flex:1;"
                    value="${this.escapeHtml(set.reps || '')}" placeholder="${this.escapeHtml(pReps)}"
                    onkeydown="app.handleSetInputKeydown(event)"
                    oninput="app.updateSet(${index}, ${setIdx}, 'reps', this.value)">
            `;
        } else if (exType === 'laps') {
            inputsHTML = `
                <input type="text" inputmode="numeric" pattern="[0-9]*" enterkeyhint="next"
                    id="active-laps-${index}-${setIdx}"
                    class="set-row-input set-nav-input" style="flex:1;"
                    value="${this.escapeHtml(set.laps || '')}" placeholder="–"
                    onkeydown="app.handleSetInputKeydown(event)"
                    oninput="app.updateSet(${index}, ${setIdx}, 'laps', this.value)">
            `;
        } else if (exType === 'distance') {
            inputsHTML = `
                <input type="text" inputmode="decimal" pattern="[0-9]*[.,]?[0-9]*" enterkeyhint="next"
                    id="active-distance-${index}-${setIdx}"
                    class="set-row-input set-nav-input" style="flex:1;"
                    value="${this.escapeHtml(set.distance || '')}" placeholder="${this.escapeHtml(pDist)}"
                    onkeydown="app.handleSetInputKeydown(event)"
                    oninput="app.updateSet(${index}, ${setIdx}, 'distance', this.value)">
                <select id="active-unit-${index}-${setIdx}" onchange="app.updateSet(${index}, ${setIdx}, 'unit', this.value)" class="set-select-unit">
                    <option value="feet" ${set.unit === 'feet' || !set.unit ? 'selected' : ''}>ft</option>
                    <option value="yards" ${set.unit === 'yards' ? 'selected' : ''}>yd</option>
                    <option value="meters" ${set.unit === 'meters' ? 'selected' : ''}>m</option>
                    <option value="kilometers" ${set.unit === 'kilometers' ? 'selected' : ''}>km</option>
                    <option value="miles" ${set.unit === 'miles' ? 'selected' : ''}>mi</option>
                </select>
            `;
        } else if (exType === 'duration') {
            inputsHTML = `
                <div class="flex-row align-center" style="flex:1; gap:4px; justify-content: center;">
                    <input type="text" maxlength="2" inputmode="numeric" pattern="[0-9]*" enterkeyhint="next"
                        id="active-dur-hrs-${index}-${setIdx}" class="set-row-input set-nav-input" style="width:46px;"
                        value="${this.escapeHtml(set.duration_hrs || '')}" placeholder="00"
                        onkeydown="app.handleSetInputKeydown(event)"
                        oninput="app.updateDurationField(${index}, ${setIdx}, 'duration_hrs', this.value)">
                    <span>:</span>
                    <input type="text" maxlength="2" inputmode="numeric" pattern="[0-9]*" enterkeyhint="next"
                        id="active-dur-mins-${index}-${setIdx}" class="set-row-input set-nav-input" style="width:46px;"
                        value="${this.escapeHtml(set.duration_mins || '')}" placeholder="00"
                        onkeydown="app.handleSetInputKeydown(event)"
                        oninput="app.updateDurationField(${index}, ${setIdx}, 'duration_mins', this.value)">
                    <span>:</span>
                    <input type="text" maxlength="2" inputmode="numeric" pattern="[0-9]*" enterkeyhint="next"
                        id="active-dur-secs-${index}-${setIdx}" class="set-row-input set-nav-input" style="width:46px;"
                        value="${this.escapeHtml(set.duration_secs || '')}" placeholder="00"
                        onkeydown="app.handleSetInputKeydown(event)"
                        oninput="app.updateDurationField(${index}, ${setIdx}, 'duration_secs', this.value)">
                </div>
            `;
        } else if (exType === 'weight_distance') {
            inputsHTML = `
                <input type="text" inputmode="decimal" pattern="[0-9]*[.,]?[0-9]*" enterkeyhint="next"
                    id="active-weight-${index}-${setIdx}"
                    class="set-row-input set-nav-input set-input-weight"
                    value="${this.escapeHtml(set.weight || '')}" placeholder="${this.escapeHtml(pWeight)}"
                    onkeydown="app.handleSetInputKeydown(event)"
                    oninput="app.updateSet(${index}, ${setIdx}, 'weight', this.value)">
                <input type="text" inputmode="decimal" pattern="[0-9]*[.,]?[0-9]*" enterkeyhint="next"
                    id="active-distance-${index}-${setIdx}"
                    class="set-row-input set-nav-input set-input-dist"
                    value="${this.escapeHtml(set.distance || '')}" placeholder="${this.escapeHtml(pDist)}"
                    onkeydown="app.handleSetInputKeydown(event)"
                    oninput="app.updateSet(${index}, ${setIdx}, 'distance', this.value)">
                <select id="active-unit-${index}-${setIdx}" onchange="app.updateSet(${index}, ${setIdx}, 'unit', this.value)" class="set-select-unit">
                    <option value="feet" ${set.unit === 'feet' || !set.unit ? 'selected' : ''}>ft</option>
                    <option value="yards" ${set.unit === 'yards' ? 'selected' : ''}>yd</option>
                    <option value="meters" ${set.unit === 'meters' ? 'selected' : ''}>m</option>
                    <option value="kilometers" ${set.unit === 'kilometers' ? 'selected' : ''}>km</option>
                    <option value="miles" ${set.unit === 'miles' ? 'selected' : ''}>mi</option>
                </select>
            `;
        } else if (exType === 'weight_duration') {
            inputsHTML = `
                <input type="text" inputmode="decimal" pattern="[0-9]*[.,]?[0-9]*" enterkeyhint="next"
                    id="active-weight-${index}-${setIdx}"
                    class="set-row-input set-nav-input" style="width:68px;"
                    value="${this.escapeHtml(set.weight || '')}" placeholder="${this.escapeHtml(pWeight)}"
                    onkeydown="app.handleSetInputKeydown(event)"
                    oninput="app.updateSet(${index}, ${setIdx}, 'weight', this.value)">
                <div class="flex-row align-center" style="flex:1; gap:3px; justify-content: center;">
                    <input type="text" maxlength="2" inputmode="numeric" pattern="[0-9]*" enterkeyhint="next"
                        id="active-dur-hrs-${index}-${setIdx}" class="set-row-input set-nav-input" style="width:42px;"
                        value="${this.escapeHtml(set.duration_hrs || '')}" placeholder="00"
                        onkeydown="app.handleSetInputKeydown(event)"
                        oninput="app.updateDurationField(${index}, ${setIdx}, 'duration_hrs', this.value)">
                    <span>:</span>
                    <input type="text" maxlength="2" inputmode="numeric" pattern="[0-9]*" enterkeyhint="next"
                        id="active-dur-mins-${index}-${setIdx}" class="set-row-input set-nav-input" style="width:42px;"
                        value="${this.escapeHtml(set.duration_mins || '')}" placeholder="00"
                        onkeydown="app.handleSetInputKeydown(event)"
                        oninput="app.updateDurationField(${index}, ${setIdx}, 'duration_mins', this.value)">
                    <span>:</span>
                    <input type="text" maxlength="2" inputmode="numeric" pattern="[0-9]*" enterkeyhint="next"
                        id="active-dur-secs-${index}-${setIdx}" class="set-row-input set-nav-input" style="width:42px;"
                        value="${this.escapeHtml(set.duration_secs || '')}" placeholder="00"
                        onkeydown="app.handleSetInputKeydown(event)"
                        oninput="app.updateDurationField(${index}, ${setIdx}, 'duration_secs', this.value)">
                </div>
            `;
        } else {
            const imode = isUnilateral ? 'text' : 'numeric';
            const pat = isUnilateral ? '' : 'pattern="[0-9]*"';
            inputsHTML = `
                <input type="text" inputmode="decimal" pattern="[0-9]*[.,]?[0-9]*" enterkeyhint="next"
                    id="active-weight-${index}-${setIdx}"
                    class="set-row-input set-nav-input" style="flex:1;"
                    value="${this.escapeHtml(set.weight || '')}" placeholder="${this.escapeHtml(pWeight)}"
                    onkeydown="app.handleSetInputKeydown(event)"
                    oninput="app.updateSet(${index}, ${setIdx}, 'weight', this.value)">
                <input type="text" inputmode="${imode}" ${pat} enterkeyhint="next"
                    id="active-reps-${index}-${setIdx}"
                    class="set-row-input set-nav-input" style="flex:1;"
                    value="${this.escapeHtml(set.reps || '')}" placeholder="${this.escapeHtml(pReps)}"
                    onkeydown="app.handleSetInputKeydown(event)"
                    oninput="app.updateSet(${index}, ${setIdx}, 'reps', this.value)">
            `;
        }

        const displayNum = rowLabel || String(setIdx + 1);
        const numWidth = rowLabel ? '38px' : '26px';

        return `
            <div class="set-row ${set.completed ? 'completed' : ''}">
                <div style="width:${numWidth}; font-size: 13px; font-weight: 700; text-align: center; color: var(--text-secondary); flex-shrink: 0;">${this.escapeHtml(displayNum)}</div>
                ${inputsHTML}
                <button type="button" class="set-check-btn ${set.completed ? 'completed' : ''}"
                    aria-label="Mark set ${setIdx + 1} done"
                    aria-pressed="${!!set.completed}"
                    onclick="app.toggleSetComplete(${index}, ${setIdx})">✓</button>
            </div>
        `;
    },

    buildColumnHeadersHTML: function (exType, isUnilateral) {
        const repsHeader = isUnilateral ? 'Reps (ea)' : 'Reps';
        let cols = '';
        if (exType === 'reps_only') {
            cols = `<div style="width:26px; text-align:center;">#</div><div style="flex:1; text-align:center;">${repsHeader}</div><div style="width:44px;"></div>`;
        } else if (exType === 'laps') {
            cols = `<div style="width:26px; text-align:center;">#</div><div style="flex:1; text-align:center;">Laps</div><div style="width:44px;"></div>`;
        } else if (exType === 'distance') {
            cols = `<div style="width:26px; text-align:center;">#</div><div style="flex:1; text-align:center;">Distance</div><div style="width:66px; text-align:center;">Unit</div><div style="width:44px;"></div>`;
        } else if (exType === 'weight_distance') {
            cols = `<div style="width:26px; text-align:center;">#</div><div style="flex:1; text-align:center;">lbs</div><div style="flex:1; text-align:center;">Dist</div><div style="width:66px; text-align:center;">Unit</div><div style="width:44px;"></div>`;
        } else if (exType === 'duration') {
            cols = `<div style="width:26px; text-align:center;">#</div><div style="flex:1; text-align:center;">hh : mm : ss</div><div style="width:44px;"></div>`;
        } else if (exType === 'weight_duration') {
            cols = `<div style="width:26px; text-align:center;">#</div><div style="width:68px; text-align:center;">lbs</div><div style="flex:1; text-align:center;">hh : mm : ss</div><div style="width:44px;"></div>`;
        } else {
            cols = `<div style="width:26px; text-align:center;">#</div><div style="flex:1; text-align:center;">lbs</div><div style="flex:1; text-align:center;">${repsHeader}</div><div style="width:44px;"></div>`;
        }
        return `<div class="flex-row text-secondary" style="font-size: 11px; font-weight: 600; padding: 0 6px; margin-bottom: 4px; gap: 6px;">${cols}</div>`;
    },

    renderActiveSession: function () {
        if (!this.activeLog) return;

        const titleEl = document.getElementById('active-workout-title');
        if (titleEl) titleEl.innerText = this.activeLog.name;

        // Progress counter in sticky header (Fix 12)
        let completedTotal = 0;
        let plannedTotal = 0;
        (this.activeLog.exercises || []).forEach(ex => {
            (ex.sets || []).forEach(s => {
                plannedTotal++;
                if (s && s.completed) completedTotal++;
            });
        });
        const progressEl = document.getElementById('active-sets-progress');
        if (progressEl) progressEl.textContent = `${completedTotal} of ${plannedTotal} sets`;

        // One-time Record hint (Fix 15)
        const hintEl = document.getElementById('active-record-hint');
        if (hintEl) {
            const dismissed = !!(store.data.userSettings && store.data.userSettings.hintRecordDismissed);
            hintEl.classList.toggle('hidden', dismissed || (this.activeLog.exercises || []).length === 0);
        }

        // Collapsible workout notes (Fix 8)
        const notesContainer = document.getElementById('active-workout-notes');
        if (notesContainer && this.activeLog.notes) {
            const expandKey = `active_${this.activeLog.workout_id || 'session'}`;
            const isExpanded = !!this.state.expandedNotes[expandKey];
            const formattedNotes = this.linkify(this.escapeHtml(this.activeLog.notes));
            notesContainer.style.display = 'block';
            notesContainer.innerHTML = `
                <div class="plan-notes-bar" onclick="app.toggleActiveNotesExpand()">
                    <div class="flex-row justify-between align-center" style="margin-bottom: 2px;">
                        <span style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.4px; color: var(--primary-color);">Plan</span>
                        <span class="text-secondary" style="font-size: 14px;">${isExpanded ? '▴' : '▾'}</span>
                    </div>
                    <div class="plan-notes-preview ${isExpanded ? '' : 'collapsed'}">${formattedNotes}</div>
                </div>
            `;
        } else if (notesContainer) {
            notesContainer.style.display = 'none';
            notesContainer.innerHTML = '';
        }

        const listEl = document.getElementById('active-exercise-list');
        if (!listEl) return;
        listEl.innerHTML = '';

        const allExercises = store.getExercises();
        const units = this.buildExerciseRenderUnits(this.activeLog.exercises);

        units.forEach((unit, unitIdx) => {
            if (!unit.isSuperset) {
                const { item: exLog, index } = unit.members[0];
                const exDef = allExercises.find(e => e.id === exLog.exercise_id);
                const exType = exDef ? exDef.type : 'weight_reps';
                const isUnilateral = (exDef && exDef.split === 'unilateral') || /unilateral/i.test(exLog.name || '');
                const shortName = this.formatShortExerciseName(exLog.exercise_id, exLog.name);

                const doneCount = (exLog.sets || []).filter(s => s && s.completed).length;
                const totalCount = (exLog.sets || []).length;
                const allDone = totalCount > 0 && doneCount === totalCount;
                const cardKey = `ex_${index}_${exLog.exercise_id}`;
                const isCollapsed = allDone && !this.state.expandedCompletedCards[cardKey];

                const card = document.createElement('div');
                card.className = 'card session-ex-card draggable-unit';
                card.dataset.unitIndex = unitIdx;
                card.dataset.indices = String(index);

                if (isCollapsed) {
                    const summaryStr = exLog.sets.map(s => this.formatCompletedSetCompact(s, exType)).join(', ');
                    card.style.cursor = 'pointer';
                    card.onclick = (e) => {
                        if (e.target.closest('button') || e.target.closest('.drag-handle')) return;
                        this.toggleCompletedCardExpand(cardKey);
                    };
                    card.innerHTML = `
                        <div class="flex-row align-center justify-between" style="gap: 4px;">
                            <div class="flex-row align-center" style="flex:1; min-width:0; gap: 2px;">
                                <div class="drag-handle" aria-label="Drag exercise">≡</div>
                                <div style="flex:1; min-width:0;">
                                    <div style="font-weight:700; font-size:17px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${this.escapeHtml(shortName)}</div>
                                    <div class="text-secondary" style="font-size:12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${this.escapeHtml(summaryStr)}</div>
                                </div>
                            </div>
                            <span class="progress-chip done">${doneCount}/${totalCount} ✓</span>
                            <button class="row-more-btn" aria-label="Exercise options" onclick="event.stopPropagation(); app.showActiveExerciseActions(${index})">⋯</button>
                        </div>
                    `;
                } else {
                    const subLine = this.getBestLastAndPBLine(exLog, exDef, exType);
                    let html = `
                        <div class="flex-row align-center justify-between" style="gap: 4px; margin-bottom: 8px;" ${allDone ? `onclick="if(!event.target.closest('button')&&!event.target.closest('.drag-handle')) app.toggleCompletedCardExpand('${cardKey}')"` : ''}>
                            <div class="flex-row align-center" style="flex:1; min-width:0; gap: 2px;">
                                <div class="drag-handle" aria-label="Drag exercise">≡</div>
                                <div style="flex:1; min-width:0;">
                                    <div style="font-weight:700; font-size:17px; line-height: 1.25;">${this.escapeHtml(shortName)}</div>
                                    ${exLog.note ? `<div class="text-secondary" style="font-size:12px; margin-top: 1px;">${this.escapeHtml(exLog.note)}</div>` : ''}
                                    ${subLine ? `<div class="text-secondary" style="font-size:12px; margin-top: 1px;">${this.escapeHtml(subLine)}</div>` : ''}
                                </div>
                            </div>
                            <span class="progress-chip ${allDone ? 'done' : ''}">${doneCount}/${totalCount}</span>
                            <button class="row-more-btn" aria-label="Exercise options" onclick="event.stopPropagation(); app.showActiveExerciseActions(${index})">⋯</button>
                        </div>
                    `;

                    html += this.buildColumnHeadersHTML(exType, isUnilateral);
                    exLog.sets.forEach((set, setIdx) => {
                        html += this.buildSetRowHTML(index, setIdx, set, exType, isUnilateral);
                    });
                    html += `
                        <div style="margin-top: 6px;">
                            <button type="button" class="btn btn-sm" style="width: 100%; background: transparent; border: 1px dashed var(--border-color); color: var(--text-secondary); font-size: 13px;" onclick="app.addSetToExercise(${index})">+ Add set</button>
                        </div>
                    `;
                    card.innerHTML = html;
                }

                this.attachTouchReorder(card, listEl, 'active');
                listEl.appendChild(card);
            } else {
                // Superset card (Fix 10): rendered as ONE card with interleaved sets!
                const cardKey = `ss_${unit.supersetGroup}_${unit.indices.join('_')}`;
                let ssDone = 0;
                let ssTotal = 0;
                unit.members.forEach(m => {
                    (m.item.sets || []).forEach(s => {
                        ssTotal++;
                        if (s && s.completed) ssDone++;
                    });
                });
                const ssAllDone = ssTotal > 0 && ssDone === ssTotal;
                const isCollapsed = ssAllDone && !this.state.expandedCompletedCards[cardKey];

                const card = document.createElement('div');
                card.className = 'card session-ex-card superset-card draggable-unit';
                card.dataset.unitIndex = unitIdx;
                card.dataset.indices = unit.indices.join(',');

                if (isCollapsed) {
                    const titles = unit.members.map(m => `${m.label} ${this.formatShortExerciseName(m.item.exercise_id, m.item.name)}`).join(' · ');
                    card.style.cursor = 'pointer';
                    card.onclick = (e) => {
                        if (e.target.closest('button') || e.target.closest('.drag-handle')) return;
                        this.toggleCompletedCardExpand(cardKey);
                    };
                    card.innerHTML = `
                        <div class="flex-row align-center justify-between" style="gap: 4px;">
                            <div class="flex-row align-center" style="flex: 1; min-width: 0; gap: 2px;">
                                <div class="drag-handle" aria-label="Drag superset">≡</div>
                                <div style="flex: 1; min-width: 0;">
                                    <div style="font-size: 12px; font-weight: 700; color: var(--primary-color); text-transform: uppercase;">Superset ${unit.letter}</div>
                                    <div style="font-weight: 600; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${this.escapeHtml(titles)}</div>
                                </div>
                            </div>
                            <span class="progress-chip done">${ssDone}/${ssTotal} ✓</span>
                        </div>
                    `;
                } else {
                    let html = `
                        <div class="flex-row align-center justify-between" style="margin-bottom: 6px;">
                            <div class="flex-row align-center" style="gap: 2px;">
                                <div class="drag-handle" aria-label="Drag superset">≡</div>
                                <span style="font-size: 12px; font-weight: 800; color: var(--primary-color); text-transform: uppercase; letter-spacing: 0.5px;">Superset ${unit.letter}</span>
                            </div>
                            <span class="progress-chip ${ssAllDone ? 'done' : ''}">${ssDone}/${ssTotal}</span>
                        </div>
                    `;

                    // Compact header per exercise in superset
                    const memberMeta = unit.members.map(m => {
                        const exDef = allExercises.find(e => e.id === m.item.exercise_id);
                        const exType = exDef ? exDef.type : 'weight_reps';
                        const isUni = (exDef && exDef.split === 'unilateral') || /unilateral/i.test(m.item.name || '');
                        const shortName = this.formatShortExerciseName(m.item.exercise_id, m.item.name);
                        const subLine = this.getBestLastAndPBLine(m.item, exDef, exType);
                        return { ...m, exDef, exType, isUni, shortName, subLine };
                    });

                    memberMeta.forEach(mm => {
                        html += `
                            <div class="flex-row align-center justify-between" style="padding: 4px 0 4px 6px; border-bottom: 1px solid rgba(255,255,255,0.05);">
                                <div style="flex: 1; min-width: 0;">
                                    <div style="font-weight: 700; font-size: 15px;"><span class="superset-badge">${mm.label}</span>${this.escapeHtml(mm.shortName)}</div>
                                    ${mm.item.note ? `<div class="text-secondary" style="font-size: 12px;">${this.escapeHtml(mm.item.note)}</div>` : ''}
                                    ${mm.subLine ? `<div class="text-secondary" style="font-size: 12px;">${this.escapeHtml(mm.subLine)}</div>` : ''}
                                </div>
                                <button class="row-more-btn" aria-label="Exercise options" onclick="app.showActiveExerciseActions(${mm.index})">⋯</button>
                            </div>
                        `;
                    });

                    // Interleaved rounds
                    const maxSets = Math.max(0, ...memberMeta.map(mm => (mm.item.sets || []).length));
                    html += `<div style="margin-top: 8px;">`;
                    for (let r = 0; r < maxSets; r++) {
                        html += `<div style="font-size: 11px; font-weight: 700; color: var(--text-secondary); padding: 4px 6px 2px 6px;">Round ${r + 1}</div>`;
                        memberMeta.forEach(mm => {
                            const set = mm.item.sets[r];
                            if (!set) return;
                            html += this.buildSetRowHTML(mm.index, r, set, mm.exType, mm.isUni, mm.label);
                        });
                    }
                    html += `</div>`;

                    // Add set buttons per exercise
                    html += `<div class="flex-row" style="gap: 6px; margin-top: 8px; flex-wrap: wrap;">`;
                    memberMeta.forEach(mm => {
                        html += `<button type="button" class="btn btn-sm" style="flex: 1; background: transparent; border: 1px dashed var(--border-color); color: var(--text-secondary); font-size: 12px;" onclick="app.addSetToExercise(${mm.index})">+ Set (${mm.label})</button>`;
                    });
                    html += `</div>`;

                    card.innerHTML = html;
                }

                this.attachTouchReorder(card, listEl, 'active');
                listEl.appendChild(card);
            }
        });

        this.syncSessionPill();
    },

    showActiveExerciseActions: function (index) {
        if (!this.activeLog || !this.activeLog.exercises[index]) return;
        const exLog = this.activeLog.exercises[index];
        const shortName = this.formatShortExerciseName(exLog.exercise_id, exLog.name);
        const defaultSec = store.data.userSettings?.defaultRestSeconds ?? 90;
        const restMeta = exLog.restSeconds !== undefined
            ? (exLog.restSeconds === 0 ? 'Off' : `${exLog.restSeconds}s`)
            : `Default (${defaultSec}s)`;

        this.showActionSheet({
            title: shortName,
            actions: [
                {
                    label: exLog.note ? 'Edit exercise note' : 'Add exercise note',
                    meta: exLog.note ? 'Set' : '',
                    onClick: () => this.showExerciseNoteModal('active', index)
                },
                {
                    label: 'Rest timer',
                    meta: restMeta,
                    onClick: () => this.showExerciseRestConfigSheet('active', index)
                },
                {
                    label: 'Remove exercise',
                    danger: true,
                    onClick: () => this.removeExerciseFromActiveSession(index)
                }
            ]
        });
    },

    removeExerciseFromActiveSession: function (index) {
        if (!this.activeLog || !this.activeLog.exercises[index]) return;
        const exLog = this.activeLog.exercises[index];
        const shortName = this.formatShortExerciseName(exLog.exercise_id, exLog.name);

        let canRemovePermanently = false;
        if (this.activeLog.routine_id !== '__unique__') {
            const routine = store.getRoutines().find(r => r.id === this.activeLog.routine_id);
            const workout = routine && routine.workouts ? routine.workouts.find(w => w.id === this.activeLog.workout_id) : null;
            if (workout && Array.isArray(workout.exercises)) {
                canRemovePermanently = workout.exercises.some(e => (typeof e === 'string' ? e : e.id) === exLog.exercise_id);
            }
        }

        const modal = document.getElementById('modal-overlay');
        modal.classList.remove('modal-fullscreen');
        const content = document.getElementById('modal-content');

        const promptText = canRemovePermanently
            ? `Remove "${this.escapeHtml(shortName)}" from this session only, or permanently from your workout plan?`
            : `Remove "${this.escapeHtml(shortName)}" from this workout session?`;

        content.innerHTML = `
            <h2 style="font-size: 18px; margin-bottom: 8px;">Remove Exercise</h2>
            <p class="text-secondary" style="font-size:14px; margin-bottom:20px;">${promptText}</p>
            <div class="flex-col" style="gap: 10px;">
                <button class="btn ${canRemovePermanently ? 'btn-secondary' : 'btn-danger'}" style="width:100%;" onclick="app.confirmRemoveExerciseFromActiveSession(${index}, false)">Remove from Current Session</button>
                ${canRemovePermanently ? `<button class="btn btn-danger" style="width:100%;" onclick="app.confirmRemoveExerciseFromActiveSession(${index}, true)">Remove Permanently</button>` : ''}
                <button class="btn" style="width:100%;" onclick="closeModal()">Cancel</button>
            </div>
        `;
        modal.classList.remove('hidden');
    },

    confirmRemoveExerciseFromActiveSession: function (index, removePermanently = false) {
        if (!this.activeLog || !this.activeLog.exercises[index]) {
            closeModal();
            return;
        }
        const exLog = this.activeLog.exercises[index];

        if (removePermanently && this.activeLog.routine_id !== '__unique__') {
            const routine = store.getRoutines().find(r => r.id === this.activeLog.routine_id);
            const workout = routine ? routine.workouts.find(w => w.id === this.activeLog.workout_id) : null;
            if (workout && Array.isArray(workout.exercises)) {
                const templateIdx = workout.exercises.findIndex(e => (typeof e === 'string' ? e : e.id) === exLog.exercise_id);
                if (templateIdx >= 0) {
                    store.removeExerciseFromWorkout(this.activeLog.routine_id, this.activeLog.workout_id, templateIdx);
                }
            }
        }

        this.activeLog.exercises.splice(index, 1);
        store.saveActiveSession(this.activeLog);
        closeModal();
        this.renderActiveSession();
    },

    addSetToExercise: function (exIndex) {
        if (!this.activeLog || !this.activeLog.exercises[exIndex]) return;
        const exLog = this.activeLog.exercises[exIndex];
        const exDef = store.getExercises().find(e => e.id === exLog.exercise_id);
        const exType = exDef ? exDef.type : 'weight_reps';
        const currentSets = exLog.sets;
        const nextSet = { completed: false };

        if (exType === 'weight_reps') { nextSet.weight = ''; nextSet.reps = ''; }
        else if (exType === 'reps_only') { nextSet.reps = ''; }
        else if (exType === 'duration') { nextSet.duration = ''; nextSet.duration_hrs = ''; nextSet.duration_mins = ''; nextSet.duration_secs = ''; }
        else if (exType === 'laps') { nextSet.laps = ''; }
        else if (exType === 'distance') {
            nextSet.distance = '';
            nextSet.unit = (currentSets.length > 0 && currentSets[currentSets.length - 1].unit) || 'feet';
        } else if (exType === 'weight_distance') {
            nextSet.weight = '';
            nextSet.distance = '';
            nextSet.unit = (currentSets.length > 0 && currentSets[currentSets.length - 1].unit) || 'feet';
        } else if (exType === 'weight_duration') {
            nextSet.weight = '';
            nextSet.duration = '';
            nextSet.duration_hrs = '';
            nextSet.duration_mins = '';
            nextSet.duration_secs = '';
        }

        if (currentSets.length > 0) {
            const last = currentSets[currentSets.length - 1];
            if (last.weight || last.placeholderWeight) nextSet.placeholderWeight = last.weight || last.placeholderWeight;
            if (last.reps || last.placeholderReps) nextSet.placeholderReps = last.reps || last.placeholderReps;
            if (last.distance || last.placeholderDistance) nextSet.placeholderDistance = last.distance || last.placeholderDistance;
            if (last.unit) nextSet.unit = last.unit;
        } else {
            const lastLog = store.getLastLogForExercise(exLog.exercise_id);
            if (lastLog && lastLog.sets.length > 0) {
                nextSet.placeholderWeight = lastLog.sets[0].weight;
                nextSet.placeholderReps = lastLog.sets[0].reps;
                if (lastLog.sets[0].distance) nextSet.placeholderDistance = lastLog.sets[0].distance;
                if (lastLog.sets[0].unit) nextSet.unit = lastLog.sets[0].unit;
            }
        }

        exLog.sets.push(nextSet);
        store.saveActiveSession(this.activeLog);
        this.renderActiveSession();
    },

    updateSet: function (exIndex, setIndex, field, value) {
        if (!this.activeLog || !this.activeLog.exercises[exIndex]) return;
        const set = this.activeLog.exercises[exIndex].sets[setIndex];
        if (!set) return;
        let normalized = value;
        if (field === 'weight' || field === 'distance') {
            normalized = String(value ?? '').replace(/,/g, '.');
        }
        set[field] = normalized;
        store.saveActiveSession(this.activeLog);
    },

    updateDurationField: function (exIndex, setIdx, field, val) {
        if (!this.activeLog || !this.activeLog.exercises[exIndex]) return;
        let cleaned = String(val || '').replace(/\D/g, '').slice(0, 2);
        const num = parseInt(cleaned, 10);
        if (!isNaN(num)) {
            if (field === 'duration_hrs' && num > 99) cleaned = '99';
            else if ((field === 'duration_mins' || field === 'duration_secs') && num > 59) cleaned = '59';
        }
        const set = this.activeLog.exercises[exIndex].sets[setIdx];
        set[field] = cleaned;
        const hrs = String(set.duration_hrs || '').padStart(2, '0');
        const mins = String(set.duration_mins || '').padStart(2, '0');
        const secs = String(set.duration_secs || '').padStart(2, '0');
        set.duration = `${hrs}:${mins}:${secs}`;
        store.saveActiveSession(this.activeLog);
    },

    // Validate before completing a set; copy placeholders first; start rest timer on completion (Fixes 1, 10, 13)
    toggleSetComplete: function (exIndex, setIndex) {
        if (!this.activeLog || !this.activeLog.exercises[exIndex]) return;
        const exLog = this.activeLog.exercises[exIndex];
        const set = exLog.sets[setIndex];
        if (!set) return;

        const exDef = store.getExercises().find(e => e.id === exLog.exercise_id);
        const exType = exDef ? exDef.type : 'weight_reps';
        const isUnilateral = (exDef && exDef.split === 'unilateral') || /unilateral/i.test(exLog.name || '');
        const isBodyweight = !!(exDef && /^bodyweight$/i.test(exDef.equipment || ''));

        const isEmpty = (v) => v === undefined || v === null || String(v).trim() === '';

        if (!set.completed) {
            // 1. Copy placeholder values if blank
            if (exType === 'weight_reps') {
                if (isEmpty(set.weight) && !isEmpty(set.placeholderWeight)) set.weight = String(set.placeholderWeight);
                if (isEmpty(set.reps) && !isEmpty(set.placeholderReps)) set.reps = String(set.placeholderReps);
            } else if (exType === 'reps_only') {
                set.weight = '';
                if (isEmpty(set.reps) && !isEmpty(set.placeholderReps)) set.reps = String(set.placeholderReps);
            } else if (exType === 'laps') {
                if (isEmpty(set.laps) && !isEmpty(set.placeholderReps)) set.laps = String(set.placeholderReps);
            } else if (exType === 'distance') {
                if (isEmpty(set.distance) && !isEmpty(set.placeholderDistance)) set.distance = String(set.placeholderDistance);
                set.unit = set.unit || 'feet';
            } else if (exType === 'weight_distance') {
                if (isEmpty(set.weight) && !isEmpty(set.placeholderWeight)) set.weight = String(set.placeholderWeight);
                if (isEmpty(set.distance) && !isEmpty(set.placeholderDistance)) set.distance = String(set.placeholderDistance);
                set.unit = set.unit || 'feet';
            } else if (exType === 'weight_duration') {
                if (isEmpty(set.weight) && !isEmpty(set.placeholderWeight)) set.weight = String(set.placeholderWeight);
            }

            // 2. Validate meaningful value per exercise type (Fix 1)
            if (exType === 'weight_reps') {
                if (!isBodyweight && (isEmpty(set.weight) || isNaN(parseFloat(set.weight)))) {
                    this.flagInvalidInput(`active-weight-${exIndex}-${setIndex}`);
                    return;
                }
                const repInfo = store.parseReps(set.reps, isUnilateral);
                if (isEmpty(set.reps) || repInfo.volumeReps <= 0) {
                    this.flagInvalidInput(`active-reps-${exIndex}-${setIndex}`);
                    return;
                }
            } else if (exType === 'reps_only') {
                const repInfo = store.parseReps(set.reps, isUnilateral);
                if (isEmpty(set.reps) || repInfo.volumeReps <= 0) {
                    this.flagInvalidInput(`active-reps-${exIndex}-${setIndex}`);
                    return;
                }
            } else if (exType === 'laps') {
                const lapsVal = parseFloat(set.laps);
                if (isEmpty(set.laps) || isNaN(lapsVal) || lapsVal <= 0) {
                    this.flagInvalidInput(`active-laps-${exIndex}-${setIndex}`);
                    return;
                }
                set.reps = String(set.laps);
            } else if (exType === 'duration' || exType === 'weight_duration') {
                if (exType === 'weight_duration' && !isBodyweight && (isEmpty(set.weight) || isNaN(parseFloat(set.weight)))) {
                    this.flagInvalidInput(`active-weight-${exIndex}-${setIndex}`);
                    return;
                }
                const h = parseInt(set.duration_hrs || '0', 10) || 0;
                const m = parseInt(set.duration_mins || '0', 10) || 0;
                const s = parseInt(set.duration_secs || '0', 10) || 0;
                if (h * 3600 + m * 60 + s <= 0) {
                    this.flagInvalidInput(`active-dur-secs-${exIndex}-${setIndex}`);
                    return;
                }
                set.duration_hrs = String(h).padStart(2, '0');
                set.duration_mins = String(m).padStart(2, '0');
                set.duration_secs = String(s).padStart(2, '0');
                set.duration = `${set.duration_hrs}:${set.duration_mins}:${set.duration_secs}`;
                set.reps = set.duration;
            } else if (exType === 'distance' || exType === 'weight_distance') {
                if (exType === 'weight_distance' && !isBodyweight && (isEmpty(set.weight) || isNaN(parseFloat(set.weight)))) {
                    this.flagInvalidInput(`active-weight-${exIndex}-${setIndex}`);
                    return;
                }
                const distVal = parseFloat(set.distance);
                if (isEmpty(set.distance) || isNaN(distVal) || distVal <= 0) {
                    this.flagInvalidInput(`active-distance-${exIndex}-${setIndex}`);
                    return;
                }
                if (!set.unit) {
                    this.flagInvalidInput(`active-unit-${exIndex}-${setIndex}`);
                    return;
                }
                set.reps = `${set.distance} ${set.unit}`;
            }

            set.completed = true;

            // 3. Start rest timer (for supersets, only after all exercises in this round are completed)
            const units = this.buildExerciseRenderUnits(this.activeLog.exercises);
            const myUnit = units.find(u => u.indices.includes(exIndex));
            let shouldStartRest = true;
            let restSec = exLog.restSeconds !== undefined && exLog.restSeconds !== null
                ? exLog.restSeconds
                : (store.data.userSettings?.defaultRestSeconds ?? 90);

            if (myUnit && myUnit.isSuperset) {
                const roundCompleted = myUnit.members.every(m => {
                    const memberSet = m.item.sets[setIndex];
                    return !memberSet || memberSet.completed;
                });
                shouldStartRest = roundCompleted;
                const lastMember = myUnit.members[myUnit.members.length - 1].item;
                if (lastMember.restSeconds !== undefined && lastMember.restSeconds !== null) {
                    restSec = lastMember.restSeconds;
                }
            }

            if (shouldStartRest && restSec > 0) {
                this.startRestTimer(restSec);
            }
        } else {
            set.completed = false;
        }

        store.saveActiveSession(this.activeLog);
        this.renderActiveSession();
    },

    // Detect new PBs in activeLog compared against store.getPersonalBests() before saving (Fix 17)
    detectSessionNewPBs: function (log) {
        if (!log) return [];
        const existingPBs = store.getPersonalBests();
        const pbByKey = {};
        existingPBs.forEach(p => {
            pbByKey[p.key] = p;
            if (p.exerciseId) pbByKey[p.exerciseId] = p;
        });

        const newPBs = [];
        const allExercises = store.getExercises();

        (log.exercises || []).forEach(ex => {
            const exId = ex.exercise_id || ex.id;
            const resolvedKey = store.resolvePersonalBestAlias(exId || ex.name, ex.name);
            const exDef = allExercises.find(e => e.id === resolvedKey || e.id === exId);
            const exType = exDef ? exDef.type : 'weight_reps';
            const isUni = (exDef && exDef.split === 'unilateral') || /unilateral/i.test(ex.name || '');
            const shortName = this.formatShortExerciseName(exId, ex.name);
            const prevPB = pbByKey[resolvedKey] || pbByKey[exId];

            const completedSets = (ex.sets || []).filter(s => s && s.completed);
            if (completedSets.length === 0) return;

            if (exType === 'weight_reps') {
                let bestOrm = null;
                completedSets.forEach(s => {
                    const w = parseFloat(s.weight);
                    const r = store.parseReps(s.reps, isUni).oneRMReps;
                    const orm = store.compute1RM(w, r);
                    if (orm !== null && (bestOrm === null || orm > bestOrm)) bestOrm = orm;
                });
                if (bestOrm !== null) {
                    const prevPeak = prevPB && prevPB.peak1RM !== null ? prevPB.peak1RM : null;
                    if (prevPeak === null || Math.round(bestOrm) > Math.round(prevPeak)) {
                        newPBs.push({
                            name: shortName,
                            label: `${Math.round(bestOrm)} lbs 1RM${prevPeak !== null ? ` (+${Math.round(bestOrm) - Math.round(prevPeak)})` : ''}`
                        });
                    }
                }
            } else if (exType === 'reps_only') {
                let bestReps = null;
                completedSets.forEach(s => {
                    const r = store.parseReps(s.reps, isUni).oneRMReps;
                    if (r > 0 && (bestReps === null || r > bestReps)) bestReps = r;
                });
                if (bestReps !== null) {
                    const prevPeak = prevPB && prevPB.peakReps !== null ? prevPB.peakReps : null;
                    if (prevPeak === null || bestReps > prevPeak) {
                        newPBs.push({
                            name: shortName,
                            label: `${bestReps} reps${prevPeak !== null ? ` (+${bestReps - prevPeak})` : ''}`
                        });
                    }
                }
            }
        });

        return newPBs;
    },

    // Clear Finish Flow Summary Sheet (Fix 17)
    showFinishWorkoutSummary: function () {
        if (!this.activeLog) return;
        const previewLog = {
            ...this.activeLog,
            end_time: new Date().toISOString()
        };
        const stats = this.calculateWorkoutStats(previewLog);
        let unrecordedSets = 0;
        (this.activeLog.exercises || []).forEach(ex => {
            (ex.sets || []).forEach(s => {
                if (!s || !s.completed) unrecordedSets++;
            });
        });

        const newPBs = this.detectSessionNewPBs(this.activeLog);

        const pbSection = newPBs.length > 0 ? `
            <div style="background: rgba(0, 230, 118, 0.1); border: 1px solid rgba(0, 230, 118, 0.35); border-radius: 10px; padding: 10px 12px; margin-bottom: 14px;">
                <div style="font-size: 12px; font-weight: 800; color: var(--primary-color); text-transform: uppercase; margin-bottom: 4px;">🏆 New Personal Best${newPBs.length > 1 ? 's' : ''}</div>
                ${newPBs.map(pb => `<div style="font-size: 13px; display: flex; justify-content: space-between;"><span>${this.escapeHtml(pb.name)}</span><strong style="color: var(--primary-color);">${this.escapeHtml(pb.label)}</strong></div>`).join('')}
            </div>
        ` : '';

        const unrecordedNotice = unrecordedSets > 0
            ? `<p class="text-secondary" style="font-size: 13px; margin-bottom: 14px;">${unrecordedSets} planned set${unrecordedSets === 1 ? '' : 's'} not recorded. They won't be saved.</p>`
            : '';

        const zeroSetsNotice = stats.sets === 0
            ? `<p style="font-size: 13px; color: #FFD54F; margin-bottom: 14px;">Record at least one set before saving, or discard this workout.</p>`
            : '';

        const modal = document.getElementById('modal-overlay');
        modal.classList.remove('modal-fullscreen');
        const content = document.getElementById('modal-content');
        content.innerHTML = `
            <h2 style="font-size: 20px; margin-bottom: 4px;">Finish Workout</h2>
            <div class="text-secondary" style="font-size: 14px; margin-bottom: 14px;">${this.escapeHtml(this.activeLog.name)}</div>

            <div class="card" style="background: var(--surface-highlight); padding: 12px; margin-bottom: 14px; display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; text-align: center;">
                <div>
                    <div class="text-secondary" style="font-size: 11px; text-transform: uppercase;">Duration</div>
                    <div style="font-weight: 700; font-size: 16px;">${stats.duration}</div>
                </div>
                <div>
                    <div class="text-secondary" style="font-size: 11px; text-transform: uppercase;">Completed Sets</div>
                    <div style="font-weight: 700; font-size: 16px;">${stats.sets}</div>
                </div>
                <div>
                    <div class="text-secondary" style="font-size: 11px; text-transform: uppercase;">Exercises Done</div>
                    <div style="font-weight: 700; font-size: 16px;">${stats.exercises}</div>
                </div>
                <div>
                    <div class="text-secondary" style="font-size: 11px; text-transform: uppercase;">Total Volume</div>
                    <div style="font-weight: 700; font-size: 16px;">${Math.round(stats.volume).toLocaleString()} lbs</div>
                </div>
            </div>

            ${pbSection}
            ${unrecordedNotice}
            ${zeroSetsNotice}

            <div class="flex-col" style="gap: 10px;">
                <button class="btn btn-primary" style="width: 100%;" ${stats.sets === 0 ? 'disabled style="width:100%; opacity:0.45;"' : ''} onclick="app.finishWorkoutSession()">Save workout</button>
                <button class="btn" style="width: 100%;" onclick="closeModal()">Keep going</button>
                <button class="btn-text-danger" style="width: 100%;" onclick="app.confirmDiscardActiveWorkout()">Discard workout</button>
            </div>
        `;
        modal.classList.remove('hidden');
    },

    clearSessionState: function () {
        if (this.activeTimerInterval) {
            clearInterval(this.activeTimerInterval);
            this.activeTimerInterval = null;
        }
        this.skipRestTimer();
        this.activeLog = null;
        store.clearActiveSession();
        if (this.state.activeRoutineId === '__unique__') {
            this.state.uniqueWorkout = null;
        }
        this.syncSessionPill();
    },

    finishWorkoutSession: function () {
        if (!this.activeLog) return;
        const logToSave = this.activeLog;
        closeModal();
        this.clearSessionState();
        const savedLog = store.saveWorkoutLog(logToSave);
        this.renderDashboard();
        this.renderCalendar();
        this.state.logOpenedFrom = 'calendar';
        this.openLogDetail(savedLog);
        this.toast('Workout saved');
    },

    confirmDiscardActiveWorkout: async function () {
        const ok = await this.confirmDialog({
            title: 'Discard workout?',
            message: 'All sets entered in this workout session will be permanently discarded.',
            confirmLabel: 'Discard workout',
            danger: true
        });
        if (!ok) return;
        closeModal();
        this.cancelWorkoutSession();
        this.navigateTo('dashboard');
        this.toast('Workout discarded');
    },

    cancelWorkoutSession: function () {
        this.clearSessionState();
        this.renderDashboard();
    },

    showLeaveAppGuardModal: function () {
        const modal = document.getElementById('modal-overlay');
        modal.classList.remove('modal-fullscreen');
        const content = document.getElementById('modal-content');
        content.innerHTML = `
            <h2 style="font-size: 18px; margin-bottom: 8px;">Workout in Progress</h2>
            <p class="text-secondary" style="font-size: 14px; margin-bottom: 20px;">Your session is automatically saved in progress. Would you like to return to your workout or finish it now?</p>
            <div class="flex-col" style="gap: 10px;">
                <button class="btn btn-primary" onclick="closeModal(); app.navigateTo('active-workout')">Return to workout</button>
                <button class="btn btn-secondary" onclick="closeModal(); app.showFinishWorkoutSummary()">Finish workout</button>
                <button class="btn" onclick="closeModal()">Stay on current page</button>
            </div>
        `;
        modal.classList.remove('hidden');
    },

    showNavigationGuardModal: function () {
        this.showFinishWorkoutSummary();
    },

    showResumeSessionModal: function (savedLog) {
        const modal = document.getElementById('modal-overlay');
        modal.classList.remove('modal-fullscreen');
        const content = document.getElementById('modal-content');
        const dateStr = new Date(savedLog.start_time).toLocaleDateString(undefined, {
            month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
        });

        content.innerHTML = `
            <h2 style="font-size: 18px; margin-bottom: 8px;">In-Progress Workout Found</h2>
            <p class="text-secondary" style="font-size: 14px; margin-bottom: 20px;">Resume <strong>${this.escapeHtml(savedLog.name || 'Workout')}</strong> started ${this.escapeHtml(dateStr)}?</p>
            <div class="flex-col" style="gap: 10px;">
                <button class="btn btn-primary" onclick="app.resumeActiveSession()">Resume workout</button>
                <button class="btn" onclick="app.keepSessionMinimized()">Not now (keep in background)</button>
                <button class="btn-text-danger" onclick="app.discardActiveSession()">Discard workout</button>
            </div>
        `;
        modal.classList.remove('hidden');
    },

    keepSessionMinimized: function () {
        closeModal();
        const savedLog = store.getActiveSession();
        if (savedLog) {
            this.activeLog = savedLog;
            this.state.activeRoutineId = savedLog.routine_id;
            this.state.activeWorkoutId = savedLog.workout_id;
            this.startTimer();
            this.syncSessionPill();
        }
    },

    resumeActiveSession: function () {
        closeModal();
        const savedLog = store.getActiveSession();
        if (savedLog) {
            this.activeLog = savedLog;
            this.state.activeRoutineId = savedLog.routine_id;
            this.state.activeWorkoutId = savedLog.workout_id;
            this.startTimer();
            this.renderActiveSession();
            this.navigateTo('active-workout');
        }
    },

    discardActiveSession: async function () {
        const ok = await this.confirmDialog({
            title: 'Discard saved session?',
            message: 'Permanently discard this in-progress workout?',
            confirmLabel: 'Discard',
            danger: true
        });
        if (!ok) return;
        closeModal();
        this.clearSessionState();
    },

    // --- History Calendar, Log Detail & Log Edit (Fixes 2, 21, 22, 23) ---

    changeMonth: function (delta) {
        this.state.calendarMonthOffset += delta;
        this.state.selectedCalendarDate = null;
        this.renderCalendar();
    },

    renderCalendar: function () {
        const grid = document.getElementById('calendar-grid');
        const label = document.getElementById('calendar-month-label');
        if (!grid) return;
        grid.innerHTML = '';

        const now = new Date();
        const todayStr = now.toLocaleDateString('en-CA');
        const targetDate = new Date(now.getFullYear(), now.getMonth() + this.state.calendarMonthOffset, 1);
        const year = targetDate.getFullYear();
        const month = targetDate.getMonth();

        if (label) {
            label.innerText = targetDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
        }

        const firstDay = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const allLogs = store.getLogs() || [];

        const logsByDate = {};
        const monthLogs = [];

        allLogs.forEach((log, idx) => {
            const d = new Date(log.end_time || log.start_time);
            const dateStr = d.toLocaleDateString('en-CA');
            if (!logsByDate[dateStr]) logsByDate[dateStr] = [];
            logsByDate[dateStr].push({ log, idx });
            if (d.getFullYear() === year && d.getMonth() === month) {
                monthLogs.push({ log, idx, dateStr, timeMs: d.getTime() });
            }
        });

        // Auto-select today if it has a workout in this month, else most recent workout day in this month (Fix 23)
        const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
        if (!this.state.selectedCalendarDate || !this.state.selectedCalendarDate.startsWith(monthPrefix)) {
            if (todayStr.startsWith(monthPrefix) && logsByDate[todayStr] && logsByDate[todayStr].length > 0) {
                this.state.selectedCalendarDate = todayStr;
            } else if (monthLogs.length > 0) {
                monthLogs.sort((a, b) => b.timeMs - a.timeMs);
                this.state.selectedCalendarDate = monthLogs[0].dateStr;
            } else if (todayStr.startsWith(monthPrefix)) {
                this.state.selectedCalendarDate = todayStr;
            } else {
                this.state.selectedCalendarDate = `${monthPrefix}01`;
            }
        }

        const days = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
        days.forEach(d => {
            grid.innerHTML += `<div class="text-center text-secondary" style="font-size:12px; font-weight: 600; padding:4px;">${d}</div>`;
        });

        for (let i = 0; i < firstDay; i++) {
            grid.innerHTML += `<div></div>`;
        }

        for (let d = 1; d <= daysInMonth; d++) {
            const cellDateStr = `${monthPrefix}${String(d).padStart(2, '0')}`;
            const dayEntries = logsByDate[cellDateStr] || [];
            const hasLog = dayEntries.length > 0;
            const isToday = cellDateStr === todayStr;
            const isSelected = cellDateStr === this.state.selectedCalendarDate;

            const cell = document.createElement('div');
            cell.className = `cal-day-cell ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''}`;
            cell.innerHTML = `
                <span>${d}</span>
                ${hasLog ? '<span class="cal-workout-dot"></span>' : '<span style="width:6px;height:6px;margin-top:2px;"></span>'}
            `;
            cell.onclick = () => {
                this.state.selectedCalendarDate = cellDateStr;
                this.renderCalendar();
            };
            grid.appendChild(cell);
        }

        const selectedEntries = (logsByDate[this.state.selectedCalendarDate] || []).map(e => e.log);
        this.showLogsForDay(selectedEntries, this.state.selectedCalendarDate);

        // Render compact "This month" list below selected day details (Fix 23)
        const monthListEl = document.getElementById('calendar-month-logs');
        if (monthListEl) {
            monthLogs.sort((a, b) => b.timeMs - a.timeMs);
            if (monthLogs.length === 0) {
                monthListEl.innerHTML = '';
            } else {
                let mHtml = `
                    <div class="card" style="padding: 12px 14px;">
                        <h3 style="font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; color: var(--text-secondary); margin-bottom: 8px;">This month (${monthLogs.length})</h3>
                        <div class="flex-col" style="gap: 0;">
                `;
                monthLogs.forEach(({ log, idx }, i) => {
                    const stats = this.calculateWorkoutStats(log);
                    const dStr = new Date(log.end_time || log.start_time).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
                    const borderBottom = i < monthLogs.length - 1 ? 'border-bottom: 1px solid var(--border-color);' : '';
                    mHtml += `
                        <div class="flex-row justify-between align-center" style="min-height: 46px; padding: 8px 0; cursor: pointer; ${borderBottom}"
                             onclick="app.openLogDetailById('${log.id || ''}', ${idx}, 'calendar')">
                            <div style="flex: 1; min-width: 0; padding-right: 8px;">
                                <span class="text-secondary" style="font-size: 12px; display: inline-block; min-width: 48px;">${dStr}</span>
                                <span style="font-size: 14px; font-weight: 600;">${this.escapeHtml(log.name)}</span>
                            </div>
                            <span class="text-secondary" style="font-size: 12px; white-space: nowrap;">${stats.sets} sets ›</span>
                        </div>
                    `;
                });
                mHtml += `</div></div>`;
                monthListEl.innerHTML = mHtml;
            }
        }
    },

    showLogsForDay: function (logs, selectedDateStr = null) {
        if (selectedDateStr) {
            const dateObj = new Date(selectedDateStr + 'T23:59:59');
            const niceDate = new Date(selectedDateStr + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
            const titleEl = document.getElementById('calendar-heatmap-title');
            if (titleEl) {
                titleEl.innerText = `Muscle activity up to ${niceDate}`;
            }
            this.renderMuscleHeatmap('calendar-heatmap-container', dateObj, 'calendar-heatmap-detail');
        }

        const container = document.getElementById('calendar-day-details');
        if (!container) return;
        container.innerHTML = '';

        const headerLabel = selectedDateStr
            ? new Date(selectedDateStr + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
            : 'Selected Day';

        if (!logs || logs.length === 0) {
            container.innerHTML = `<div class="text-secondary" style="font-size: 13px; text-align: center; padding: 8px 0;">No workouts on ${this.escapeHtml(headerLabel)}.</div>`;
            return;
        }

        logs.forEach(log => {
            const stats = this.calculateWorkoutStats(log);
            const timeStr = new Date(log.end_time || log.start_time).toLocaleTimeString(undefined, {
                hour: 'numeric',
                minute: '2-digit'
            });
            const item = document.createElement('div');
            item.className = 'card';
            item.style.cursor = 'pointer';
            item.style.marginBottom = '8px';
            item.onclick = () => {
                this.state.logOpenedFrom = 'calendar';
                this.openLogDetail(log);
            };
            item.innerHTML = `
                <div class="flex-row justify-between align-center">
                    <div style="font-weight:700; font-size: 16px;">${this.escapeHtml(log.name)}</div>
                    <div class="text-secondary" style="font-size:12px;">${this.escapeHtml(timeStr)}</div>
                </div>
                <div class="text-secondary" style="font-size:13px; margin-top:4px;">
                    ${stats.duration} · ${Math.round(stats.volume).toLocaleString()} lbs · ${stats.sets} sets
                </div>
            `;
            container.appendChild(item);
        });
    },

    openLogDetailById: function (logId, fallbackIndex = -1, openedFrom = 'calendar') {
        const allLogs = store.getLogs() || [];
        let found = logId ? allLogs.find(l => l.id === logId) : null;
        if (!found && fallbackIndex >= 0 && allLogs[fallbackIndex]) {
            found = allLogs[fallbackIndex];
        }
        if (!found) return;
        this.state.logOpenedFrom = openedFrom;
        this.openLogDetail(found);
    },

    goBackFromLogDetail: function () {
        if (this.state.logOpenedFrom === 'dashboard') {
            this.navigateTo('dashboard');
        } else {
            this.navigateTo('calendar');
        }
    },

    openLogDetail: function (log) {
        if (!log) return;
        // Store raw reference ID + completed-only view copy (never mutates stored log!)
        this.state.viewingLogOriginalId = log.id;
        const completedView = this.getCompletedView(log);
        this.state.viewingLog = JSON.parse(JSON.stringify(completedView));
        this.state.isEditingLog = false;

        const stats = this.calculateWorkoutStats(log);
        const titleEl = document.getElementById('log-detail-title');
        if (titleEl) titleEl.innerText = log.name || 'Workout Log';

        // Date + Routine subtitle (Fix 22)
        const subEl = document.getElementById('log-detail-subtitle');
        if (subEl) {
            const ts = log.end_time || log.start_time;
            let metaParts = [];
            if (ts) {
                const d = new Date(ts);
                const datePart = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
                const timePart = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
                metaParts.push(`${datePart} · ${timePart}`);
            }
            if (log.routine_id && log.routine_id !== '__unique__' && log.routine_name && log.routine_name !== 'Unique Session') {
                metaParts.push(log.routine_name);
            }
            subEl.textContent = metaParts.join(' · ');
        }

        const container = document.getElementById('log-detail-content');
        let html = `
            <div class="card flex-row justify-between text-center" style="padding:12px; background:var(--surface-highlight);">
                <div>
                    <div class="text-secondary" style="font-size:10px; text-transform:uppercase;">Duration</div>
                    <div style="font-weight:bold;">${stats.duration}</div>
                </div>
                <div>
                    <div class="text-secondary" style="font-size:10px; text-transform:uppercase;">Volume</div>
                    <div style="font-weight:bold;">${Math.round(stats.volume).toLocaleString()} lbs</div>
                </div>
                <div>
                    <div class="text-secondary" style="font-size:10px; text-transform:uppercase;">Sets</div>
                    <div style="font-weight:bold;">${stats.sets}</div>
                </div>
                <div>
                    <div class="text-secondary" style="font-size:10px; text-transform:uppercase;">Exercises</div>
                    <div style="font-weight:bold;">${stats.exercises}</div>
                </div>
            </div>
        `;

        if (completedView.exercises.length === 0) {
            html += `<div class="card text-center text-secondary">No completed sets recorded in this log.</div>`;
        } else {
            completedView.exercises.forEach(ex => {
                const exId = ex.exercise_id || ex.id;
                const exDef = store.getExercises().find(e => e.id === exId);
                const exType = exDef ? exDef.type : 'weight_reps';
                const isUnilateral = (exDef && exDef.split === 'unilateral') || /unilateral/i.test(ex.name || '');
                const shortName = this.formatShortExerciseName(exId, ex.name);

                html += `<div class="card" style="padding: 12px 14px; margin-bottom: 10px;">
                    <div style="font-weight:700; font-size: 16px; margin-bottom:8px;">${this.escapeHtml(shortName)}</div>
                    <div class="flex-col" style="gap: 6px;">`;

                ex.sets.forEach((set, idx) => {
                    let detailText = '';
                    if (exType === 'reps_only') {
                        const hasSlash = String(set.reps).includes('/');
                        const uniSuffix = isUnilateral && !hasSlash ? ' (ea)' : '';
                        detailText = `${set.reps || 0} reps${uniSuffix}`;
                    } else if (exType === 'duration') {
                        detailText = `${set.duration || set.reps || '00:00:00'}`;
                    } else if (exType === 'laps') {
                        detailText = `${set.laps || set.reps || 0} Laps`;
                    } else if (exType === 'distance') {
                        detailText = `${set.reps || (set.distance ? `${set.distance} ${set.unit || 'feet'}` : '0.0 miles')}`;
                    } else if (exType === 'weight_distance') {
                        const dist = set.distance || (set.reps ? set.reps : '0 feet');
                        const unitStr = (!String(dist).includes(' ') && set.unit) ? ` ${set.unit}` : '';
                        const distDisplay = String(dist).includes(' ') ? dist : `${dist}${unitStr}`;
                        detailText = `${set.weight || 0} lbs × ${distDisplay}`;
                    } else if (exType === 'weight_duration') {
                        detailText = `${set.weight || 0} lbs × ${set.duration || set.reps || '00:00:00'}`;
                    } else {
                        const hasSlash = String(set.reps).includes('/');
                        const uniSuffix = isUnilateral && !hasSlash ? ' (ea)' : '';
                        const wLabel = (set.weight !== undefined && String(set.weight).trim() !== '') ? `${set.weight} lbs` : 'Bodyweight';
                        detailText = `${wLabel} × ${set.reps || 0}${uniSuffix}`;
                    }

                    html += `<div class="flex-row justify-between" style="font-size:14px; border-bottom:1px solid rgba(255,255,255,0.06); padding-bottom:4px;">
                        <span class="text-secondary">Set ${idx + 1}</span>
                        <span style="font-weight: 600;">${this.escapeHtml(detailText)}</span>
                    </div>`;
                });

                html += `</div></div>`;
            });
        }

        container.innerHTML = html;
        this.navigateTo('log-detail');
    },

    showLogDetailActions: function () {
        if (!this.state.viewingLog) return;
        this.showActionSheet({
            title: this.state.viewingLog.name || 'Workout Log',
            actions: [
                { label: 'Edit workout log', onClick: () => this.enableLogEdit() },
                { label: 'Delete workout log', danger: true, onClick: () => this.confirmDeleteCurrentWorkoutLog() }
            ]
        });
    },

    // Delete workout log with confirmation + 6-second Undo toast (Fix 21)
    confirmDeleteCurrentWorkoutLog: async function () {
        const log = this.state.viewingLog;
        if (!log || !log.id) return;
        const ok = await this.confirmDialog({
            title: 'Delete workout log?',
            message: `Delete "${log.name}"? You can undo this for 6 seconds.`,
            confirmLabel: 'Delete',
            danger: true
        });
        if (!ok) return;

        const workouts = store.data.workouts || [];
        const originalIdx = workouts.findIndex(l => l.id === log.id);
        if (originalIdx === -1) return;
        const deletedCopy = JSON.parse(JSON.stringify(workouts[originalIdx]));

        store.deleteWorkoutLog(log.id);
        this.state.viewingLog = null;
        this.renderCalendar();
        this.renderDashboard();
        this.navigateTo('calendar');

        this.toast('Workout log deleted', {
            duration: 6000,
            actionLabel: 'Undo',
            onAction: () => {
                const arr = store.data.workouts || [];
                const insertAt = Math.min(originalIdx, arr.length);
                arr.splice(insertAt, 0, deletedCopy);
                store.save();
                this.renderCalendar();
                this.renderDashboard();
                this.toast('Workout restored');
            }
        });
    },

    syncLogEditInputsToState: function () {
        const log = this.state.viewingLog;
        if (!log) return;
        (log.exercises || []).forEach((ex, exIdx) => {
            const exDef = store.getExercises().find(e => e.id === (ex.exercise_id || ex.id));
            const exType = exDef ? exDef.type : 'weight_reps';
            (ex.sets || []).forEach((set, setIdx) => {
                if (exType === 'reps_only') {
                    const r = document.getElementById(`edit-reps-${exIdx}-${setIdx}`);
                    if (r) set.reps = r.value;
                } else if (exType === 'laps') {
                    const l = document.getElementById(`edit-laps-${exIdx}-${setIdx}`);
                    if (l) { set.laps = l.value; set.reps = l.value; }
                } else if (exType === 'distance') {
                    const d = document.getElementById(`edit-distance-${exIdx}-${setIdx}`);
                    const u = document.getElementById(`edit-unit-${exIdx}-${setIdx}`);
                    if (d) set.distance = d.value.replace(/,/g, '.');
                    if (u) set.unit = u.value;
                } else if (exType === 'weight_distance') {
                    const w = document.getElementById(`edit-weight-${exIdx}-${setIdx}`);
                    const d = document.getElementById(`edit-distance-${exIdx}-${setIdx}`);
                    const u = document.getElementById(`edit-unit-${exIdx}-${setIdx}`);
                    if (w) set.weight = w.value.replace(/,/g, '.');
                    if (d) set.distance = d.value.replace(/,/g, '.');
                    if (u) set.unit = u.value;
                } else if (exType === 'duration' || exType === 'weight_duration') {
                    if (exType === 'weight_duration') {
                        const w = document.getElementById(`edit-weight-${exIdx}-${setIdx}`);
                        if (w) set.weight = w.value.replace(/,/g, '.');
                    }
                    const h = document.getElementById(`edit-duration-hrs-${exIdx}-${setIdx}`);
                    const m = document.getElementById(`edit-duration-mins-${exIdx}-${setIdx}`);
                    const s = document.getElementById(`edit-duration-secs-${exIdx}-${setIdx}`);
                    if (h) set.duration_hrs = h.value;
                    if (m) set.duration_mins = m.value;
                    if (s) set.duration_secs = s.value;
                } else {
                    const w = document.getElementById(`edit-weight-${exIdx}-${setIdx}`);
                    const r = document.getElementById(`edit-reps-${exIdx}-${setIdx}`);
                    if (w) set.weight = w.value.replace(/,/g, '.');
                    if (r) set.reps = r.value;
                }
            });
        });
    },

    addSetToLogEdit: function (exIdx) {
        if (!this.state.viewingLog || !this.state.viewingLog.exercises[exIdx]) return;
        this.syncLogEditInputsToState();
        const ex = this.state.viewingLog.exercises[exIdx];
        const prev = ex.sets.length > 0 ? ex.sets[ex.sets.length - 1] : {};
        ex.sets.push({
            weight: prev.weight || '',
            reps: prev.reps || '',
            laps: prev.laps || '',
            distance: prev.distance || '',
            unit: prev.unit || 'feet',
            duration_hrs: prev.duration_hrs || '00',
            duration_mins: prev.duration_mins || '00',
            duration_secs: prev.duration_secs || '00',
            completed: true
        });
        this.enableLogEdit();
    },

    enableLogEdit: function () {
        const log = this.state.viewingLog;
        if (!log) return;
        this.state.isEditingLog = true;

        const container = document.getElementById('log-detail-content');
        let html = '<div class="text-secondary" style="font-size:13px; margin-bottom:12px;">Editing completed sets.</div>';

        (log.exercises || []).forEach((ex, exIdx) => {
            const exId = ex.exercise_id || ex.id;
            const exDef = store.getExercises().find(e => e.id === exId);
            const exType = exDef ? exDef.type : 'weight_reps';
            const isUnilateral = (exDef && exDef.split === 'unilateral') || /unilateral/i.test(ex.name || '');
            const shortName = this.formatShortExerciseName(exId, ex.name);

            html += `<div class="card" style="padding: 12px 14px;">
                <div style="font-weight:700; margin-bottom:8px;">${this.escapeHtml(shortName)}</div>
                <div class="flex-col">`;

            ex.sets.forEach((set, setIdx) => {
                let inputsHTML = '';
                if (exType === 'reps_only') {
                    const imode = isUnilateral ? 'text' : 'numeric';
                    const repsPh = isUnilateral ? '10/8' : 'reps';
                    inputsHTML = `<input type="text" inputmode="${imode}" id="edit-reps-${exIdx}-${setIdx}" class="set-row-input" style="width:96px;" value="${this.escapeHtml(set.reps || '')}" placeholder="${repsPh}">`;
                } else if (exType === 'laps') {
                    inputsHTML = `<input type="text" inputmode="numeric" id="edit-laps-${exIdx}-${setIdx}" class="set-row-input" style="width:96px;" value="${this.escapeHtml(set.laps || set.reps || '')}" placeholder="Laps">`;
                } else if (exType === 'distance') {
                    const currentDist = set.distance || (set.reps ? String(set.reps).split(' ')[0] : '');
                    const currentUnit = set.unit || (set.reps ? String(set.reps).split(' ')[1] : 'feet');
                    inputsHTML = `
                        <input type="text" inputmode="decimal" id="edit-distance-${exIdx}-${setIdx}" class="set-row-input" style="width:84px;" value="${this.escapeHtml(currentDist)}" placeholder="dist">
                        <select id="edit-unit-${exIdx}-${setIdx}" class="set-select-unit" style="width:70px;">
                            <option value="feet" ${currentUnit === 'feet' || !currentUnit ? 'selected' : ''}>ft</option>
                            <option value="yards" ${currentUnit === 'yards' ? 'selected' : ''}>yd</option>
                            <option value="meters" ${currentUnit === 'meters' ? 'selected' : ''}>m</option>
                            <option value="kilometers" ${currentUnit === 'kilometers' ? 'selected' : ''}>km</option>
                            <option value="miles" ${currentUnit === 'miles' ? 'selected' : ''}>mi</option>
                        </select>
                    `;
                } else if (exType === 'weight_distance') {
                    const currentDist = set.distance || (set.reps ? String(set.reps).split(' ')[0] : '');
                    const currentUnit = set.unit || (set.reps && String(set.reps).split(' ').length > 1 ? String(set.reps).split(' ')[1] : 'feet');
                    inputsHTML = `
                        <input type="text" inputmode="decimal" id="edit-weight-${exIdx}-${setIdx}" class="set-row-input" style="width:68px;" value="${this.escapeHtml(set.weight || '')}" placeholder="lbs">
                        <input type="text" inputmode="decimal" id="edit-distance-${exIdx}-${setIdx}" class="set-row-input" style="width:68px;" value="${this.escapeHtml(currentDist)}" placeholder="dist">
                        <select id="edit-unit-${exIdx}-${setIdx}" class="set-select-unit" style="width:66px;">
                            <option value="feet" ${currentUnit === 'feet' || !currentUnit ? 'selected' : ''}>ft</option>
                            <option value="yards" ${currentUnit === 'yards' ? 'selected' : ''}>yd</option>
                            <option value="meters" ${currentUnit === 'meters' ? 'selected' : ''}>m</option>
                            <option value="kilometers" ${currentUnit === 'kilometers' ? 'selected' : ''}>km</option>
                            <option value="miles" ${currentUnit === 'miles' ? 'selected' : ''}>mi</option>
                        </select>
                    `;
                } else if (exType === 'duration') {
                    const durParts = String(set.duration || set.reps || '00:00:00').split(':');
                    const dHrs = set.duration_hrs || durParts[0] || '';
                    const dMins = set.duration_mins || durParts[1] || '';
                    const dSecs = set.duration_secs || durParts[2] || '';
                    inputsHTML = `
                        <div class="flex-row align-center" style="gap:4px;">
                            <input type="text" maxlength="2" inputmode="numeric" id="edit-duration-hrs-${exIdx}-${setIdx}" class="set-row-input" style="width:44px;" value="${this.escapeHtml(dHrs)}" placeholder="00">
                            <span>:</span>
                            <input type="text" maxlength="2" inputmode="numeric" id="edit-duration-mins-${exIdx}-${setIdx}" class="set-row-input" style="width:44px;" value="${this.escapeHtml(dMins)}" placeholder="00">
                            <span>:</span>
                            <input type="text" maxlength="2" inputmode="numeric" id="edit-duration-secs-${exIdx}-${setIdx}" class="set-row-input" style="width:44px;" value="${this.escapeHtml(dSecs)}" placeholder="00">
                        </div>
                    `;
                } else if (exType === 'weight_duration') {
                    const durParts = String(set.duration || set.reps || '00:00:00').split(':');
                    const dHrs = set.duration_hrs || durParts[0] || '';
                    const dMins = set.duration_mins || durParts[1] || '';
                    const dSecs = set.duration_secs || durParts[2] || '';
                    inputsHTML = `
                        <input type="text" inputmode="decimal" id="edit-weight-${exIdx}-${setIdx}" class="set-row-input" style="width:64px;" value="${this.escapeHtml(set.weight || '')}" placeholder="lbs">
                        <div class="flex-row align-center" style="gap:3px;">
                            <input type="text" maxlength="2" inputmode="numeric" id="edit-duration-hrs-${exIdx}-${setIdx}" class="set-row-input" style="width:42px;" value="${this.escapeHtml(dHrs)}" placeholder="00">
                            <span>:</span>
                            <input type="text" maxlength="2" inputmode="numeric" id="edit-duration-mins-${exIdx}-${setIdx}" class="set-row-input" style="width:42px;" value="${this.escapeHtml(dMins)}" placeholder="00">
                            <span>:</span>
                            <input type="text" maxlength="2" inputmode="numeric" id="edit-duration-secs-${exIdx}-${setIdx}" class="set-row-input" style="width:42px;" value="${this.escapeHtml(dSecs)}" placeholder="00">
                        </div>
                    `;
                } else {
                    const imode = isUnilateral ? 'text' : 'numeric';
                    const repsPh = isUnilateral ? '10/8' : 'reps';
                    inputsHTML = `
                        <input type="text" inputmode="decimal" id="edit-weight-${exIdx}-${setIdx}" class="set-row-input" style="width:80px;" value="${this.escapeHtml(set.weight ?? '')}" placeholder="lbs">
                        <input type="text" inputmode="${imode}" id="edit-reps-${exIdx}-${setIdx}" class="set-row-input" style="width:80px;" value="${this.escapeHtml(set.reps ?? '')}" placeholder="${repsPh}">
                    `;
                }

                html += `<div class="flex-row justify-between align-center" style="padding: 6px 0; border-bottom:1px solid rgba(255,255,255,0.06);">
                    <span class="text-secondary" style="font-size: 13px;">Set ${setIdx + 1}</span>
                    <div class="flex-row align-center" style="gap:6px;">
                        ${inputsHTML}
                    </div>
                </div>`;
            });

            html += `
                <div style="margin-top: 8px;">
                    <button type="button" class="btn btn-sm" style="width: 100%; background: transparent; border: 1px dashed var(--border-color); color: var(--text-secondary); font-size: 13px;" onclick="app.addSetToLogEdit(${exIdx})">+ Add set</button>
                </div>
            </div></div>`;
        });

        const origId = this.state.viewingLogOriginalId;
        html += `
            <div class="flex-row justify-between" style="gap:10px; margin-top: 12px;">
                <button class="btn" style="flex:1;" onclick="app.openLogDetailById('${origId || ''}', -1, app.state.logOpenedFrom)">Cancel</button>
                <button class="btn btn-primary" style="flex:1;" onclick="app.saveLogEdit()">Save Changes</button>
            </div>
        `;

        container.innerHTML = html;
    },

    saveLogEdit: function () {
        const log = this.state.viewingLog;
        if (!log) return;

        let validationFailed = false;

        log.exercises.forEach((ex, exIdx) => {
            const exDef = store.getExercises().find(e => e.id === (ex.exercise_id || ex.id));
            const exType = exDef ? exDef.type : 'weight_reps';

            ex.sets.forEach((set, setIdx) => {
                set.completed = true;
                delete set.placeholderWeight;
                delete set.placeholderReps;
                delete set.placeholderDistance;

                if (exType === 'reps_only') {
                    const repsInput = document.getElementById(`edit-reps-${exIdx}-${setIdx}`);
                    if (repsInput) {
                        set.reps = repsInput.value.trim();
                        set.weight = '';
                    }
                } else if (exType === 'laps') {
                    const lapsInput = document.getElementById(`edit-laps-${exIdx}-${setIdx}`);
                    if (lapsInput) {
                        set.laps = lapsInput.value.trim() || '0';
                        set.reps = set.laps;
                    }
                } else if (exType === 'distance') {
                    const distInput = document.getElementById(`edit-distance-${exIdx}-${setIdx}`);
                    const unitInput = document.getElementById(`edit-unit-${exIdx}-${setIdx}`);
                    if (distInput && unitInput) {
                        const distVal = distInput.value.replace(/,/g, '.').trim();
                        if (!distVal) {
                            this.flagInvalidInput(distInput);
                            this.toast('Please enter a distance value.');
                            validationFailed = true;
                            return;
                        }
                        set.distance = distVal;
                        set.unit = unitInput.value || 'feet';
                        set.reps = `${set.distance} ${set.unit}`;
                    }
                } else if (exType === 'weight_distance') {
                    const weightInput = document.getElementById(`edit-weight-${exIdx}-${setIdx}`);
                    const distInput = document.getElementById(`edit-distance-${exIdx}-${setIdx}`);
                    const unitInput = document.getElementById(`edit-unit-${exIdx}-${setIdx}`);
                    if (weightInput && distInput && unitInput) {
                        const distVal = distInput.value.replace(/,/g, '.').trim();
                        if (!distVal) {
                            this.flagInvalidInput(distInput);
                            this.toast('Please enter a distance value.');
                            validationFailed = true;
                            return;
                        }
                        set.weight = weightInput.value.replace(/,/g, '.').trim() || '0';
                        set.distance = distVal;
                        set.unit = unitInput.value || 'feet';
                        set.reps = `${set.distance} ${set.unit}`;
                    }
                } else if (exType === 'duration' || exType === 'weight_duration') {
                    if (exType === 'weight_duration') {
                        const wInput = document.getElementById(`edit-weight-${exIdx}-${setIdx}`);
                        if (wInput) set.weight = wInput.value.replace(/,/g, '.').trim() || '0';
                    }
                    const hInput = document.getElementById(`edit-duration-hrs-${exIdx}-${setIdx}`);
                    const mInput = document.getElementById(`edit-duration-mins-${exIdx}-${setIdx}`);
                    const sInput = document.getElementById(`edit-duration-secs-${exIdx}-${setIdx}`);
                    if (hInput && mInput && sInput) {
                        const hNum = Math.min(99, parseInt(hInput.value.replace(/\D/g, '') || '0', 10) || 0);
                        const mNum = Math.min(59, parseInt(mInput.value.replace(/\D/g, '') || '0', 10) || 0);
                        const sNum = Math.min(59, parseInt(sInput.value.replace(/\D/g, '') || '0', 10) || 0);
                        set.duration_hrs = String(hNum).padStart(2, '0');
                        set.duration_mins = String(mNum).padStart(2, '0');
                        set.duration_secs = String(sNum).padStart(2, '0');
                        set.duration = `${set.duration_hrs}:${set.duration_mins}:${set.duration_secs}`;
                        set.reps = set.duration;
                    }
                } else {
                    const weightInput = document.getElementById(`edit-weight-${exIdx}-${setIdx}`);
                    const repsInput = document.getElementById(`edit-reps-${exIdx}-${setIdx}`);
                    if (weightInput && repsInput) {
                        set.weight = weightInput.value.replace(/,/g, '.').trim();
                        set.reps = repsInput.value.trim();
                    }
                }
            });
        });

        if (validationFailed) return;

        store.updateWorkoutLog(log);
        this.openLogDetail(log);
        this.renderCalendar();
        this.renderDashboard();
        this.toast('Changes saved');
    },

    // --- Body Metrics ---

    renderBodyMetrics: function () {
        const latestWeightEl = document.getElementById('latest-weight-display');
        const latestDateEl = document.getElementById('latest-weight-date');
        if (latestWeightEl) {
            const latest = store.getLatestBodyweightEntry();
            if (!latest) {
                latestWeightEl.innerText = '-- lbs';
                latestDateEl.innerText = 'No data yet';
            } else {
                latestWeightEl.innerText = `${latest.weight} lbs`;
                latestDateEl.innerText = new Date(latest.timestamp).toLocaleDateString(undefined, {
                    month: 'short', day: 'numeric', year: 'numeric'
                });
            }
        }

        const container = document.getElementById('body-metrics-charts-container');
        if (!container) return;
        container.innerHTML = '';

        const chartConfig = store.getBodyStatsChartConfig();
        chartConfig.forEach(cfg => {
            if (!cfg.visible) return;
            const chartWrapper = document.createElement('div');
            chartWrapper.className = 'chart-card';
            chartWrapper.id = 'chart-wrapper-' + cfg.id;
            container.appendChild(chartWrapper);

            switch (cfg.id) {
                case 'weight_trend':
                    this.renderWeightTrendChart(chartWrapper);
                    break;
                case 'progress_since_last_scan':
                    this.renderProgressSinceLastScan(chartWrapper);
                    break;
                case 'historical_inbody_progress':
                    this.renderHistoricalInBodyProgress(chartWrapper);
                    break;
                case 'lbm_bfm_ratio':
                    this.renderLbmBfmRatioChart(chartWrapper);
                    break;
                case 'total_body_muscle_trends':
                    this.renderTotalBodyMuscleTrends(chartWrapper);
                    break;
                case 'total_body_composition_trends':
                    this.renderTotalBodyCompositionTrends(chartWrapper);
                    break;
                case 'segmental_composition':
                    this.renderSegmentalComposition(chartWrapper);
                    break;
                case 'body_measurement_trends':
                    this.renderBodyMeasurementTrends(chartWrapper);
                    break;
            }
        });
    },

    showBodyweightModal: function (entry = null) {
        const modal = document.getElementById('modal-overlay');
        const content = document.getElementById('modal-content');
        content.style.maxWidth = '400px';
        const todayStr = new Date().toLocaleDateString('en-CA');
        const isEdit = !!(entry && entry.id);
        const dateVal = isEdit ? (entry.date || (entry.timestamp ? entry.timestamp.split('T')[0] : todayStr)) : todayStr;
        const weightVal = isEdit && entry.weight ? entry.weight : '';
        const title = isEdit ? 'Edit Bodyweight' : 'Enter Bodyweight';
        const saveCall = isEdit ? `app.saveBodyweight('${entry.id}')` : `app.saveBodyweight()`;
        const cancelCall = this.state.historyModalOpen ? `app.showBodyMetricsHistoryModal(app.state.historyModalFilter)` : `closeModal()`;

        content.innerHTML = `
            <h2>${title}</h2>
            <div class="input-group">
                <label>Date</label>
                <input type="date" id="input-bw-date" value="${dateVal}">
            </div>
            <div class="input-group">
                <label>Weight (lbs)</label>
                <input type="number" id="input-bw-weight" step="0.1" value="${weightVal}" autofocus>
            </div>
            <div class="flex-row">
                <button class="btn btn-primary" onclick="${saveCall}">Save</button>
                <button class="btn" onclick="${cancelCall}">Cancel</button>
            </div>
        `;
        modal.classList.remove('hidden');
    },

    saveBodyweight: function (existingId = null) {
        const dateVal = document.getElementById('input-bw-date').value;
        const weightVal = document.getElementById('input-bw-weight').value;
        const weight = parseFloat(weightVal);
        if (!weightVal || isNaN(weight) || weight <= 0) {
            this.flagInvalidInput('input-bw-weight');
            this.toast('Please enter a valid weight.');
            return;
        }

        const metric = {
            type: 'bodyweight',
            weight: weight,
            date: dateVal || new Date().toLocaleDateString('en-CA')
        };
        if (existingId) metric.id = existingId;

        store.saveBodyMetric(metric);
        this.renderBodyMetrics();
        this.renderDashboard();

        if (this.state.historyModalOpen) {
            this.showBodyMetricsHistoryModal(this.state.historyModalFilter);
        } else {
            closeModal();
        }
    },

    showInBodyModal: function (entry = null) {
        const modal = document.getElementById('modal-overlay');
        const content = document.getElementById('modal-content');
        content.style.maxWidth = '460px';
        const todayStr = new Date().toLocaleDateString('en-CA');
        const isEdit = !!(entry && entry.id);
        const dateVal = isEdit ? (entry.date || (entry.timestamp ? entry.timestamp.split('T')[0] : todayStr)) : todayStr;
        const title = isEdit ? 'Edit InBody Scan' : 'InBody Scan';
        const saveCall = isEdit ? `app.saveInBody('${entry.id}')` : `app.saveInBody()`;
        const cancelCall = this.state.historyModalOpen ? `app.showBodyMetricsHistoryModal(app.state.historyModalFilter)` : `closeModal()`;

        const generalFields = [
            { id: 'weight', label: 'Weight (lbs)*', step: '0.1' },
            { id: 'skeletal_muscle_mass', label: 'Skeletal Muscle Mass (lbs)', step: '0.1' },
            { id: 'lean_body_mass', label: 'Lean Body Mass (lbs)', step: '0.1' },
            { id: 'dry_lean_mass', label: 'Dry Lean Mass (lbs)', step: '0.1' },
            { id: 'body_fat_mass', label: 'Body Fat Mass (lbs)', step: '0.1' },
            { id: 'percent_body_fat', label: 'Percent Body Fat (%)', step: '0.1' },
            { id: 'bmi', label: 'BMI', step: '0.1' },
            { id: 'visceral_fat_area', label: 'Visceral Fat Area (cm²)', step: '1' },
            { id: 'total_body_water', label: 'Total Body Water (lbs)', step: '0.1' },
            { id: 'intracellular_water', label: 'Intracellular Water (lbs)', step: '0.1' },
            { id: 'extracellular_water', label: 'Extracellular Water (lbs)', step: '0.1' }
        ];

        const segmentalLean = [
            { id: 'right_arm_lean_mass', label: 'Right Arm Lean Mass (lbs)' },
            { id: 'left_arm_lean_mass', label: 'Left Arm Lean Mass (lbs)' },
            { id: 'trunk_lean_mass', label: 'Trunk Lean Mass (lbs)' },
            { id: 'right_leg_lean_mass', label: 'Right Leg Lean Mass (lbs)' },
            { id: 'left_leg_lean_mass', label: 'Left Leg Lean Mass (lbs)' }
        ];

        const segmentalFat = [
            { id: 'right_arm_fat_mass', label: 'Right Arm Fat Mass (lbs)' },
            { id: 'left_arm_fat_mass', label: 'Left Arm Fat Mass (lbs)' },
            { id: 'trunk_fat_mass', label: 'Trunk Fat Mass (lbs)' },
            { id: 'right_leg_fat_mass', label: 'Right Leg Fat Mass (lbs)' },
            { id: 'left_leg_fat_mass', label: 'Left Leg Fat Mass (lbs)' }
        ];

        const renderGroup = (groupTitle, list) => `
            <div class="measurement-zone-card">
                <h4>${groupTitle}</h4>
                <div class="flex-col" style="gap:8px;">
                    ${list.map(f => {
                        const val = isEdit && entry[f.id] !== undefined ? entry[f.id] : '';
                        return `
                            <div class="input-group" style="margin-bottom:0;">
                                <label style="font-size:12px; margin-bottom:2px;">${f.label}</label>
                                <input type="number" id="inbody-${f.id}" step="${f.step || '0.1'}" value="${val}" placeholder="0.0">
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `;

        content.innerHTML = `
            <h2>${title}</h2>
            <div class="flex-col" style="max-height:65vh; overflow-y:auto; padding-right:4px;">
                <div class="input-group" style="margin-bottom:12px;">
                    <label>Scan Date</label>
                    <input type="date" id="input-inbody-date" value="${dateVal}">
                </div>
                ${renderGroup('General & Body Composition', generalFields)}
                ${renderGroup('Segmental Lean Mass', segmentalLean)}
                ${renderGroup('Segmental Fat Mass', segmentalFat)}
            </div>
            <div class="flex-row" style="margin-top:16px;">
                <button class="btn btn-primary" onclick="${saveCall}">Save Scan</button>
                <button class="btn" onclick="${cancelCall}">Cancel</button>
            </div>
        `;
        modal.classList.remove('hidden');
    },

    saveInBody: function (existingId = null) {
        const dateVal = document.getElementById('input-inbody-date').value;
        const allFieldIds = [
            'weight', 'skeletal_muscle_mass', 'lean_body_mass', 'dry_lean_mass',
            'body_fat_mass', 'percent_body_fat', 'bmi', 'visceral_fat_area',
            'total_body_water', 'intracellular_water', 'extracellular_water',
            'right_arm_lean_mass', 'left_arm_lean_mass', 'trunk_lean_mass', 'right_leg_lean_mass', 'left_leg_lean_mass',
            'right_arm_fat_mass', 'left_arm_fat_mass', 'trunk_fat_mass', 'right_leg_fat_mass', 'left_leg_fat_mass'
        ];

        const data = {
            type: 'inbody',
            date: dateVal || new Date().toLocaleDateString('en-CA')
        };
        if (existingId) data.id = existingId;

        allFieldIds.forEach(f => {
            const el = document.getElementById('inbody-' + f);
            if (el && el.value !== '') {
                data[f] = parseFloat(el.value) || 0;
            } else {
                data[f] = 0;
            }
        });

        if (!data.weight || data.weight <= 0) {
            this.flagInvalidInput('ib-weight');
            this.toast('Please enter at least the Weight.');
            return;
        }

        store.saveBodyMetric(data);
        this.renderBodyMetrics();
        this.renderDashboard();

        if (this.state.historyModalOpen) {
            this.showBodyMetricsHistoryModal(this.state.historyModalFilter);
        } else {
            closeModal();
        }
    },

    showManualMeasurementsModal: function (entry = null) {
        const modal = document.getElementById('modal-overlay');
        const content = document.getElementById('modal-content');
        content.style.maxWidth = '460px';
        const todayStr = new Date().toLocaleDateString('en-CA');
        const isEdit = !!(entry && entry.id);
        const dateVal = isEdit ? (entry.date || (entry.timestamp ? entry.timestamp.split('T')[0] : todayStr)) : todayStr;
        const title = isEdit ? 'Edit Manual Measurements' : 'Manual Measurements';
        const saveCall = isEdit ? `app.saveManualMeasurements('${entry.id}')` : `app.saveManualMeasurements()`;
        const cancelCall = this.state.historyModalOpen ? `app.showBodyMetricsHistoryModal(app.state.historyModalFilter)` : `closeModal()`;

        const zones = [
            {
                name: 'Torso',
                fields: [
                    { key: 'waist', label: 'Waist' },
                    { key: 'hip', label: 'Hip' },
                    { key: 'chest', label: 'Chest' },
                    { key: 'neck', label: 'Neck' },
                    { key: 'shoulder', label: 'Shoulder' }
                ]
            },
            {
                name: 'Arms',
                fields: [
                    { key: 'left_bicep', label: 'Left Bicep' },
                    { key: 'right_bicep', label: 'Right Bicep' },
                    { key: 'left_forearm', label: 'Left Forearm' },
                    { key: 'right_forearm', label: 'Right Forearm' }
                ]
            },
            {
                name: 'Legs',
                fields: [
                    { key: 'left_thigh', label: 'Left Thigh' },
                    { key: 'right_thigh', label: 'Right Thigh' },
                    { key: 'left_calf', label: 'Left Calf' },
                    { key: 'right_calf', label: 'Right Calf' }
                ]
            }
        ];

        let zonesHtml = '';
        zones.forEach(zone => {
            zonesHtml += `
                <div class="measurement-zone-card">
                    <h4>${zone.name}</h4>
                    <div class="flex-col" style="gap:8px;">
                        ${zone.fields.map(f => {
                            let val = '';
                            let unit = 'in';
                            if (isEdit) {
                                unit = entry[f.key + '_unit'] || 'in';
                                if (entry[f.key + '_val'] !== undefined) {
                                    val = entry[f.key + '_val'];
                                } else if (entry[f.key + '_' + unit] !== undefined) {
                                    val = entry[f.key + '_' + unit];
                                } else if (entry[f.key + '_in'] !== undefined) {
                                    val = entry[f.key + '_in'];
                                    unit = 'in';
                                }
                            }
                            return `
                                <div class="flex-row justify-between align-center" style="gap:8px;">
                                    <label style="flex:1; font-size:13px; margin-bottom:0;">${f.label}</label>
                                    <input type="number" id="manual-${f.key}-val" step="0.1" value="${val}" style="width:85px; text-align:right;" placeholder="--">
                                    <div class="unit-toggle-group" id="manual-${f.key}-unit" data-unit="${unit}">
                                        <button type="button" class="unit-toggle-btn ${unit === 'in' ? 'active' : ''}" onclick="app.setManualUnit('${f.key}', 'in')">in</button>
                                        <button type="button" class="unit-toggle-btn ${unit === 'cm' ? 'active' : ''}" onclick="app.setManualUnit('${f.key}', 'cm')">cm</button>
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>
            `;
        });

        content.innerHTML = `
            <h2>${title}</h2>
            <div class="flex-col" style="max-height:65vh; overflow-y:auto; padding-right:4px;">
                <div class="input-group" style="margin-bottom:12px;">
                    <label>Measurement Date</label>
                    <input type="date" id="input-manual-date" value="${dateVal}">
                </div>
                ${zonesHtml}
            </div>
            <div class="flex-row" style="margin-top:16px;">
                <button class="btn btn-primary" onclick="${saveCall}">Save Measurements</button>
                <button class="btn" onclick="${cancelCall}">Cancel</button>
            </div>
        `;
        modal.classList.remove('hidden');
    },

    setManualUnit: function (key, unit) {
        const group = document.getElementById('manual-' + key + '-unit');
        if (!group) return;
        group.dataset.unit = unit;
        const btns = group.querySelectorAll('.unit-toggle-btn');
        btns.forEach(btn => {
            if (btn.innerText.trim() === unit) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });
    },

    saveManualMeasurements: function (existingId = null) {
        const dateVal = document.getElementById('input-manual-date').value;
        const fields = [
            'waist', 'hip', 'chest', 'neck', 'shoulder',
            'left_thigh', 'right_thigh', 'right_calf', 'left_calf',
            'right_bicep', 'left_bicep', 'left_forearm', 'right_forearm'
        ];
        const metric = {
            type: 'manual_measurements',
            date: dateVal || new Date().toLocaleDateString('en-CA')
        };
        if (existingId) metric.id = existingId;

        let count = 0;
        fields.forEach(f => {
            const input = document.getElementById('manual-' + f + '-val');
            const unitGroup = document.getElementById('manual-' + f + '-unit');
            if (input && input.value.trim() !== '') {
                const v = parseFloat(input.value);
                if (!isNaN(v) && v > 0) {
                    metric[f + '_val'] = v;
                    metric[f + '_unit'] = unitGroup ? (unitGroup.dataset.unit || 'in') : 'in';
                    count++;
                }
            }
        });

        if (count === 0) {
            this.toast('Please enter at least one measurement.');
            return;
        }

        store.saveBodyMetric(metric);
        this.renderBodyMetrics();
        this.renderDashboard();

        if (this.state.historyModalOpen) {
            this.showBodyMetricsHistoryModal(this.state.historyModalFilter);
        } else {
            closeModal();
        }
    },

    // --- Historical Data Submissions Modal ---

    showBodyMetricsHistoryModal: function (filter = 'all') {
        const modal = document.getElementById('modal-overlay');
        const content = document.getElementById('modal-content');
        content.style.maxWidth = '480px';
        this.state.historyModalOpen = true;
        this.state.historyModalFilter = filter;

        const allMetrics = store.getBodyMetrics();
        let filtered = [...allMetrics];
        if (filter === 'bodyweight') {
            filtered = filtered.filter(m => m.type === 'bodyweight');
        } else if (filter === 'inbody') {
            filtered = filtered.filter(m => m.type === 'inbody');
        } else if (filter === 'manual_measurements') {
            filtered = filtered.filter(m => m.type === 'manual_measurements');
        }
        filtered.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

        const filters = [
            { id: 'all', label: 'All' },
            { id: 'bodyweight', label: 'Bodyweight' },
            { id: 'inbody', label: 'InBody' },
            { id: 'manual_measurements', label: 'Measurements' }
        ];

        let entriesHtml = '';
        if (filtered.length === 0) {
            entriesHtml = `
                <div style="padding:32px 16px; text-align:center; color:var(--text-secondary); font-size:13px;">
                    No ${filter === 'all' ? '' : filter.replace('_', ' ')} submissions recorded yet.
                </div>
            `;
        } else {
            filtered.forEach(m => {
                const dateStr = new Date(m.timestamp).toLocaleDateString(undefined, {
                    month: 'short', day: 'numeric', year: 'numeric'
                });

                let badgeLabel = 'Bodyweight';
                let summaryHtml = '';

                if (m.type === 'bodyweight') {
                    badgeLabel = 'Bodyweight';
                    summaryHtml = `<div style="font-size:13px;">Weight: <strong style="font-size:15px; color:var(--text-primary);">${m.weight} lbs</strong></div>`;
                } else if (m.type === 'inbody') {
                    badgeLabel = 'InBody Scan';
                    summaryHtml = `
                        <div style="font-size:12px; line-height:1.4; color:var(--text-secondary);">
                            Weight: <strong style="color:var(--text-primary);">${m.weight} lbs</strong> • 
                            SMM: <strong style="color:var(--text-primary);">${m.skeletal_muscle_mass || 0} lbs</strong> • 
                            LBM: <strong style="color:var(--text-primary);">${m.lean_body_mass || 0} lbs</strong> • 
                            BF: <strong style="color:var(--text-primary);">${m.body_fat_mass || 0} lbs (${m.percent_body_fat || 0}%)</strong>
                            ${m.visceral_fat_area ? ` • VFA: <strong style="color:var(--text-primary);">${m.visceral_fat_area} cm²</strong>` : ''}
                        </div>
                    `;
                } else if (m.type === 'manual_measurements') {
                    badgeLabel = 'Measurements';
                    const parts = [];
                    const fieldLabels = {
                        waist: 'Waist', hip: 'Hip', chest: 'Chest', neck: 'Neck', shoulder: 'Shoulder',
                        left_bicep: 'L Bicep', right_bicep: 'R Bicep', left_forearm: 'L Forearm', right_forearm: 'R Forearm',
                        left_thigh: 'L Thigh', right_thigh: 'R Thigh', left_calf: 'L Calf', right_calf: 'R Calf'
                    };
                    Object.keys(fieldLabels).forEach(k => {
                        if (m[k + '_in'] !== undefined && m[k + '_in'] !== null && m[k + '_in'] > 0) {
                            parts.push(`${fieldLabels[k]}: <strong>${m[k + '_in']}"</strong>`);
                        }
                    });
                    summaryHtml = `
                        <div style="font-size:12px; line-height:1.4; color:var(--text-secondary);">
                            ${parts.length > 0 ? parts.join(' • ') : 'Circumference measurements'}
                        </div>
                    `;
                }

                entriesHtml += `
                    <div class="history-entry-item">
                        <div class="history-entry-header">
                            <span class="history-entry-badge badge-${m.type}">${badgeLabel}</span>
                            <span class="text-secondary" style="font-size:12px;">${dateStr}</span>
                        </div>
                        ${summaryHtml}
                        <div class="flex-row justify-between align-center" style="margin-top:6px; border-top:1px solid rgba(255,255,255,0.06); padding-top:4px;">
                            <button class="btn btn-sm btn-secondary" onclick="app.editBodyMetricSubmission('${m.id}')">Edit</button>
                            <button class="row-more-btn" aria-label="More options" onclick="app.showBodyMetricRowActions('${m.id}')">⋯</button>
                        </div>
                    </div>
                `;
            });
        }

        content.innerHTML = `
            <h2>Data Submissions</h2>
            <div class="history-filter-pills">
                ${filters.map(f => `
                    <button type="button" class="history-filter-pill ${filter === f.id ? 'active' : ''}" onclick="app.showBodyMetricsHistoryModal('${f.id}')">
                        ${f.label}
                    </button>
                `).join('')}
            </div>
            <div class="flex-col" style="max-height:55vh; overflow-y:auto; padding-right:4px;">
                ${entriesHtml}
            </div>
            <div class="flex-row" style="margin-top:16px;">
                <button class="btn" style="width:100%;" onclick="app.closeHistoryModal()">Close</button>
            </div>
        `;
        modal.classList.remove('hidden');
    },

    closeHistoryModal: function () {
        this.state.historyModalOpen = false;
        closeModal();
    },

    editBodyMetricSubmission: function (id) {
        const m = store.getBodyMetrics().find(item => item.id === id);
        if (!m) return;
        if (m.type === 'bodyweight') {
            this.showBodyweightModal(m);
        } else if (m.type === 'inbody') {
            this.showInBodyModal(m);
        } else if (m.type === 'manual_measurements') {
            this.showManualMeasurementsModal(m);
        }
    },

    showBodyMetricsLogSheet: function () {
        this.showActionSheet({
            title: 'Log Body Metric',
            actions: [
                { label: 'Bodyweight', onClick: () => this.showBodyweightModal() },
                { label: 'InBody scan', onClick: () => this.showInBodyModal() },
                { label: 'Measurements', onClick: () => this.showManualMeasurementsModal() }
            ]
        });
    },

    showBodyMetricRowActions: function (id) {
        this.showActionSheet({
            title: 'Submission Options',
            actions: [
                { label: 'Edit entry', onClick: () => this.editBodyMetricSubmission(id) },
                { label: 'Delete entry', danger: true, onClick: () => this.confirmDeleteBodyMetric(id) }
            ]
        });
    },

    confirmDeleteBodyMetric: async function (id) {
        const m = store.getBodyMetrics().find(item => item.id === id);
        const dateStr = m ? new Date(m.timestamp).toLocaleDateString() : '';
        const ok = await this.confirmDialog({
            title: 'Delete entry?',
            message: `Permanently delete this ${m ? m.type.replace('_', ' ') : 'metric'} entry from ${dateStr}?`,
            confirmLabel: 'Delete',
            danger: true
        });
        if (ok) {
            store.deleteBodyMetric(id);
            this.renderBodyMetrics();
            this.renderDashboard();
            if (this.state.historyModalOpen) {
                this.showBodyMetricsHistoryModal(this.state.historyModalFilter);
            }
            this.toast('Entry deleted');
        }
    },

    showChartConfigModal: function () {
        const modal = document.getElementById('modal-overlay');
        const content = document.getElementById('modal-content');
        content.style.maxWidth = '420px';
        content.style.maxHeight = '85vh';
        content.style.display = 'flex';
        content.style.flexDirection = 'column';
        content.style.padding = '20px';
        content.style.overflow = 'hidden';
        this.state.tempChartConfig = JSON.parse(JSON.stringify(store.getBodyStatsChartConfig()));
        this.renderChartConfigModalContent();
        modal.classList.remove('hidden');
    },

    renderChartConfigModalContent: function () {
        const content = document.getElementById('modal-content');
        const cfg = this.state.tempChartConfig;
        content.innerHTML = `
            <div style="flex-shrink:0; margin-bottom:12px;">
                <h2 style="margin:0 0 6px 0; font-size:20px;">Configure Charts</h2>
                <p class="text-secondary" style="font-size:12px; margin:0;">Toggle visibility and use arrows to reorder charts on the Body Metrics dashboard.</p>
            </div>
            <div class="flex-col" style="flex:1; overflow-y:auto; gap:8px; padding-right:2px; min-height:0;">
                ${cfg.map((c, i) => `
                    <div class="config-chart-item">
                        <label>
                            <input type="checkbox" id="cfg-vis-${c.id}" ${c.visible ? 'checked' : ''} onchange="app.tempToggleChartConfig(${i}, this.checked)">
                            <span class="config-chart-name">${c.name}</span>
                        </label>
                        <div class="config-reorder-btns">
                            <button type="button" class="config-reorder-btn" onclick="app.moveChartConfig(${i}, -1)" ${i === 0 ? 'disabled style="opacity:0.25; cursor:default;"' : ''} aria-label="Move up">↑</button>
                            <button type="button" class="config-reorder-btn" onclick="app.moveChartConfig(${i}, 1)" ${i === cfg.length - 1 ? 'disabled style="opacity:0.25; cursor:default;"' : ''} aria-label="Move down">↓</button>
                        </div>
                    </div>
                `).join('')}
            </div>
            <div class="flex-row" style="flex-shrink:0; margin-top:16px; gap:8px;">
                <button class="btn btn-primary" style="flex:1;" onclick="app.saveChartConfig()">Save Changes</button>
                <button class="btn" style="flex:1;" onclick="closeModal()">Cancel</button>
            </div>
        `;
    },

    tempToggleChartConfig: function (index, checked) {
        if (this.state.tempChartConfig && this.state.tempChartConfig[index]) {
            this.state.tempChartConfig[index].visible = checked;
        }
    },

    moveChartConfig: function (index, dir) {
        const cfg = this.state.tempChartConfig;
        if (!cfg) return;
        const target = index + dir;
        if (target < 0 || target >= cfg.length) return;
        const temp = cfg[index];
        cfg[index] = cfg[target];
        cfg[target] = temp;
        this.renderChartConfigModalContent();
    },

    saveChartConfig: function () {
        if (this.state.tempChartConfig) {
            store.saveBodyStatsChartConfig(this.state.tempChartConfig);
        }
        closeModal();
        this.renderBodyMetrics();
    },

    showChartToast: function (msg) {
        let toast = document.getElementById('chart-data-toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'chart-data-toast';
            toast.style.cssText = 'position:fixed;bottom:80px;left:50%;transform:translateX(-50%);background:var(--surface-color);border:1px solid var(--primary-color);color:var(--text-primary);padding:8px 16px;border-radius:20px;font-size:12px;font-weight:600;z-index:1200;box-shadow:0 4px 12px rgba(0,0,0,0.5);pointer-events:none;transition:opacity 0.2s ease;';
            document.body.appendChild(toast);
        }
        toast.innerText = msg;
        toast.style.opacity = '1';
        if (this._chartToastTimer) clearTimeout(this._chartToastTimer);
        this._chartToastTimer = setTimeout(() => {
            if (toast) toast.style.opacity = '0';
        }, 2500);
    },

    // --- SVG Line Charting Engine (Taller Display) ---

    createSvgChart: function (opts) {
        const series = (opts.series || []).filter(s => s.points && s.points.length > 0);
        if (series.length === 0) {
            return `
                <div style="padding: 36px 16px; text-align: center;">
                    <div class="text-secondary" style="font-size: 13px;">${opts.emptyMessage || 'No data recorded for this time range.'}</div>
                </div>
            `;
        }

        const width = 500;
        const height = 280; // Taller display for mobile readability
        const hasRightAxis = !!opts.hasRightAxis;
        const padLeft = 46;
        const padRight = hasRightAxis ? 46 : 18;
        const padTop = 20;
        const padBottom = 34;
        const plotW = width - padLeft - padRight;
        const plotH = height - padTop - padBottom;

        let allT = [];
        series.forEach(s => {
            s.points.forEach(p => allT.push(p.t));
        });
        const minT = Math.min(...allT);
        const maxT = Math.max(...allT);
        const timeRange = maxT - minT;

        const getX = (t) => {
            if (timeRange <= 0) return padLeft + plotW / 2;
            return padLeft + ((t - minT) / timeRange) * plotW;
        };

        const leftSeries = series.filter(s => s.yAxis !== 'right');
        const rightSeries = series.filter(s => s.yAxis === 'right');

        let leftVals = [];
        leftSeries.forEach(s => s.points.forEach(p => leftVals.push(p.y)));
        let minY_L = leftVals.length > 0 ? Math.min(...leftVals) : 0;
        let maxY_L = leftVals.length > 0 ? Math.max(...leftVals) : 100;
        let rangeL = (maxY_L - minY_L) || 10;
        minY_L = Math.max(0, Math.floor(minY_L - rangeL * 0.08));
        maxY_L = Math.ceil(maxY_L + rangeL * 0.08);
        if (minY_L === maxY_L) maxY_L = minY_L + 10;

        const getY_L = (y) => padTop + plotH - ((y - minY_L) / (maxY_L - minY_L)) * plotH;

        let minY_R = 0, maxY_R = 100;
        if (hasRightAxis && rightSeries.length > 0) {
            let rightVals = [];
            rightSeries.forEach(s => s.points.forEach(p => rightVals.push(p.y)));
            minY_R = rightVals.length > 0 ? Math.min(...rightVals) : 0;
            maxY_R = rightVals.length > 0 ? Math.max(...rightVals) : 100;
            let rangeR = (maxY_R - minY_R) || 10;
            minY_R = Math.max(0, Math.floor(minY_R - rangeR * 0.08));
            maxY_R = Math.ceil(maxY_R + rangeR * 0.08);
            if (minY_R === maxY_R) maxY_R = minY_R + 10;
        }
        const getY_R = (y) => padTop + plotH - ((y - minY_R) / (maxY_R - minY_R)) * plotH;

        let svg = `<div class="chart-svg-wrapper"><svg viewBox="0 0 ${width} ${height}" style="width:100%; height:auto; display:block;">`;

        for (let i = 0; i <= 3; i++) {
            const norm = i / 3;
            const py = padTop + plotH - norm * plotH;
            svg += `<line x1="${padLeft}" y1="${py.toFixed(1)}" x2="${(padLeft + plotW).toFixed(1)}" y2="${py.toFixed(1)}" stroke="rgba(255,255,255,0.08)" stroke-width="1" />`;

            const valL = minY_L + norm * (maxY_L - minY_L);
            const textL = (maxY_L - minY_L < 5 ? valL.toFixed(1) : Math.round(valL)) + (i === 3 && opts.leftUnit ? ` ${opts.leftUnit}` : '');
            svg += `<text x="${padLeft - 6}" y="${(py + 3).toFixed(1)}" fill="#888" font-size="10" text-anchor="end">${textL}</text>`;

            if (hasRightAxis) {
                const valR = minY_R + norm * (maxY_R - minY_R);
                const textR = (maxY_R - minY_R < 5 ? valR.toFixed(1) : Math.round(valR)) + (i === 3 && opts.rightUnit ? ` ${opts.rightUnit}` : '');
                svg += `<text x="${(padLeft + plotW + 6).toFixed(1)}" y="${(py + 3).toFixed(1)}" fill="#888" font-size="10" text-anchor="start">${textR}</text>`;
            }
        }

        const formatDate = (t) => {
            const d = new Date(t);
            return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
        };

        if (timeRange <= 0) {
            svg += `<text x="${(padLeft + plotW / 2).toFixed(1)}" y="${height - 8}" fill="#888" font-size="10" text-anchor="middle">${formatDate(minT)}</text>`;
        } else {
            svg += `<text x="${padLeft}" y="${height - 8}" fill="#888" font-size="10" text-anchor="start">${formatDate(minT)}</text>`;
            if (plotW > 160) {
                svg += `<text x="${(padLeft + plotW / 2).toFixed(1)}" y="${height - 8}" fill="#888" font-size="10" text-anchor="middle">${formatDate(minT + timeRange / 2)}</text>`;
            }
            svg += `<text x="${(padLeft + plotW).toFixed(1)}" y="${height - 8}" fill="#888" font-size="10" text-anchor="end">${formatDate(maxT)}</text>`;
        }

        series.forEach(s => {
            if (!s.showTrendline || s.points.length < 2) return;
            const getY = s.yAxis === 'right' ? getY_R : getY_L;

            const n = s.points.length;
            let sumX = 0, sumY = 0;
            s.points.forEach(p => {
                const xDays = (p.t - minT) / 86400000;
                sumX += xDays;
                sumY += p.y;
            });
            const meanX = sumX / n;
            const meanY = sumY / n;

            let cov = 0, varX = 0;
            s.points.forEach(p => {
                const xDays = (p.t - minT) / 86400000;
                cov += (xDays - meanX) * (p.y - meanY);
                varX += (xDays - meanX) * (xDays - meanX);
            });

            if (varX > 0) {
                const slope = cov / varX;
                const intercept = meanY - slope * meanX;
                const maxDays = (maxT - minT) / 86400000;

                const yStart = intercept;
                const yEnd = slope * maxDays + intercept;

                const x1 = getX(minT).toFixed(1);
                const y1 = getY(yStart).toFixed(1);
                const x2 = getX(maxT).toFixed(1);
                const y2 = getY(yEnd).toFixed(1);

                svg += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${s.color}" stroke-width="1.8" stroke-dasharray="5,4" opacity="0.65" />`;
            }
        });

        series.forEach(s => {
            const getY = s.yAxis === 'right' ? getY_R : getY_L;
            const sortedPts = [...s.points].sort((a, b) => a.t - b.t);

            if (sortedPts.length >= 2) {
                const pathD = sortedPts.map((p, idx) => {
                    const cmd = idx === 0 ? 'M' : 'L';
                    return `${cmd} ${getX(p.t).toFixed(1)} ${getY(p.y).toFixed(1)}`;
                }).join(' ');
                svg += `<path d="${pathD}" fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />`;
            }

            sortedPts.forEach(p => {
                const cx = getX(p.t).toFixed(1);
                const cy = getY(p.y).toFixed(1);
                const label = `${s.name}: ${p.y}${s.unit || ''} (${p.dateStr || formatDate(p.t)})`;
                svg += `<circle cx="${cx}" cy="${cy}" r="4.5" fill="${s.color}" stroke="#181818" stroke-width="1.5" style="cursor:pointer;" onclick="app.showChartToast('${label.replace(/'/g, "\\'")}')">
                    <title>${label}</title>
                </circle>`;
            });
        });

        svg += `</svg></div>`;
        return svg;
    },

    // --- Chart 1: Weight Trend ---

    renderWeightTrendChart: function (container) {
        const days = this.state.bodyStats.weightTrendDays;
        const unit = (this.state.bodyStats.weightTrendUnit === 'kg') ? 'kg' : 'lb';
        const isKg = (unit === 'kg');
        const metrics = store.getBodyMetrics().filter(m => (m.type === 'bodyweight' || m.type === 'inbody') && parseFloat(m.weight) > 0);

        const cutoff = days > 0 ? Date.now() - (days * 86400000) : 0;
        const filtered = metrics.filter(m => new Date(m.timestamp).getTime() >= cutoff);

        const points = filtered.map(m => {
            const rawW = parseFloat(m.weight);
            const w = isKg ? Math.round((rawW / 2.20462) * 10) / 10 : Math.round(rawW * 10) / 10;
            return {
                t: new Date(m.timestamp).getTime(),
                y: w,
                dateStr: new Date(m.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
            };
        });

        const headerHtml = `
            <div class="chart-header">
                <h3 class="chart-title">Weight Trend</h3>
                <div class="chart-controls">
                    <select class="chart-select" onchange="app.setWeightTrendRange(parseInt(this.value, 10))">
                        <option value="31" ${days === 31 ? 'selected' : ''}>1 Month</option>
                        <option value="93" ${days === 93 ? 'selected' : ''}>3 Months</option>
                        <option value="186" ${days === 186 ? 'selected' : ''}>6 Months</option>
                        <option value="365" ${days === 365 ? 'selected' : ''}>1 Year</option>
                        <option value="0" ${days === 0 ? 'selected' : ''}>All Time</option>
                    </select>
                    <button type="button" class="btn-unit-toggle" onclick="app.toggleWeightTrendUnit()">
                        <span class="unit-opt ${!isKg ? 'active' : ''}">lb</span>/<span class="unit-opt ${isKg ? 'active' : ''}">kg</span>
                    </button>
                </div>
            </div>
        `;

        const svgHtml = this.createSvgChart({
            series: [{
                name: 'Weight',
                color: '#00E676',
                points: points,
                showTrendline: true,
                unit: ' ' + unit
            }],
            leftUnit: unit,
            emptyMessage: 'No bodyweight entries recorded in this time range.'
        });

        container.innerHTML = headerHtml + svgHtml;
    },

    toggleWeightTrendUnit: function () {
        const next = (this.state.bodyStats.weightTrendUnit === 'kg') ? 'lb' : 'kg';
        this.setWeightTrendUnit(next);
    },

    setWeightTrendRange: function (days) {
        this.state.bodyStats.weightTrendDays = days;
        const el = document.getElementById('chart-wrapper-weight_trend');
        if (el) this.renderWeightTrendChart(el);
    },

    setWeightTrendUnit: function (unit) {
        this.state.bodyStats.weightTrendUnit = (unit === 'kg') ? 'kg' : 'lb';
        const el = document.getElementById('chart-wrapper-weight_trend');
        if (el) this.renderWeightTrendChart(el);
    },

    // --- Chart 2: Progress Since Last InBody Scan ---

    renderProgressSinceLastScan: function (container) {
        const scans = store.getBodyMetrics()
            .filter(m => m.type === 'inbody')
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

        let bodyHtml = '';
        if (scans.length < 2) {
            bodyHtml = `
                <div style="padding: 24px 16px; text-align: center;">
                    <div style="font-size: 24px; margin-bottom: 6px;">⚖️</div>
                    <div style="font-weight: 600; margin-bottom: 4px;">Requires At Least 2 Scans</div>
                    <div class="text-secondary" style="font-size: 13px;">Log at least two InBody scans to compare progress between your most recent sessions. (Recorded: ${scans.length})</div>
                </div>
            `;
        } else {
            const curr = scans[0];
            const prev = scans[1];
            const prevDate = new Date(prev.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
            const currDate = new Date(curr.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
            const daysElapsed = Math.max(0, Math.round((new Date(curr.timestamp) - new Date(prev.timestamp)) / 86400000));

            const metricsToCompare = [
                { label: 'Weight (lbs)', key: 'weight', type: 'weight' },
                { label: 'Lean Body Mass (lbs)', key: 'lean_body_mass', type: 'muscle' },
                { label: 'Body Fat Mass (lbs)', key: 'body_fat_mass', type: 'fat' },
                { label: 'Percent Body Fat (%)', key: 'percent_body_fat', type: 'fat' }
            ];

            let rowsHtml = '';
            metricsToCompare.forEach(m => {
                let pVal = prev[m.key];
                let cVal = curr[m.key];
                if (m.isRatio) {
                    if (!pVal && prev.lean_body_mass && prev.body_fat_mass) {
                        pVal = Math.round((prev.lean_body_mass / prev.body_fat_mass) * 100) / 100;
                    }
                    if (!cVal && curr.lean_body_mass && curr.body_fat_mass) {
                        cVal = Math.round((curr.lean_body_mass / curr.body_fat_mass) * 100) / 100;
                    }
                }

                const pNum = parseFloat(pVal) || 0;
                const cNum = parseFloat(cVal) || 0;
                if (pNum === 0 && cNum === 0) return;

                const diff = Math.round((cNum - pNum) * 100) / 100;
                let diffClass = 'val-neutral';
                let diffStr = (diff > 0 ? '+' : '') + (m.isRatio ? diff.toFixed(2) : diff.toFixed(1));

                if (diff > 0) {
                    diffClass = m.type === 'fat' ? 'val-loss' : 'val-gain';
                } else if (diff < 0) {
                    diffClass = m.type === 'fat' ? 'val-gain' : 'val-loss';
                } else {
                    diffStr = '0.0';
                }

                rowsHtml += `
                    <tr>
                        <td style="color:var(--text-secondary);">${m.label}</td>
                        <td>${m.isRatio ? pNum.toFixed(2) : pNum.toFixed(1)}</td>
                        <td>${m.isRatio ? cNum.toFixed(2) : cNum.toFixed(1)}</td>
                        <td class="${diffClass}">${diffStr}</td>
                    </tr>
                `;
            });

            bodyHtml = `
                <div class="text-secondary" style="font-size:12px; margin-bottom:12px;">
                    ${prevDate} → ${currDate} (${daysElapsed} days elapsed)
                </div>
                <div style="overflow-x:auto;">
                    <table class="body-stats-table">
                        <thead>
                            <tr>
                                <th style="font-size:11px; text-transform:uppercase;">Metric</th>
                                <th style="font-size:11px; text-transform:uppercase; text-align:right;">Prev</th>
                                <th style="font-size:11px; text-transform:uppercase; text-align:right;">Latest</th>
                                <th style="font-size:11px; text-transform:uppercase; text-align:right;">Change</th>
                            </tr>
                        </thead>
                        <tbody>${rowsHtml}</tbody>
                    </table>
                </div>
            `;
        }

        container.innerHTML = `
            <div class="chart-header">
                <h3 class="chart-title">Progress Since Last InBody Scan</h3>
            </div>
            ${bodyHtml}
        `;
    },

    // --- Chart 3: Historical InBody Progress ---

    renderHistoricalInBodyProgress: function (container) {
        const scans = store.getBodyMetrics()
            .filter(m => m.type === 'inbody')
            .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

        let bodyHtml = '';
        if (scans.length < 2) {
            bodyHtml = `
                <div style="padding: 24px 16px; text-align: center;">
                    <div style="font-size: 24px; margin-bottom: 6px;">📈</div>
                    <div style="font-weight: 600; margin-bottom: 4px;">Requires At Least 2 Scans</div>
                    <div class="text-secondary" style="font-size: 13px;">Log at least two InBody scans to view historical progress from your baseline scan. (Recorded: ${scans.length})</div>
                </div>
            `;
        } else {
            const first = scans[0];
            const latest = scans[scans.length - 1];
            const firstDate = new Date(first.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
            const latestDate = new Date(latest.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
            const totalDays = Math.max(0, Math.round((new Date(latest.timestamp) - new Date(first.timestamp)) / 86400000));

            const metricsToCompare = [
                { label: 'Weight (lbs)', key: 'weight', type: 'weight' },
                { label: 'Lean Body Mass (lbs)', key: 'lean_body_mass', type: 'muscle' },
                { label: 'Body Fat Mass (lbs)', key: 'body_fat_mass', type: 'fat' },
                { label: 'Percent Body Fat (%)', key: 'percent_body_fat', type: 'fat' }
            ];

            let rowsHtml = '';
            metricsToCompare.forEach(m => {
                let pVal = first[m.key];
                let cVal = latest[m.key];
                if (m.isRatio) {
                    if (!pVal && first.lean_body_mass && first.body_fat_mass) {
                        pVal = Math.round((first.lean_body_mass / first.body_fat_mass) * 100) / 100;
                    }
                    if (!cVal && latest.lean_body_mass && latest.body_fat_mass) {
                        cVal = Math.round((latest.lean_body_mass / latest.body_fat_mass) * 100) / 100;
                    }
                }

                const pNum = parseFloat(pVal) || 0;
                const cNum = parseFloat(cVal) || 0;
                if (pNum === 0 && cNum === 0) return;

                const diff = Math.round((cNum - pNum) * 100) / 100;
                let diffClass = 'val-neutral';
                let diffStr = (diff > 0 ? '+' : '') + (m.isRatio ? diff.toFixed(2) : diff.toFixed(1));

                if (diff > 0) {
                    diffClass = m.type === 'fat' ? 'val-loss' : 'val-gain';
                } else if (diff < 0) {
                    diffClass = m.type === 'fat' ? 'val-gain' : 'val-loss';
                } else {
                    diffStr = '0.0';
                }

                rowsHtml += `
                    <tr>
                        <td style="color:var(--text-secondary);">${m.label}</td>
                        <td>${m.isRatio ? pNum.toFixed(2) : pNum.toFixed(1)}</td>
                        <td>${m.isRatio ? cNum.toFixed(2) : cNum.toFixed(1)}</td>
                        <td class="${diffClass}">${diffStr}</td>
                    </tr>
                `;
            });

            bodyHtml = `
                <div class="text-secondary" style="font-size:12px; margin-bottom:12px;">
                    Baseline: ${firstDate} → Current: ${latestDate} (${totalDays} days total across ${scans.length} scans)
                </div>
                <div style="overflow-x:auto;">
                    <table class="body-stats-table">
                        <thead>
                            <tr>
                                <th style="font-size:11px; text-transform:uppercase;">Metric</th>
                                <th style="font-size:11px; text-transform:uppercase; text-align:right;">Baseline</th>
                                <th style="font-size:11px; text-transform:uppercase; text-align:right;">Current</th>
                                <th style="font-size:11px; text-transform:uppercase; text-align:right;">Net</th>
                            </tr>
                        </thead>
                        <tbody>${rowsHtml}</tbody>
                    </table>
                </div>
            `;
        }

        container.innerHTML = `
            <div class="chart-header">
                <h3 class="chart-title">Historical InBody Progress</h3>
            </div>
            ${bodyHtml}
        `;
    },

    // --- Chart 4: LBM / BFM Ratio Trend ---

    renderLbmBfmRatioChart: function (container) {
        const days = this.state.bodyStats.lbmBfmRatioDays;
        const scans = store.getBodyMetrics().filter(m => m.type === 'inbody');

        const cutoff = days > 0 ? Date.now() - (days * 86400000) : 0;
        const filtered = scans.filter(m => new Date(m.timestamp).getTime() >= cutoff);

        const points = [];
        filtered.forEach(m => {
            let r = m.lean_body_mass_body_fat_ratio;
            if ((r === undefined || r === null) && m.lean_body_mass && m.body_fat_mass && m.body_fat_mass > 0) {
                r = Math.round((m.lean_body_mass / m.body_fat_mass) * 100) / 100;
            }
            if (r && !isNaN(r) && r > 0) {
                points.push({
                    t: new Date(m.timestamp).getTime(),
                    y: parseFloat(r),
                    dateStr: new Date(m.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
                });
            }
        });

        const headerHtml = `
            <div class="chart-header">
                <h3 class="chart-title">LBM / BFM Ratio Trend</h3>
                <div class="chart-controls">
                    <select class="chart-select" onchange="app.setLbmBfmRatioRange(parseInt(this.value, 10))">
                        <option value="31" ${days === 31 ? 'selected' : ''}>1 Month</option>
                        <option value="93" ${days === 93 ? 'selected' : ''}>3 Months</option>
                        <option value="186" ${days === 186 ? 'selected' : ''}>6 Months</option>
                        <option value="365" ${days === 365 ? 'selected' : ''}>1 Year</option>
                        <option value="0" ${days === 0 ? 'selected' : ''}>All Time</option>
                    </select>
                </div>
            </div>
        `;

        const svgHtml = this.createSvgChart({
            series: [{
                name: 'LBM/BFM Ratio',
                color: '#00E5FF',
                points: points,
                showTrendline: true,
                unit: ''
            }],
            leftUnit: '',
            emptyMessage: 'No InBody scans with lean and fat mass recorded in this time range.'
        });

        container.innerHTML = headerHtml + svgHtml;
    },

    setLbmBfmRatioRange: function (days) {
        this.state.bodyStats.lbmBfmRatioDays = days;
        const el = document.getElementById('chart-wrapper-lbm_bfm_ratio');
        if (el) this.renderLbmBfmRatioChart(el);
    },

    // --- Chart 5: Total Body Muscle Trends (Toggles at Bottom) ---

    renderTotalBodyMuscleTrends: function (container) {
        const days = this.state.bodyStats.muscleTrendsDays;
        const toggles = this.state.bodyStats.muscleToggles;
        const scans = store.getBodyMetrics().filter(m => m.type === 'inbody');

        const cutoff = days > 0 ? Date.now() - (days * 86400000) : 0;
        const filtered = scans.filter(m => new Date(m.timestamp).getTime() >= cutoff);

        const seriesConfigs = [
            { key: 'smm', field: 'skeletal_muscle_mass', name: 'SMM', color: '#00E676' },
            { key: 'dlm', field: 'dry_lean_mass', name: 'DLM', color: '#00E5FF' },
            { key: 'lbm', field: 'lean_body_mass', name: 'LBM', color: '#FFD740' }
        ];

        const activeSeries = [];
        seriesConfigs.forEach(cfg => {
            if (toggles[cfg.key]) {
                const pts = [];
                filtered.forEach(m => {
                    const val = parseFloat(m[cfg.field]);
                    if (val && !isNaN(val) && val > 0) {
                        pts.push({
                            t: new Date(m.timestamp).getTime(),
                            y: Math.round(val * 10) / 10,
                            dateStr: new Date(m.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
                        });
                    }
                });
                activeSeries.push({
                    name: cfg.name,
                    color: cfg.color,
                    points: pts,
                    showTrendline: true,
                    unit: ' lbs'
                });
            }
        });

        const headerHtml = `
            <div class="chart-header">
                <h3 class="chart-title">Total Body Muscle Trends</h3>
                <div class="chart-controls">
                    <select class="chart-select" onchange="app.setMuscleTrendsRange(parseInt(this.value, 10))">
                        <option value="31" ${days === 31 ? 'selected' : ''}>1 Month</option>
                        <option value="93" ${days === 93 ? 'selected' : ''}>3 Months</option>
                        <option value="186" ${days === 186 ? 'selected' : ''}>6 Months</option>
                        <option value="365" ${days === 365 ? 'selected' : ''}>1 Year</option>
                        <option value="0" ${days === 0 ? 'selected' : ''}>All Time</option>
                    </select>
                </div>
            </div>
        `;

        const chipsHtml = `
            <div class="chart-chips-container" style="margin-top:10px; margin-bottom:0;">
                ${seriesConfigs.map(cfg => `
                    <button type="button" class="chart-chip ${toggles[cfg.key] ? 'active' : ''}" onclick="app.toggleMuscleSeries('${cfg.key}')">
                        <span class="chart-chip-dot" style="background:${cfg.color};"></span>
                        ${cfg.name}
                    </button>
                `).join('')}
            </div>
        `;

        const svgHtml = this.createSvgChart({
            series: activeSeries,
            leftUnit: 'lbs',
            emptyMessage: activeSeries.length === 0 ? 'Select at least one muscle metric below.' : 'No InBody muscle data recorded in this time range.'
        });

        container.innerHTML = headerHtml + svgHtml + chipsHtml;
    },

    setMuscleTrendsRange: function (days) {
        this.state.bodyStats.muscleTrendsDays = days;
        const el = document.getElementById('chart-wrapper-total_body_muscle_trends');
        if (el) this.renderTotalBodyMuscleTrends(el);
    },

    toggleMuscleSeries: function (key) {
        this.state.bodyStats.muscleToggles[key] = !this.state.bodyStats.muscleToggles[key];
        const el = document.getElementById('chart-wrapper-total_body_muscle_trends');
        if (el) this.renderTotalBodyMuscleTrends(el);
    },

    // --- Chart 6: Total Body Composition Trends (Toggles at Bottom) ---

    renderTotalBodyCompositionTrends: function (container) {
        const days = this.state.bodyStats.compositionDays;
        const toggles = this.state.bodyStats.compositionToggles;
        const scans = store.getBodyMetrics().filter(m => m.type === 'inbody');

        const cutoff = days > 0 ? Date.now() - (days * 86400000) : 0;
        const filtered = scans.filter(m => new Date(m.timestamp).getTime() >= cutoff);

        const seriesConfigs = [
            { key: 'lbm', field: 'lean_body_mass', name: 'LBM (lbs)', color: '#B388FF', yAxis: 'left', unit: ' lbs' },
            { key: 'bfm', field: 'body_fat_mass', name: 'BFM (lbs)', color: '#FF5252', yAxis: 'left', unit: ' lbs' },
            { key: 'weight', field: 'weight', name: 'Weight (lbs)', color: '#E0E0E0', yAxis: 'left', unit: ' lbs' },
            { key: 'pbf', field: 'percent_body_fat', name: 'PBF (%)', color: '#FFD740', yAxis: 'right', unit: '%' },
            { key: 'bmi', field: 'bmi', name: 'BMI', color: '#00E5FF', yAxis: 'right', unit: '' }
        ];

        const activeSeries = [];
        let hasRightAxis = false;
        seriesConfigs.forEach(cfg => {
            if (toggles[cfg.key]) {
                if (cfg.yAxis === 'right') hasRightAxis = true;
                const pts = [];
                filtered.forEach(m => {
                    const val = parseFloat(m[cfg.field]);
                    if (val && !isNaN(val) && val > 0) {
                        pts.push({
                            t: new Date(m.timestamp).getTime(),
                            y: Math.round(val * 10) / 10,
                            dateStr: new Date(m.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
                        });
                    }
                });
                activeSeries.push({
                    name: cfg.name,
                    color: cfg.color,
                    points: pts,
                    showTrendline: true,
                    yAxis: cfg.yAxis,
                    unit: cfg.unit
                });
            }
        });

        const headerHtml = `
            <div class="chart-header">
                <h3 class="chart-title">Total Body Composition Trends</h3>
                <div class="chart-controls">
                    <select class="chart-select" onchange="app.setCompositionRange(parseInt(this.value, 10))">
                        <option value="31" ${days === 31 ? 'selected' : ''}>1 Month</option>
                        <option value="93" ${days === 93 ? 'selected' : ''}>3 Months</option>
                        <option value="186" ${days === 186 ? 'selected' : ''}>6 Months</option>
                        <option value="365" ${days === 365 ? 'selected' : ''}>1 Year</option>
                        <option value="0" ${days === 0 ? 'selected' : ''}>All Time</option>
                    </select>
                </div>
            </div>
        `;

        const chipsHtml = `
            <div class="chart-chips-container" style="margin-top:10px; margin-bottom:0;">
                ${seriesConfigs.map(cfg => `
                    <button type="button" class="chart-chip ${toggles[cfg.key] ? 'active' : ''}" onclick="app.toggleCompositionSeries('${cfg.key}')">
                        <span class="chart-chip-dot" style="background:${cfg.color};"></span>
                        ${cfg.name}
                    </button>
                `).join('')}
            </div>
        `;

        const svgHtml = this.createSvgChart({
            series: activeSeries,
            leftUnit: 'lbs',
            rightUnit: '%',
            hasRightAxis: hasRightAxis,
            emptyMessage: activeSeries.length === 0 ? 'Select at least one composition metric below.' : 'No InBody composition data recorded in this time range.'
        });

        container.innerHTML = headerHtml + svgHtml + chipsHtml;
    },

    setCompositionRange: function (days) {
        this.state.bodyStats.compositionDays = days;
        const el = document.getElementById('chart-wrapper-total_body_composition_trends');
        if (el) this.renderTotalBodyCompositionTrends(el);
    },

    toggleCompositionSeries: function (key) {
        this.state.bodyStats.compositionToggles[key] = !this.state.bodyStats.compositionToggles[key];
        const el = document.getElementById('chart-wrapper-total_body_composition_trends');
        if (el) this.renderTotalBodyCompositionTrends(el);
    },

    // --- Chart 7: Segmental Body Mass Composition ---

    renderSegmentalComposition: function (container) {
        const scans = store.getBodyMetrics()
            .filter(m => m.type === 'inbody')
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

        if (scans.length === 0) {
            container.innerHTML = `
                <div class="chart-header">
                    <h3 class="chart-title">Segmental Composition</h3>
                </div>
                <div style="padding: 24px 16px; text-align: center;">
                    <div style="font-size: 24px; margin-bottom: 6px;">🧍‍♂️</div>
                    <div style="font-weight: 600; margin-bottom: 4px;">No InBody Scans Recorded</div>
                    <div class="text-secondary" style="font-size: 13px;">Log an InBody scan above to view segmental muscle and fat distribution on the character infographic.</div>
                </div>
            `;
            return;
        }

        let scanId = this.state.bodyStats.segmentalScanId;
        let selectedIdx = scans.findIndex(s => s.id === scanId);
        if (selectedIdx === -1) {
            selectedIdx = 0;
            this.state.bodyStats.segmentalScanId = scans[0].id;
        }
        const currScan = scans[selectedIdx];
        const prevScan = selectedIdx < scans.length - 1 ? scans[selectedIdx + 1] : null;
        const mode = this.state.bodyStats.segmentalMode || 'values';

        const headerHtml = `
            <div class="chart-header">
                <h3 class="chart-title">Segmental Composition</h3>
                <div class="chart-controls">
                    <select class="chart-select" onchange="app.setSegmentalScan(this.value)">
                        ${scans.map((s, idx) => {
                            const dStr = new Date(s.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
                            return `<option value="${s.id}" ${idx === selectedIdx ? 'selected' : ''}>${dStr} (${s.weight} lbs)${idx === 0 ? ' - Latest' : ''}</option>`;
                        }).join('')}
                    </select>
                    <select class="chart-select" onchange="app.setSegmentalMode(this.value)">
                        <option value="values" ${mode === 'values' ? 'selected' : ''}>Values (lbs)</option>
                        <option value="pct_change" ${mode === 'pct_change' ? 'selected' : ''}>% Change</option>
                        <option value="ratio" ${mode === 'ratio' ? 'selected' : ''}>Ratio</option>
                    </select>
                </div>
            </div>
        `;

        const segments = [
            { id: 'right-arm', name: 'Right Arm', leanKey: 'right_arm_lean_mass', fatKey: 'right_arm_fat_mass', ratioKey: 'right_arm_muscle_fat_ratio' },
            { id: 'left-arm', name: 'Left Arm', leanKey: 'left_arm_lean_mass', fatKey: 'left_arm_fat_mass', ratioKey: 'left_arm_muscle_fat_ratio' },
            { id: 'trunk', name: 'Trunk', leanKey: 'trunk_lean_mass', fatKey: 'trunk_fat_mass', ratioKey: 'trunk_muscle_fat_ratio' },
            { id: 'right-leg', name: 'Right Leg', leanKey: 'right_leg_lean_mass', fatKey: 'right_leg_fat_mass', ratioKey: 'right_leg_muscle_fat_ratio' },
            { id: 'left-leg', name: 'Left Leg', leanKey: 'left_leg_lean_mass', fatKey: 'left_leg_fat_mass', ratioKey: 'left_leg_muscle_fat_ratio' }
        ];

        const renderCalloutRows = (seg) => {
            const cLean = parseFloat(currScan[seg.leanKey]) || 0;
            const cFat = parseFloat(currScan[seg.fatKey]) || 0;
            let cRatio = currScan[seg.ratioKey];
            if (!cRatio && cLean > 0 && cFat > 0) {
                cRatio = Math.round((cLean / cFat) * 100) / 100;
            }

            if (mode === 'values') {
                return `
                    <div class="callout-row"><span class="callout-label">Lean</span><span class="callout-val">${cLean.toFixed(1)} lbs</span></div>
                    <div class="callout-row"><span class="callout-label">Fat</span><span class="callout-val">${cFat.toFixed(1)} lbs</span></div>
                `;
            } else if (mode === 'ratio') {
                return `
                    <div class="callout-row"><span class="callout-label">Ratio</span><span class="callout-val" style="color:var(--primary-color); font-weight:800;">${cRatio ? cRatio.toFixed(2) : '--'}</span></div>
                `;
            } else {
                if (!prevScan) {
                    return `<div class="callout-row"><span class="callout-label" style="font-style:italic;">(Baseline)</span></div>`;
                }
                const pLean = parseFloat(prevScan[seg.leanKey]) || 0;
                const pFat = parseFloat(prevScan[seg.fatKey]) || 0;

                const leanPct = pLean > 0 ? Math.round(((cLean - pLean) / pLean) * 1000) / 10 : 0;
                const fatPct = pFat > 0 ? Math.round(((cFat - pFat) / pFat) * 1000) / 10 : 0;

                const leanColor = leanPct >= 0 ? '#00E676' : '#FF5252';
                const fatColor = fatPct <= 0 ? '#00E676' : '#FF5252';

                return `
                    <div class="callout-row"><span class="callout-label">Lean</span><span class="callout-val" style="color:${leanColor};">${leanPct > 0 ? '+' : ''}${leanPct.toFixed(1)}%</span></div>
                    <div class="callout-row"><span class="callout-label">Fat</span><span class="callout-val" style="color:${fatColor};">${fatPct > 0 ? '+' : ''}${fatPct.toFixed(1)}%</span></div>
                `;
            }
        };

        const calloutsHtml = segments.map(seg => `
            <div class="infographic-callout callout-${seg.id}">
                <div class="callout-title">${seg.name}</div>
                ${renderCalloutRows(seg)}
            </div>
        `).join('');

        const totLean = parseFloat(currScan.lean_body_mass) || 0;
        const totFat = parseFloat(currScan.body_fat_mass) || 0;
        const totRatio = currScan.lean_body_mass_body_fat_ratio || (totLean > 0 && totFat > 0 ? (Math.round((totLean / totFat) * 100) / 100) : null);

        let wholeBodyContent = '';
        if (mode === 'values') {
            wholeBodyContent = `
                <div class="flex-row justify-between" style="font-size:12px;">
                    <span>Total LBM: <strong>${totLean.toFixed(1)} lbs</strong></span>
                    <span>Total BFM: <strong>${totFat.toFixed(1)} lbs</strong></span>
                    <span>Weight: <strong>${currScan.weight} lbs</strong></span>
                </div>
            `;
        } else if (mode === 'ratio') {
            wholeBodyContent = `
                <div class="flex-row justify-between" style="font-size:12px;">
                    <span>Whole Body LBM / BFM Ratio: <strong style="color:var(--primary-color);">${totRatio ? totRatio.toFixed(2) : '--'}</strong></span>
                </div>
            `;
        } else {
            if (!prevScan) {
                wholeBodyContent = `<div style="font-size:12px; color:var(--text-secondary); text-align:center;">Baseline Scan (No previous scan to compare)</div>`;
            } else {
                const pTotLean = parseFloat(prevScan.lean_body_mass) || 0;
                const pTotFat = parseFloat(prevScan.body_fat_mass) || 0;
                const leanPct = pTotLean > 0 ? Math.round(((totLean - pTotLean) / pTotLean) * 1000) / 10 : 0;
                const fatPct = pTotFat > 0 ? Math.round(((totFat - pTotFat) / pTotFat) * 1000) / 10 : 0;
                const leanColor = leanPct >= 0 ? '#00E676' : '#FF5252';
                const fatColor = fatPct <= 0 ? '#00E676' : '#FF5252';
                wholeBodyContent = `
                    <div class="flex-row justify-between" style="font-size:12px;">
                        <span>LBM Change: <strong style="color:${leanColor};">${leanPct > 0 ? '+' : ''}${leanPct.toFixed(1)}%</strong></span>
                        <span>BFM Change: <strong style="color:${fatColor};">${fatPct > 0 ? '+' : ''}${fatPct.toFixed(1)}%</strong></span>
                    </div>
                `;
            }
        }

        const graphicHtml = `
            <div class="infographic-wrapper">
                <img src="img/character_body.png" class="infographic-bg-img" alt="Character Body Composition">
                ${calloutsHtml}
            </div>
            <div class="card" style="margin-top:8px; padding:10px 14px; background:var(--surface-highlight);">
                <div style="font-size:11px; text-transform:uppercase; color:var(--text-secondary); margin-bottom:4px; font-weight:700;">Whole Body Summary</div>
                ${wholeBodyContent}
            </div>
        `;

        container.innerHTML = headerHtml + graphicHtml;
    },

    setSegmentalScan: function (id) {
        this.state.bodyStats.segmentalScanId = id;
        const el = document.getElementById('chart-wrapper-segmental_composition');
        if (el) this.renderSegmentalComposition(el);
    },

    setSegmentalMode: function (mode) {
        this.state.bodyStats.segmentalMode = mode;
        const el = document.getElementById('chart-wrapper-segmental_composition');
        if (el) this.renderSegmentalComposition(el);
    },

    // --- Chart 8: Body Measurement Trends (Toggles & Units at Bottom) ---

    renderBodyMeasurementTrends: function (container) {
        const days = this.state.bodyStats.measurementDays;
        const unit = (this.state.bodyStats.measurementUnit === 'cm') ? 'cm' : 'in';
        const isCm = (unit === 'cm');
        const toggles = this.state.bodyStats.measurementToggles;
        const metrics = store.getBodyMetrics().filter(m => m.type === 'manual_measurements');

        const cutoff = days > 0 ? Date.now() - (days * 86400000) : 0;
        const filtered = metrics.filter(m => new Date(m.timestamp).getTime() >= cutoff);

        const fields = [
            { key: 'waist', label: 'Waist', color: '#00E676' },
            { key: 'hip', label: 'Hip', color: '#00E5FF' },
            { key: 'chest', label: 'Chest', color: '#FFD740' },
            { key: 'neck', label: 'Neck', color: '#B388FF' },
            { key: 'shoulder', label: 'Shoulder', color: '#FF5252' },
            { key: 'left_bicep', label: 'L Bicep', color: '#69F0AE' },
            { key: 'right_bicep', label: 'R Bicep', color: '#40C4FF' },
            { key: 'left_forearm', label: 'L Forearm', color: '#FFAB40' },
            { key: 'right_forearm', label: 'R Forearm', color: '#E040FB' },
            { key: 'left_thigh', label: 'L Thigh', color: '#EEFF41' },
            { key: 'right_thigh', label: 'R Thigh', color: '#64FFDA' },
            { key: 'left_calf', label: 'L Calf', color: '#FF6E40' },
            { key: 'right_calf', label: 'R Calf', color: '#EA80FC' }
        ];

        const activeSeries = [];
        fields.forEach(f => {
            if (toggles[f.key]) {
                const pts = [];
                filtered.forEach(m => {
                    const val = parseFloat(m[f.key + '_' + unit]);
                    if (val && !isNaN(val) && val > 0) {
                        pts.push({
                            t: new Date(m.timestamp).getTime(),
                            y: val,
                            dateStr: new Date(m.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
                        });
                    }
                });
                if (pts.length > 0) {
                    activeSeries.push({
                        name: f.label,
                        color: f.color,
                        points: pts,
                        showTrendline: true,
                        unit: ' ' + unit
                    });
                }
            }
        });

        const headerHtml = `
            <div class="chart-header">
                <h3 class="chart-title">Body Measurement Trends</h3>
                <div class="chart-controls">
                    <select class="chart-select" onchange="app.setMeasurementRange(parseInt(this.value, 10))">
                        <option value="31" ${days === 31 ? 'selected' : ''}>1 Month</option>
                        <option value="93" ${days === 93 ? 'selected' : ''}>3 Months</option>
                        <option value="186" ${days === 186 ? 'selected' : ''}>6 Months</option>
                        <option value="365" ${days === 365 ? 'selected' : ''}>1 Year</option>
                        <option value="0" ${days === 0 ? 'selected' : ''}>All Time</option>
                    </select>
                </div>
            </div>
        `;

        const bottomControlsHtml = `
            <div class="flex-row align-center justify-between" style="margin-top:10px; margin-bottom:8px;">
                <span class="text-secondary" style="font-size:11px; text-transform:uppercase; font-weight:700;">Metrics &amp; Unit:</span>
                <button type="button" class="btn-unit-toggle" onclick="app.toggleMeasurementUnit()">
                    <span class="unit-opt ${!isCm ? 'active' : ''}">in</span>/<span class="unit-opt ${isCm ? 'active' : ''}">cm</span>
                </button>
            </div>
            <div class="chart-chips-container" style="margin-bottom:0;">
                ${fields.map(f => `
                    <button type="button" class="chart-chip ${toggles[f.key] ? 'active' : ''}" onclick="app.toggleMeasurementSeries('${f.key}')">
                        <span class="chart-chip-dot" style="background:${f.color};"></span>
                        ${f.label}
                    </button>
                `).join('')}
            </div>
        `;

        const svgHtml = this.createSvgChart({
            series: activeSeries,
            leftUnit: unit,
            emptyMessage: metrics.length === 0 ? 'No manual measurements recorded yet. Use "Manual Measurements" above to log circumferences.' : (activeSeries.length === 0 ? 'Select at least one measurement chip below.' : 'No data recorded in this time range.')
        });

        container.innerHTML = headerHtml + svgHtml + bottomControlsHtml;
    },

    toggleMeasurementUnit: function () {
        const next = (this.state.bodyStats.measurementUnit === 'cm') ? 'in' : 'cm';
        this.setMeasurementUnit(next);
    },

    setMeasurementRange: function (days) {
        this.state.bodyStats.measurementDays = days;
        const el = document.getElementById('chart-wrapper-body_measurement_trends');
        if (el) this.renderBodyMeasurementTrends(el);
    },

    setMeasurementUnit: function (unit) {
        this.state.bodyStats.measurementUnit = (unit === 'cm') ? 'cm' : 'in';
        const el = document.getElementById('chart-wrapper-body_measurement_trends');
        if (el) this.renderBodyMeasurementTrends(el);
    },

    toggleMeasurementSeries: function (key) {
        this.state.bodyStats.measurementToggles[key] = !this.state.bodyStats.measurementToggles[key];
        const el = document.getElementById('chart-wrapper-body_measurement_trends');
        if (el) this.renderBodyMeasurementTrends(el);
    },



    // --- Deletion Handlers (Fix 21: single definitions, async confirmDialog) ---

    confirmDeleteRoutine: async function (id) {
        const routine = store.getRoutines().find(r => r.id === id);
        const ok = await this.confirmDialog({
            title: 'Delete routine?',
            message: `Delete "${routine ? routine.name : 'this routine'}"? Past workout logs will not be deleted.`,
            confirmLabel: 'Delete',
            danger: true
        });
        if (ok) {
            store.deleteRoutine(id);
            if (store.data.defaultRoutineId === id) store.setDefaultRoutine(null);
            this.renderRoutines();
            if (this.currentView === 'routine-detail' && this.state.activeRoutineId === id) {
                this.navigateTo('workouts');
            }
            this.toast('Routine deleted');
        }
    },

    confirmDeleteWorkout: async function (routineId, workoutId) {
        const routine = store.getRoutines().find(r => r.id === routineId);
        const workout = routine ? routine.workouts.find(w => w.id === workoutId) : null;
        const ok = await this.confirmDialog({
            title: 'Delete workout day?',
            message: `Remove "${workout ? workout.name : 'this workout day'}" from this routine?`,
            confirmLabel: 'Delete',
            danger: true
        });
        if (ok) {
            store.deleteWorkout(routineId, workoutId);
            this.openRoutineDetail(routineId, true);
            this.toast('Workout day deleted');
        }
    },

    confirmRemoveExercise: async function (routineId, workoutId, exIndex) {
        const workout = this.getCurrentPlanWorkout();
        const exItem = workout && workout.exercises[exIndex];
        const exId = typeof exItem === 'string' ? exItem : (exItem && exItem.id);
        const exName = this.formatShortExerciseName(exId, exItem && exItem.name);

        const ok = await this.confirmDialog({
            title: 'Remove exercise?',
            message: `Remove "${exName}" from this workout plan?`,
            confirmLabel: 'Remove',
            danger: true
        });
        if (ok) {
            if (routineId === '__unique__') {
                this.state.uniqueWorkout.exercises.splice(exIndex, 1);
            } else {
                store.removeExerciseFromWorkout(routineId, workoutId, exIndex);
            }
            const updated = this.getCurrentPlanWorkout();
            if (updated) this.renderWorkoutPlan(updated);
        }
    },

    confirmDeleteGlobalExercise: async function (id) {
        const ex = store.getExercises().find(e => e.id === id);
        const ok = await this.confirmDialog({
            title: 'Delete exercise?',
            message: `Delete "${ex ? store.getExerciseShortName(ex) : 'this exercise'}" from your Exercise Library? Existing workout logs keep their history.`,
            confirmLabel: 'Delete',
            danger: true
        });
        if (ok) {
            store.deleteExercise(id);
            closeModal();
            this.renderExerciseDatabase();
            this.toast('Exercise deleted');
        }
    },

    // --- Pointer-Event Touch Reordering (Fix 19: works on touch + mouse, moves supersets as a unit) ---

    attachTouchReorder: function (unitEl, containerEl, mode) {
        const handle = unitEl.querySelector('.drag-handle');
        if (!handle) return;

        let active = false;
        let activePointerId = null;

        const onMove = (e) => {
            if (!active || (activePointerId !== null && e.pointerId !== activePointerId)) return;
            if (e.cancelable) e.preventDefault();

            const viewport = document.getElementById('app-viewport');
            if (viewport) {
                const vpRect = viewport.getBoundingClientRect();
                if (e.clientY < vpRect.top + 60) viewport.scrollTop -= 12;
                else if (e.clientY > vpRect.bottom - 60) viewport.scrollTop += 12;
            }

            const siblings = Array.from(containerEl.querySelectorAll(':scope > .draggable-unit'));
            for (const sib of siblings) {
                if (sib === unitEl) continue;
                const rect = sib.getBoundingClientRect();
                const midY = rect.top + rect.height / 2;
                if (e.clientY < midY && (unitEl.compareDocumentPosition(sib) & Node.DOCUMENT_POSITION_PRECEDING)) {
                    containerEl.insertBefore(unitEl, sib);
                    break;
                } else if (e.clientY > midY && (unitEl.compareDocumentPosition(sib) & Node.DOCUMENT_POSITION_FOLLOWING)) {
                    containerEl.insertBefore(unitEl, sib.nextSibling);
                    break;
                }
            }
        };

        const finishDrag = (e) => {
            if (!active || (activePointerId !== null && e.pointerId !== undefined && e.pointerId !== activePointerId)) return;
            active = false;
            activePointerId = null;
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', finishDrag);
            window.removeEventListener('pointercancel', finishDrag);
            unitEl.classList.remove('touch-dragging');

            const orderedUnits = Array.from(containerEl.querySelectorAll(':scope > .draggable-unit'));
            const newFlatOrder = [];
            orderedUnits.forEach(u => {
                const indices = (u.dataset.indices || '').split(',').map(n => parseInt(n, 10)).filter(n => !isNaN(n));
                newFlatOrder.push(...indices);
            });

            if (mode === 'plan') {
                const workout = this.getCurrentPlanWorkout();
                if (!workout) return;
                const current = workout.exercises || [];
                if (newFlatOrder.length === current.length && newFlatOrder.some((v, idx) => v !== idx)) {
                    const reordered = newFlatOrder.map(oldIdx => current[oldIdx]);
                    if (this.state.activeRoutineId === '__unique__') {
                        this.state.uniqueWorkout.exercises = reordered;
                    } else {
                        store.setWorkoutExercises(this.state.activeRoutineId, workout.id, reordered);
                    }
                    this.renderWorkoutPlan(this.getCurrentPlanWorkout());
                }
            } else if (mode === 'active') {
                if (!this.activeLog) return;
                const current = this.activeLog.exercises || [];
                if (newFlatOrder.length === current.length && newFlatOrder.some((v, idx) => v !== idx)) {
                    this.activeLog.exercises = newFlatOrder.map(oldIdx => current[oldIdx]);
                    store.saveActiveSession(this.activeLog);
                    this.renderActiveSession();
                }
            }
        };

        handle.addEventListener('pointerdown', (e) => {
            if (e.button !== undefined && e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            active = true;
            activePointerId = e.pointerId;
            unitEl.classList.add('touch-dragging');
            window.addEventListener('pointermove', onMove, { passive: false });
            window.addEventListener('pointerup', finishDrag);
            window.addEventListener('pointercancel', finishDrag);
        });
    },

    // --- Export, Import & Data Management Page (Fixes 6, 7, 20, 21) ---

    executeExport: function (type = 'full') {
        let json;
        let filename;
        const date = new Date().toISOString().slice(0, 10);

        if (type === 'full') {
            if (!store.data.userSettings) store.data.userSettings = {};
            store.data.userSettings.lastFullBackupAt = new Date().toISOString();
            store.save();
            json = store.exportJSON();
            filename = `IronLog_Full_Backup_${date}.json`;
        } else {
            json = store.exportDomain(type);
            filename = `IronLog_${type.charAt(0).toUpperCase() + type.slice(1)}_${date}.json`;
        }

        if (!json) {
            this.toast('No data found for this category.');
            return;
        }

        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
        closeModal();
        if (this.currentView === 'data') this.renderDataManagement();
        if (this.currentView === 'dashboard') this.renderDashboard();
        this.toast(type === 'full' ? 'Full backup downloaded' : 'Export downloaded');
    },

    shareRoutine: function (routineId) {
        const json = store.exportRoutineJSON(routineId);
        if (!json) {
            this.toast('Unable to export routine.');
            return;
        }
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const routine = store.getRoutines().find(r => r.id === routineId);
        a.href = url;
        a.download = `IronLog_Routine_${routine ? routine.name.replace(/\s+/g, '_') : 'Export'}.json`;
        a.click();
        URL.revokeObjectURL(url);
        this.toast('Routine file downloaded');
    },

    importData: function (input) {
        if (!input || !input.files || !input.files[0]) {
            const fileInput = document.getElementById('importFile');
            if (fileInput) fileInput.click();
            return;
        }
        const file = input.files[0];
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const summary = store.getBackupSummary(e.target.result);
                if (!summary) throw new Error('Invalid file format');

                if (summary.type === 'legacy_full' || summary.type === 'ironlog_full_v1') {
                    this.showRestoreOptionsModal(summary);
                } else {
                    const result = store.importJSON(e.target.result);
                    this.handleImportResult(result);
                }
            } catch (err) {
                console.error(err);
                this.toast('Invalid file format or corrupted JSON.');
            }
            input.value = '';
        };
        reader.readAsText(file);
    },

    showRestoreOptionsModal: function (summary) {
        const modal = document.getElementById('modal-overlay');
        modal.classList.remove('modal-fullscreen');
        const content = document.getElementById('modal-content');
        this.pendingRestoreData = summary.rawData;

        content.innerHTML = `
            <h2 style="font-size: 18px; margin-bottom: 8px;">Restore Options</h2>
            <p class="text-secondary" style="font-size: 14px; margin-bottom: 16px;">Choose how you want to restore this backup.</p>

            <div class="card" style="background: var(--bg-color); margin-bottom: 16px; padding: 12px;">
                <div style="font-size: 12px; color: var(--primary-color); font-weight: bold; margin-bottom: 8px;">BACKUP CONTENTS</div>
                <ul style="list-style: none; padding: 0; font-size: 14px; margin: 0;">
                    ${summary.counts.exercises > 0 ? `<li><label class="flex-row align-center" style="gap:8px; min-height: 36px;"><input type="checkbox" id="restore-chk-exercises" checked> ${summary.counts.exercises} Exercises</label></li>` : ''}
                    ${summary.counts.routines > 0 ? `<li><label class="flex-row align-center" style="gap:8px; min-height: 36px;"><input type="checkbox" id="restore-chk-routines" checked> ${summary.counts.routines} Routines</label></li>` : ''}
                    ${summary.counts.workouts > 0 ? `<li><label class="flex-row align-center" style="gap:8px; min-height: 36px;"><input type="checkbox" id="restore-chk-workouts" checked> ${summary.counts.workouts} Workout logs</label></li>` : ''}
                    ${summary.counts.bodyMetrics > 0 ? `<li><label class="flex-row align-center" style="gap:8px; min-height: 36px;"><input type="checkbox" id="restore-chk-bodyMetrics" checked> ${summary.counts.bodyMetrics} Body metrics</label></li>` : ''}
                </ul>
            </div>

            <div class="flex-col" style="gap: 10px;">
                <button class="btn btn-primary" onclick="app.executeSelectiveMerge()">Smart Merge Selected</button>
                <div style="border-top: 1px solid var(--border-color); margin: 4px 0;"></div>
                <button class="btn btn-danger" onclick="app.executeFullOverwrite()">Full Overwrite (Replace All)</button>
                <button class="btn" onclick="closeModal()">Cancel</button>
            </div>
        `;
        modal.classList.remove('hidden');
    },

    // Fix 7: Import exercises BEFORE routines & workouts with shared exercise ID map, and preserve defaultRoutineId
    executeSelectiveMerge: function () {
        try {
            const data = this.pendingRestoreData;
            if (!data) {
                this.toast('No restore data found. Please select the file again.');
                return;
            }

            const options = {
                exercises: document.getElementById('restore-chk-exercises')?.checked || false,
                routines: document.getElementById('restore-chk-routines')?.checked || false,
                workouts: document.getElementById('restore-chk-workouts')?.checked || false,
                bodyMetrics: document.getElementById('restore-chk-bodyMetrics')?.checked || false
            };

            const idMap = store.buildExerciseImportMap(data.exercises || []);
            const orderedDomains = ['exercises', 'routines', 'workouts', 'bodyMetrics'];
            let totalAdded = 0;
            let totalSkipped = 0;
            const domainsImported = [];

            orderedDomains.forEach(domain => {
                if (options[domain] && Array.isArray(data[domain])) {
                    const result = store.mergeDomainData(domain, data[domain], idMap);
                    if (result.success) {
                        totalAdded += result.addedCount;
                        totalSkipped += result.skippedCount;
                        domainsImported.push(domain);
                    }
                }
            });

            if (domainsImported.length === 0) {
                this.toast('Select at least one category to import.');
                return;
            }

            // Preserve defaultRoutineId if none currently set and it points to an imported routine
            if (!store.data.defaultRoutineId && data.defaultRoutineId) {
                if (store.data.routines.some(r => r.id === data.defaultRoutineId)) {
                    store.setDefaultRoutine(data.defaultRoutineId);
                }
            }

            this.pendingRestoreData = null;
            closeModal();
            this.refreshCurrentView();
            this.toast(`Merged ${totalAdded} items (${totalSkipped} duplicates skipped)`);
        } catch (err) {
            console.error(err);
            this.toast('Merge failed.');
        }
    },

    executeFullOverwrite: async function () {
        const ok = await this.confirmDialog({
            title: 'Overwrite all data?',
            message: 'This will replace ALL current exercises, routines, logs, and metrics with the backup file. This cannot be undone.',
            confirmLabel: 'Overwrite all',
            danger: true
        });
        if (!ok) return;

        try {
            const data = this.pendingRestoreData;
            if (!data) {
                this.toast('No restore data found.');
                return;
            }
            const result = store.importJSON({ type: 'ironlog_full_v1', payload: data });
            if (result.success) {
                this.pendingRestoreData = null;
                closeModal();
                this.toast('Database restored! Reloading...');
                setTimeout(() => window.location.reload(), 600);
            } else {
                this.toast('Restore failed: ' + result.error);
            }
        } catch (err) {
            console.error(err);
            this.toast('Restore failed.');
        }
    },

    handleImportResult: function (result) {
        if (result.success) {
            if (result.type === 'full') {
                this.toast('Database restored! Reloading...');
                setTimeout(() => window.location.reload(), 600);
            } else if (result.type === 'domain') {
                this.toast(`Imported ${result.addedCount} ${result.domain} (${result.skippedCount} skipped)`);
                this.refreshCurrentView();
            } else if (result.type === 'routine') {
                this.toast(`Imported routine: ${result.routineName}`);
                this.renderRoutines();
                this.refreshCurrentView();
            }
        } else {
            this.toast(`Import failed: ${result.error}`);
        }
    },

    showDataManagement: function () {
        this.navigateTo('data');
    },

    updateDefaultRestSeconds: function (val) {
        const num = Math.max(0, parseInt(val, 10) || 0);
        if (!store.data.userSettings) store.data.userSettings = {};
        store.data.userSettings.defaultRestSeconds = num;
        store.save();
        this.toast(num === 0 ? 'Default rest timer disabled' : `Default rest set to ${num}s`);
    },

    renderDataManagement: function () {
        const container = document.getElementById('data-management-content');
        if (!container) return;

        const settings = store.data.userSettings || {};
        let backupLabel = 'Never';
        if (settings.lastFullBackupAt) {
            const d = new Date(settings.lastFullBackupAt);
            const dateStr = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
            const daysAgo = Math.floor((Date.now() - d.getTime()) / 86400000);
            const rel = daysAgo <= 0 ? 'today' : `${daysAgo} day${daysAgo === 1 ? '' : 's'} ago`;
            backupLabel = `${dateStr} (${rel})`;
        }

        const defaultRest = settings.defaultRestSeconds ?? 90;
        const persistStatus = settings.persisted === true
            ? 'Protected (Persistent storage granted)'
            : 'Browser localStorage (Back up regularly)';

        container.innerHTML = `
            <div class="card">
                <h2 style="font-size: 17px; margin-bottom: 4px;">Backup Data</h2>
                <p class="text-secondary" style="font-size: 13px; margin-bottom: 10px;">Last full backup: <strong style="color: var(--text-primary);">${this.escapeHtml(backupLabel)}</strong></p>
                <div class="text-secondary" style="font-size: 12px; margin-bottom: 14px;">Storage: ${this.escapeHtml(persistStatus)}</div>

                <div class="flex-col" style="gap: 8px;">
                    <button class="btn btn-primary" style="width: 100%;" onclick="app.executeExport('full')">Full Backup (Everything)</button>
                    <div class="flex-row" style="gap: 8px;">
                        <button class="btn btn-secondary btn-sm" style="flex: 1;" onclick="app.executeExport('workouts')">Logs Only</button>
                        <button class="btn btn-secondary btn-sm" style="flex: 1;" onclick="app.executeExport('routines')">Routines Only</button>
                    </div>
                    <div class="flex-row" style="gap: 8px;">
                        <button class="btn btn-secondary btn-sm" style="flex: 1;" onclick="app.executeExport('exercises')">Exercises Only</button>
                        <button class="btn btn-secondary btn-sm" style="flex: 1;" onclick="app.executeExport('bodyMetrics')">Body Metrics</button>
                    </div>
                </div>
            </div>

            <div class="card">
                <h2 style="font-size: 17px; margin-bottom: 6px;">Restore Data</h2>
                <p class="text-secondary" style="font-size: 13px; margin-bottom: 14px;">Import a full backup, domain export, or shared routine file.</p>
                <div class="flex-col" style="gap: 8px;">
                    <button class="btn btn-primary" style="width: 100%;" onclick="document.getElementById('importFile').click()">Select Restore File</button>
                    <button class="btn btn-secondary btn-sm" style="width: 100%;" onclick="app.restoreLibrary()">Restore Default Exercise Library</button>
                </div>
            </div>

            <div class="card">
                <h2 style="font-size: 17px; margin-bottom: 6px;">Workout Defaults</h2>
                <div class="flex-row justify-between align-center" style="gap: 12px;">
                    <div>
                        <div style="font-size: 14px; font-weight: 600;">Default Rest Timer</div>
                        <div class="text-secondary" style="font-size: 12px;">Used unless overridden per exercise</div>
                    </div>
                    <select style="width: 120px;" onchange="app.updateDefaultRestSeconds(this.value)">
                        ${[0, 30, 60, 90, 120, 150, 180, 240].map(sec => `<option value="${sec}" ${Number(defaultRest) === sec ? 'selected' : ''}>${sec === 0 ? 'Off' : `${sec}s`}</option>`).join('')}
                    </select>
                </div>
            </div>
        `;
    },

    // --- Navigation Shell, Header & Session Pill (Fixes 3, 20, 32) ---

    refreshCurrentView: function () {
        if (this.currentView === 'dashboard') this.renderDashboard();
        if (this.currentView === 'workout-selection') this.renderWorkoutSelection();
        if (this.currentView === 'workouts') this.renderRoutines();
        if (this.currentView === 'exercises') this.renderExerciseDatabase();
        if (this.currentView === 'personal-bests') this.renderPersonalBests();
        if (this.currentView === 'calendar') this.renderCalendar();
        if (this.currentView === 'inbody') this.renderBodyMetrics();
        if (this.currentView === 'data') this.renderDataManagement();
    },

    getTabForView: function (viewId) {
        if (viewId === 'dashboard') return 'dashboard';
        if (viewId === 'workout-selection') return 'workout-selection';
        if (viewId === 'workout-plan') {
            if (this.state.planOpenedFrom === 'dashboard') return 'dashboard';
            if (this.state.planOpenedFrom === 'workout-selection' || this.state.activeRoutineId === '__unique__') return 'workout-selection';
            return 'more';
        }
        if (viewId === 'calendar' || viewId === 'log-detail') {
            if (viewId === 'log-detail' && this.state.logOpenedFrom === 'dashboard') return 'dashboard';
            return 'calendar';
        }
        if (viewId === 'inbody') return 'inbody';
        return 'more';
    },

    syncSessionPill: function () {
        const pill = document.getElementById('active-session-pill');
        const pillName = document.getElementById('session-pill-name');
        const pillTimer = document.getElementById('session-pill-timer');
        const showPill = !!(this.activeLog && this.currentView !== 'active-workout');

        if (pill) {
            pill.classList.toggle('hidden', !showPill);
        }
        document.body.classList.toggle('has-session-pill', showPill);
        document.body.classList.toggle('in-active-workout', this.currentView === 'active-workout');

        if (showPill && this.activeLog) {
            if (pillName) pillName.textContent = this.activeLog.name || 'Workout in progress';
            if (pillTimer) pillTimer.textContent = `Elapsed ${this.formatElapsedFromStart(this.activeLog.start_time)}`;
        }
    },

    updateAppChrome: function (viewId) {
        const header = document.getElementById('app-header');
        const leftEl = document.getElementById('app-header-left');
        const titleEl = document.getElementById('app-header-title');
        const rightEl = document.getElementById('app-header-right');
        const tabBar = document.getElementById('bottom-tab-bar');

        const isActiveWorkout = viewId === 'active-workout';
        if (header) header.classList.toggle('hidden', isActiveWorkout);
        if (tabBar) tabBar.classList.toggle('hidden', isActiveWorkout);

        // Highlight active tab
        const activeTab = this.getTabForView(viewId);
        document.querySelectorAll('#bottom-tab-bar .tab-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tab === activeTab);
        });

        this.syncSessionPill();
        if (isActiveWorkout || !titleEl || !leftEl || !rightEl) return;

        let title = 'IronLog';
        let backAction = null;
        let rightHtml = '';

        switch (viewId) {
            case 'dashboard':
                title = 'Home';
                break;
            case 'workout-selection':
                title = 'Start Workout';
                break;
            case 'calendar':
                title = 'History';
                break;
            case 'inbody':
                title = 'Body Metrics';
                break;
            case 'more':
                title = 'More';
                break;
            case 'workouts':
                title = 'Routines';
                backAction = "app.navigateTo('more')";
                break;
            case 'routine-detail': {
                const routine = store.getRoutines().find(r => r.id === this.state.activeRoutineId);
                title = routine ? routine.name : 'Routine';
                backAction = "app.navigateTo('workouts')";
                const isDef = routine && store.data.defaultRoutineId === routine.id;
                rightHtml = `
                    <button class="header-icon-btn" style="color: ${isDef ? '#FFD700' : 'var(--text-secondary)'}; font-size: 20px;"
                        onclick="app.toggleDefaultRoutineHeader()" aria-label="Toggle default routine">${isDef ? '★' : '☆'}</button>
                    ${routine ? `<button class="header-icon-btn" onclick="app.showRoutineRowActions('${routine.id}')" aria-label="Routine options">⋯</button>` : ''}
                `;
                break;
            }
            case 'workout-plan': {
                const workout = this.getCurrentPlanWorkout();
                title = workout ? workout.name : 'Workout Plan';
                backAction = 'app.goBackFromWorkoutPlan()';
                break;
            }
            case 'log-detail': {
                title = this.state.viewingLog ? this.state.viewingLog.name : 'Workout Log';
                backAction = 'app.goBackFromLogDetail()';
                rightHtml = `<button class="header-icon-btn" onclick="app.showLogDetailActions()" aria-label="Log options">⋯</button>`;
                break;
            }
            case 'exercises':
                title = 'Exercise Library';
                backAction = "app.navigateTo('more')";
                break;
            case 'personal-bests':
                title = 'Personal Bests';
                backAction = "app.navigateTo('more')";
                break;
            case 'data':
                title = 'Data Management';
                backAction = "app.navigateTo('more')";
                break;
            case 'app-info':
                title = 'App Info';
                backAction = "app.navigateTo('more')";
                break;
        }

        titleEl.textContent = title;
        leftEl.innerHTML = backAction
            ? `<button class="header-icon-btn header-back-btn" onclick="${backAction}" aria-label="Back">‹ Back</button>`
            : '';
        rightEl.innerHTML = rightHtml;
    },

    navigateTo: function (viewId, skipHistory = false) {
        if (viewId !== 'active-workout') {
            this.state.lastNonWorkoutView = viewId;
        }

        document.querySelectorAll('.view').forEach(el => el.classList.add('hidden'));

        const target = document.getElementById(`view-${viewId}`);
        if (target) {
            target.classList.remove('hidden');
            const viewport = document.getElementById('app-viewport');
            if (viewport) viewport.scrollTop = 0;
            this.currentView = viewId;
        }

        if (!skipHistory) {
            history.pushState({ viewId }, null, window.location.pathname);
        }

        this.updateAppChrome(viewId);

        if (viewId === 'dashboard') this.renderDashboard();
        else if (viewId === 'workout-selection') this.renderWorkoutSelection();
        else if (viewId === 'calendar') this.renderCalendar();
        else if (viewId === 'inbody') this.renderBodyMetrics();
        else if (viewId === 'workouts') this.renderRoutines();
        else if (viewId === 'exercises') this.renderExerciseDatabase();
        else if (viewId === 'personal-bests') this.renderPersonalBests();
        else if (viewId === 'data') this.renderDataManagement();
        else if (viewId === 'app-info') this.renderAppInfo();
        else if (viewId === 'active-workout' && this.activeLog) this.renderActiveSession();
    },

    // --- Personal Bests: Compact Scannable Rows + Expand + Merge (Fixes 29, 31) ---

    togglePBExpand: function (key) {
        this.state.expandedPBs[key] = !this.state.expandedPBs[key];
        this.renderPersonalBests();
    },

    renderPersonalBests: function () {
        const listEl = document.getElementById('pb-list');
        if (!listEl) return;
        listEl.innerHTML = '';

        const searchInput = document.getElementById('pb-search');
        const query = searchInput ? searchInput.value.toLowerCase().trim() : '';

        const allPBs = store.getPersonalBests();
        const filtered = allPBs.filter(pb => {
            if (!query) return true;
            return pb.exerciseName.toLowerCase().includes(query) ||
                   (pb.fullDisplayName && pb.fullDisplayName.toLowerCase().includes(query));
        });

        if (filtered.length === 0) {
            listEl.innerHTML = `
                <div class="card text-center text-secondary" style="padding: 24px;">
                    ${query ? 'No personal bests match your search.' : 'No personal bests recorded yet. Complete workouts to see your estimated 1-rep maxes here!'}
                </div>
            `;
            return;
        }

        const starredList = filtered.filter(p => p.isStarred);
        const regularList = filtered.filter(p => !p.isStarred);

        const fmtDate = (ts) => ts ? new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '';

        const buildPBCard = (pb) => {
            const isExpanded = !!this.state.expandedPBs[pb.key];
            const card = document.createElement('div');
            card.className = 'card';
            card.style.marginBottom = '0';
            card.style.padding = '10px 12px';
            card.style.cursor = 'pointer';
            card.onclick = (e) => {
                if (e.target.closest('button')) return;
                this.togglePBExpand(pb.key);
            };

            // Primary value & delta arrow vs previous session
            let mainValHtml = '';
            let deltaHtml = `<span class="text-secondary" style="font-size: 13px; width: 16px; text-align: center;">–</span>`;

            if (pb.type === 'weight_reps') {
                const peakVal = Math.round(pb.peak1RM);
                mainValHtml = `<span style="font-size: 19px; font-weight: 800; color: var(--text-primary);">${peakVal}</span><span class="text-secondary" style="font-size: 11px; margin-left: 2px;">lbs</span>`;
                if (pb.mostRecent1RM !== null && pb.previous1RM !== null) {
                    const currR = Math.round(pb.mostRecent1RM);
                    const prevR = Math.round(pb.previous1RM);
                    if (currR > prevR) deltaHtml = `<span style="color: var(--primary-color); font-size: 13px; width: 16px; text-align: center;" title="Up from ${prevR} lbs">▲</span>`;
                    else if (currR < prevR) deltaHtml = `<span class="text-secondary" style="font-size: 13px; width: 16px; text-align: center;" title="Down from ${prevR} lbs">▼</span>`;
                }
            } else {
                mainValHtml = `<span style="font-size: 18px; font-weight: 800; color: var(--text-primary);">${pb.peakReps}</span><span class="text-secondary" style="font-size: 11px; margin-left: 2px;">reps</span>`;
                if (pb.mostRecentReps !== null && pb.previousReps !== null) {
                    if (pb.mostRecentReps > pb.previousReps) deltaHtml = `<span style="color: var(--primary-color); font-size: 13px; width: 16px; text-align: center;">▲</span>`;
                    else if (pb.mostRecentReps < pb.previousReps) deltaHtml = `<span class="text-secondary" style="font-size: 13px; width: 16px; text-align: center;">▼</span>`;
                }
            }

            const dotClass = pb.isOutOfDate ? 'pb-status-dot outdated' : 'pb-status-dot active';
            const starClass = pb.isStarred ? 'star-btn starred' : 'star-btn';
            const starIcon = pb.isStarred ? '★' : '☆';
            const escapedKey = pb.key.replace(/'/g, "\\'");
            const escapedName = pb.exerciseName.replace(/'/g, "\\'");

            let expandedHtml = '';
            if (isExpanded) {
                const statusBadge = pb.isOutOfDate
                    ? `<span class="badge-outdated">Out of date (&gt;120d)</span>`
                    : `<span class="badge-active">Active (120d)</span>`;

                let detailLines = '';
                if (pb.type === 'weight_reps') {
                    const peakMeta = pb.peakSet ? `${pb.peakSet.weight} lbs × ${pb.peakSet.reps} · ${fmtDate(pb.peakSet.date)}` : '';
                    const currentRow = pb.current1RM !== null && pb.currentSet
                        ? `<strong>${Math.round(pb.current1RM)} lbs</strong> <span class="text-secondary">(${pb.currentSet.weight} lbs × ${pb.currentSet.reps} · ${fmtDate(pb.currentSet.date)})</span>`
                        : `<span class="text-secondary">None in last 120 days</span>`;
                    const recentRow = pb.mostRecent1RM !== null && pb.mostRecentSet
                        ? `<strong>${Math.round(pb.mostRecent1RM)} lbs</strong> <span class="text-secondary">(${pb.mostRecentSet.weight} lbs × ${pb.mostRecentSet.reps} · ${fmtDate(pb.mostRecentSet.date)})</span>`
                        : `<span class="text-secondary">None</span>`;

                    detailLines = `
                        <div><span class="text-secondary">PB 1RM:</span> <strong style="color: var(--primary-color);">${Math.round(pb.peak1RM)} lbs</strong> <span class="text-secondary">(${this.escapeHtml(peakMeta)})</span></div>
                        <div><span class="text-secondary">Current 1RM (120d):</span> ${currentRow}</div>
                        <div><span class="text-secondary">Most Recent 1RM:</span> ${recentRow}</div>
                    `;
                } else {
                    const peakDateStr = pb.peakRepsSet ? fmtDate(pb.peakRepsSet.date) : '';
                    const currRepsRow = pb.currentReps !== null && pb.currentRepsSet
                        ? `<strong>${pb.currentReps} reps</strong> <span class="text-secondary">(${fmtDate(pb.currentRepsSet.date)})</span>`
                        : `<span class="text-secondary">None in last 120 days</span>`;
                    detailLines = `
                        <div><span class="text-secondary">Max Reps:</span> <strong style="color: var(--primary-color);">${pb.peakReps} reps</strong> <span class="text-secondary">(${this.escapeHtml(peakDateStr)})</span></div>
                        <div><span class="text-secondary">Current (120d):</span> ${currRepsRow}</div>
                    `;
                }

                const unmergeBtn = (pb.mergedSources && pb.mergedSources.length > 0)
                    ? `<button class="btn btn-sm btn-secondary" onclick="event.stopPropagation(); app.unmergePersonalBest('${escapedKey}')">Unmerge (${pb.mergedSources.length})</button>`
                    : '';

                expandedHtml = `
                    <div style="border-top: 1px solid var(--border-color); margin-top: 8px; padding-top: 10px; font-size: 13px;">
                        <div style="margin-bottom: 8px;">${statusBadge}</div>
                        <div class="flex-col" style="gap: 4px; margin-bottom: 12px;">
                            ${detailLines}
                        </div>
                        <div class="flex-row" style="gap: 8px; flex-wrap: wrap;">
                            <button class="btn btn-sm btn-secondary" onclick="event.stopPropagation(); app.showMergePersonalBestModal('${escapedKey}', '${escapedName}')">Merge into…</button>
                            ${unmergeBtn}
                            <button class="btn btn-sm btn-danger" onclick="event.stopPropagation(); app.confirmResetPersonalBest('${escapedKey}', '${escapedName}')">Reset PB</button>
                        </div>
                    </div>
                `;
            }

            card.innerHTML = `
                <div class="flex-row align-center justify-between" style="gap: 8px; min-height: 40px;">
                    <div class="flex-row align-center" style="flex: 1; min-width: 0; gap: 8px;">
                        <span class="${dotClass}" title="${pb.isOutOfDate ? 'Out of date (>120d)' : 'Active'}"></span>
                        <span style="font-weight: 600; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${this.escapeHtml(pb.exerciseName)}</span>
                    </div>
                    <div class="flex-row align-center" style="gap: 6px; flex-shrink: 0;">
                        <div>${mainValHtml}</div>
                        ${deltaHtml}
                        <button class="${starClass}" onclick="event.stopPropagation(); app.togglePersonalBestStar('${escapedKey}')" aria-label="Star exercise">${starIcon}</button>
                    </div>
                </div>
                ${expandedHtml}
            `;
            return card;
        };

        if (starredList.length > 0) {
            const sub = document.createElement('div');
            sub.style.cssText = 'font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: var(--primary-color); padding: 2px 4px;';
            sub.textContent = 'Starred';
            listEl.appendChild(sub);
            starredList.forEach(pb => listEl.appendChild(buildPBCard(pb)));

            if (regularList.length > 0) {
                const allSub = document.createElement('div');
                allSub.style.cssText = 'font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: var(--text-secondary); padding: 10px 4px 2px 4px;';
                allSub.textContent = 'All Exercises';
                listEl.appendChild(allSub);
            }
        }

        regularList.forEach(pb => listEl.appendChild(buildPBCard(pb)));
    },

    togglePersonalBestStar: function (key) {
        store.toggleStarredPersonalBest(key);
        this.renderPersonalBests();
    },

    confirmResetPersonalBest: async function (exerciseKey, exerciseName) {
        const ok = await this.confirmDialog({
            title: 'Reset Personal Best?',
            message: `Reset "${exerciseName}"? Past workouts won't count toward this PB; it will recalculate from future workouts.`,
            confirmLabel: 'Reset PB',
            danger: true
        });
        if (!ok) return;
        store.resetPersonalBest(exerciseKey, exerciseName);
        this.renderPersonalBests();
        this.toast('Personal best reset');
    },

    showMergePersonalBestModal: function (fromKey, fromName) {
        const allPBs = store.getPersonalBests().filter(p => p.key !== fromKey);
        const libExercises = store.getExercises();

        // Combine existing PB entries + library exercises as merge targets
        const targetsMap = new Map();
        allPBs.forEach(p => {
            targetsMap.set(p.key, { key: p.key, label: `${p.exerciseName} (PB: ${p.type === 'weight_reps' ? Math.round(p.peak1RM) + ' lbs' : p.peakReps + ' reps'})` });
        });
        libExercises.forEach(ex => {
            if (ex.id !== fromKey && !targetsMap.has(ex.id) && (ex.type === 'weight_reps' || ex.type === 'reps_only')) {
                targetsMap.set(ex.id, { key: ex.id, label: store.getExerciseShortName(ex) });
            }
        });
        const targets = Array.from(targetsMap.values()).sort((a, b) => a.label.localeCompare(b.label));

        const modal = document.getElementById('modal-overlay');
        modal.classList.remove('modal-fullscreen');
        const content = document.getElementById('modal-content');
        content.innerHTML = `
            <h2 style="font-size: 18px; margin-bottom: 6px;">Merge Personal Best</h2>
            <p class="text-secondary" style="font-size: 13px; margin-bottom: 14px;">
                Combine history from <strong>${this.escapeHtml(fromName)}</strong> into another exercise without modifying your saved workout logs.
            </p>
            <div class="input-group">
                <label>Merge into</label>
                <select id="pb-merge-target-select">
                    ${targets.map(t => `<option value="${this.escapeHtml(t.key)}">${this.escapeHtml(t.label)}</option>`).join('')}
                </select>
            </div>
            <div class="flex-row justify-between" style="gap: 10px; margin-top: 16px;">
                <button class="btn" style="flex: 1;" onclick="closeModal()">Cancel</button>
                <button class="btn btn-primary" style="flex: 1;" onclick="app.executeMergePersonalBest('${fromKey.replace(/'/g, "\\'")}')">Merge</button>
            </div>
        `;
        modal.classList.remove('hidden');
    },

    executeMergePersonalBest: function (fromKey) {
        const toKey = document.getElementById('pb-merge-target-select')?.value;
        if (!toKey || toKey === fromKey) return;
        store.setPersonalBestAlias(fromKey, toKey);
        closeModal();
        this.renderPersonalBests();
        this.toast('Exercise history merged for PBs');
    },

    unmergePersonalBest: function (targetKey) {
        store.removePersonalBestAliasesFor(targetKey);
        this.renderPersonalBests();
        this.toast('Unmerged PB alias');
    },

    // --- Muscle Heat Map Visualization ---

    cachedSvgText: null,

    getHeatColor: function (score) {
        if (!score || score <= 0) return 'transparent';               // 0 sets: Untrained -> Transparent
        if (score < 5) return 'rgba(144, 202, 249, 0.55)';           // 1–4 sets: Faint Blue (Maintenance / Under-stimulated)
        if (score < 10) return 'rgba(129, 199, 132, 0.75)';          // 5–9 sets: Light Green (MEV)
        if (score < 19) return 'rgba(0, 230, 118, 0.85)';           // 10–18 sets: Vibrant Neon Green (MAV)
        return 'rgba(255, 82, 82, 0.90)';                            // 19+ sets: Hot Red (MRV)
    },

    getHeatBorderColor: function (score) {
        if (!score || score <= 0) return '#37474f';                  // Untrained -> Dark Charcoal
        if (score < 5) return '#1565c0';                             // Maintenance (faint blue) -> Deep Blue
        if (score < 10) return '#2e7d32';                            // MEV (light green) -> Forest Green
        if (score < 19) return '#007a3d';                            // MAV (neon green) -> Deep Emerald
        return '#b71c1c';                                            // Overtraining (hot red) -> Deep Crimson
    },

    renderMuscleHeatmap: function (containerId, referenceDate = new Date(), detailTargetId = null) {
        const container = document.getElementById(containerId);
        if (!container) return;

        const detailEl = detailTargetId ? document.getElementById(detailTargetId) : null;
        const defaultDetailText = 'Tap any muscle on the diagram to see your set breakdown';
        const scores = store.getMuscleHeatmapScores(referenceDate);

        const applySvgColors = (svgElement) => {
            const svgRoot = svgElement.querySelector('svg');
            let selectionLayer = svgRoot ? svgRoot.querySelector('#muscle_selection_layer') : null;
            if (svgRoot && !selectionLayer) {
                selectionLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
                selectionLayer.setAttribute('id', 'muscle_selection_layer');
                selectionLayer.setAttribute('style', 'pointer-events: none;');
                svgRoot.appendChild(selectionLayer);
            } else if (selectionLayer) {
                selectionLayer.innerHTML = '';
            }

            let selectedMuscleId = null;

            const clearSelection = () => {
                selectedMuscleId = null;
                if (selectionLayer) selectionLayer.innerHTML = '';
                svgElement.querySelectorAll('.muscle.selected').forEach(p => p.classList.remove('selected'));
                if (detailEl) detailEl.innerHTML = defaultDetailText;
            };

            const handleEmptyClick = () => {
                if (selectedMuscleId) {
                    clearSelection();
                }
            };
            if (svgRoot) {
                svgRoot.onclick = handleEmptyClick;
            }
            if (container.parentElement && container.parentElement.id && container.parentElement.id.endsWith('-heatmap-wrapper')) {
                container.parentElement.onclick = handleEmptyClick;
            }

            const paths = svgElement.querySelectorAll('.muscle');
            paths.forEach(path => {
                const muscleId = path.id;
                const mData = scores[muscleId];
                const score = mData ? mData.score : 0;
                const fillColor = app.getHeatColor(score);

                path.style.fill = fillColor;
                path.style.cursor = 'pointer';

                // Add interactive click listener
                path.onclick = (e) => {
                    e.stopPropagation();

                    // Tapping an already-selected muscle deselects it
                    if (selectedMuscleId === muscleId) {
                        clearSelection();
                        return;
                    }

                    selectedMuscleId = muscleId;
                    svgElement.querySelectorAll('.muscle.selected').forEach(p => p.classList.remove('selected'));
                    path.classList.add('selected');

                    if (selectionLayer) {
                        selectionLayer.innerHTML = '';
                        const highlightPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                        highlightPath.setAttribute('d', path.getAttribute('d'));
                        highlightPath.setAttribute('fill', 'none');
                        highlightPath.setAttribute('stroke', app.getHeatBorderColor(score));
                        highlightPath.setAttribute('stroke-width', '6');
                        highlightPath.setAttribute('stroke-linecap', 'round');
                        highlightPath.setAttribute('stroke-linejoin', 'round');
                        highlightPath.setAttribute('pointer-events', 'none');
                        selectionLayer.appendChild(highlightPath);
                    }

                    if (!detailEl) return;
                    let tierName = 'Untrained';
                    let tierColor = 'var(--text-secondary)';
                    if (score >= 19) {
                        tierName = 'Overtraining';
                        tierColor = '#ff5252';
                    } else if (score >= 10) {
                        tierName = 'Maximum Adaptive Volume (MAV / Sweet spot)';
                        tierColor = '#00e676';
                    } else if (score >= 5) {
                        tierName = 'Minimum Effective Volume (MEV)';
                        tierColor = '#81c784';
                    } else if (score > 0) {
                        tierName = 'Maintenance / Under-stimulated';
                        tierColor = '#90caf9';
                    }

                    if (mData && mData.rawSets > 0) {
                        const lastStr = mData.lastTrainedDate ? new Date(mData.lastTrainedDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'None';
                        const exList = mData.recentExercises.length > 0 ? ` • ${mData.recentExercises.slice(0, 3).join(', ')}` : '';
                        detailEl.innerHTML = `<strong>${mData.name}</strong>: <span style="color:${tierColor}; font-weight:bold;">${mData.rawSets} sets</span> • <span style="font-size:12px; color:${tierColor};">${tierName}</span> (Last: ${lastStr})${exList}`;
                    } else {
                        const displayName = (mData ? mData.name : muscleId.replace(/_/g, ' '));
                        detailEl.innerHTML = `<strong>${displayName}</strong>: <span style="color:var(--text-secondary);">0 sets (Untrained)</span>`;
                    }
                };
            });
        };

        if (this.cachedSvgText) {
            container.innerHTML = this.cachedSvgText;
            applySvgColors(container);
        } else {
            fetch('./body_diagram.svg')
                .then(res => res.text())
                .then(svgText => {
                    app.cachedSvgText = svgText;
                    container.innerHTML = svgText;
                    applySvgColors(container);
                })
                .catch(err => {
                    console.error('Failed to load body_diagram.svg', err);
                    container.innerHTML = '<div class="text-center text-secondary" style="padding:20px;">Unable to load body diagram.</div>';
                });
        }
    },



    renderAppInfo: function () {
        const vEl = document.getElementById('app-info-version');
        const bEl = document.getElementById('app-info-build-date');
        if (vEl) vEl.innerText = this.VERSION;
        if (bEl) bEl.innerText = this.BUILD_DATE;
    },

    checkForUpdate: function () {
        if ('serviceWorker' in navigator) {
            let refreshing = false;
            navigator.serviceWorker.addEventListener('controllerchange', () => {
                if (refreshing) return;
                refreshing = true;
                window.location.reload();
            });

            navigator.serviceWorker.getRegistrations().then(registrations => {
                if (registrations.length === 0) {
                    window.location.reload();
                    return;
                }
                this.toast('Checking for updates...');
                const updatePromises = registrations.map(reg =>
                    reg.update().then(() => {
                        if (reg.waiting) {
                            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
                        }
                    })
                );
                Promise.all(updatePromises).then(() => {
                    setTimeout(() => {
                        this.toast('Reloading latest version...');
                        setTimeout(() => window.location.reload(), 400);
                    }, 1200);
                }).catch(err => {
                    console.error('Update check failed:', err);
                    window.location.reload();
                });
            });
        } else {
            window.location.reload();
        }
    }
};

window.app = app;

document.addEventListener('DOMContentLoaded', () => {
    app.init();
});
