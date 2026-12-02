/**
 * app.js
 * Main application controller.
 */

const app = {
    VERSION: 'v62',
    BUILD_DATE: 'November 20, 2026',
    init: function () {
        console.log('IronLog initialized');
        this.renderDashboard();
        this.renderExercises(); // Load exercises on boot
        this.renderRoutines(); // Load routines on boot
        this.renderCalendar(); // Load calendar
        this.renderBodyMetrics(); // Load body metrics

        // Event Listeners
        const exerciseSearchEl = document.getElementById('exercise-search');
        if (exerciseSearchEl) {
            exerciseSearchEl.addEventListener('input', (e) => {
                app.renderExercises(e.target.value);
            });
        }

        // Browser level navigation guards
        window.addEventListener('beforeunload', (e) => {
            if (this.activeLog) {
                e.preventDefault();
                e.returnValue = ''; // Required for Chrome/Safari
            }
        });

        // Handle browser back button
        window.addEventListener('popstate', (e) => {
            console.log('Popstate detected', app.activeLog ? 'Workout active' : 'No workout', e.state);
            if (app.activeLog) {
                // Trap the user: push the state back immediately
                history.pushState({ trapped: true }, null, window.location.pathname);
                // Show our custom modal
                app.showNavigationGuardModal('dashboard');
            } else {
                if (e.state && e.state.viewId) {
                    const destination = e.state.viewId;
                    if (destination === 'routine-detail' && app.state.activeRoutineId) {
                        app.openRoutineDetail(app.state.activeRoutineId, true); // skipHistory
                    } else if (destination === 'workout-plan' && app.state.activeRoutineId && app.state.activeWorkoutId) {
                        app.openWorkoutPlan(app.state.activeRoutineId, app.state.activeWorkoutId, true); // skipHistory
                    } else {
                        app.navigateTo(destination, true); // skipHistory = true
                    }
                } else {
                    // Fallback to dashboard
                    app.navigateTo('dashboard', true);
                }
            }
        });

        // Initialize history state to help with back button detection
        history.replaceState({ viewId: 'dashboard' }, null, window.location.pathname);

        // Check for interrupted active session
        const savedSession = store.getActiveSession();
        if (savedSession) {
            this.showResumeSessionModal(savedSession);
        }
    },

    state: {
        activeRoutineId: null,
        activeWorkoutId: null,
        addExerciseContext: null,
        calendarMonthOffset: 0, // 0 = current month, -1 = last, +1 = next etc.
        viewingLog: null,
        uniqueWorkout: null,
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

    renderDashboard: function () {
        const listEl = document.getElementById('recent-activity-list');
        if (!listEl) return;

        const logs = store.getLogs();

        // Setup At-A-Glance
        const glanceBodyweightEl = document.getElementById('glance-bodyweight');
        if (glanceBodyweightEl) {
            const latest = store.getLatestBodyweightEntry();
            if (!latest) {
                glanceBodyweightEl.innerText = "none recorded";
            } else {
                const dateStr = new Date(latest.timestamp).toLocaleDateString(undefined, {month: 'short', day: 'numeric'});
                glanceBodyweightEl.innerText = `${latest.weight} lbs (${dateStr})`;
            }
        }

        const nowObj = new Date();
        const sevenDaysAgo = new Date(nowObj);
        sevenDaysAgo.setDate(nowObj.getDate() - 7);
        const thisMonth = nowObj.getMonth();
        const thisYear = nowObj.getFullYear();

        let count7Day = 0;
        let countMonth = 0;

        logs.forEach(log => {
            const d = new Date(log.end_time);
            if (d >= sevenDaysAgo && d <= nowObj) {
                count7Day++;
            }
            if (d.getMonth() === thisMonth && d.getFullYear() === thisYear) {
                countMonth++;
            }
        });

        const glance7El = document.getElementById('glance-7day-count');
        const glanceMonthEl = document.getElementById('glance-month-count');
        if (glance7El) glance7El.innerText = count7Day.toString();
        if (glanceMonthEl) glanceMonthEl.innerText = countMonth.toString();

        if (logs.length === 0) {
            listEl.innerHTML = `<p class="text-secondary" style="margin-top: 8px;">No recent workouts.</p>`;
            return;
        }

        // Sort by date descending and take top 3
        const recent = [...logs].sort((a, b) => new Date(b.end_time) - new Date(a.end_time)).slice(0, 3);

        listEl.innerHTML = '';
        recent.forEach(log => {
            const stats = this.calculateWorkoutStats(log);
            const dateStr = new Date(log.end_time).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric'
            });
            const item = document.createElement('div');
            item.className = 'card flex-row justify-between align-center';
            item.style.marginBottom = '8px';
            item.style.padding = '12px';
            item.innerHTML = `
                <div style="flex:1;">
                    <div style="font-weight:600; font-size:14px;">${log.name}</div>
                    <div class="text-secondary" style="font-size:12px;">${dateStr} • ${stats.duration} • ${stats.volume.toLocaleString()} lbs</div>
                </div>
                <button class="btn btn-sm" onclick="app.openLogDetail(${JSON.stringify(log).replace(/"/g, '&quot;')})">View</button>
            `;
            listEl.appendChild(item);
        });

        // Render Dashboard Heat Map (Last 7 Days)
        this.renderMuscleHeatmap('dashboard-heatmap-container', new Date(), 'dashboard-heatmap-detail');
    },

    calculateWorkoutStats: function (log) {
        let totalSets = 0;
        let totalVolume = 0;
        let exercisesCompleted = 0;
        const bodyweight = store.getLatestBodyweight() || 180; // Fallback to 180 if none recorded

        log.exercises.forEach(ex => {
            const completedSets = ex.sets.filter(s => s.completed);
            if (completedSets.length > 0) {
                exercisesCompleted++;
                totalSets += completedSets.length;

                const exId = ex.exercise_id || ex.id;
                const libDef = store.getExercises().find(e => e.id === exId);
                const isUnilateral = (libDef && libDef.split === 'unilateral') || /unilateral/i.test(ex.name || '');

                completedSets.forEach(set => {
                    const w = parseFloat(set.weight);
                    const repInfo = store.parseReps(set.reps, isUnilateral);

                    // Weight & Distance volume calculation: 1 rep for every 20 feet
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
                    } else if (!isNaN(w) && repInfo.volumeReps > 0) {
                        totalVolume += w * repInfo.volumeReps;
                    } else if (repInfo.volumeReps > 0) {
                        // Bodyweight logic: bodyweight * volumeReps
                        totalVolume += bodyweight * repInfo.volumeReps;
                    }
                });
            }
        });

        // Duration
        let durationStr = '--:--';
        if (log.start_time && log.end_time) {
            const diff = new Date(log.end_time) - new Date(log.start_time);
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

    // --- Exercises ---

    toggleSpecificMuscleFilter: function () {
        const panel = document.getElementById('db-specific-muscles-panel');
        const arrow = document.getElementById('db-specific-toggle-arrow');
        if (!panel) return;
        const isHidden = panel.classList.contains('hidden');
        if (isHidden) {
            panel.classList.remove('hidden');
            if (arrow) arrow.innerText = '▴';
        } else {
            panel.classList.add('hidden');
            if (arrow) arrow.innerText = '▾';
        }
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

        // Filter by search, muscle group, and equipment first
        const baseFiltered = exercises.filter(ex => {
            const displayName = store.getExerciseDisplayName(ex).toLowerCase();
            const matchesSearch = !searchText || displayName.includes(searchText) || (ex.name && ex.name.toLowerCase().includes(searchText));
            
            const exEq = (ex.equipment || '').toLowerCase();
            const matchesEquipment = !filterEquipment || exEq === filterEquipment.toLowerCase();
            
            const exGroup = ex.muscleGroup || ex.primaryBodyPart || '';
            const matchesGroup = !filterGroup || exGroup === filterGroup;
            
            return matchesSearch && matchesEquipment && matchesGroup;
        });

        let finalExercises = [];

        if (selectedSpecifics.length === 0) {
            // Standard alphabetical sort
            finalExercises = [...baseFiltered].sort((a, b) => {
                return store.getExerciseDisplayName(a).localeCompare(store.getExerciseDisplayName(b));
            });
        } else {
            // Two-tier ranking per user requirement:
            // 1. Exact matches (has all selected specific muscles) in alphabetical order
            // 2. Partial matches (has some selected specific muscles) in alphabetical order
            const exactMatches = [];
            const partialMatches = [];

            baseFiltered.forEach(ex => {
                const exMuscles = ex.specificMuscles || ex.secondaryBodyParts || [];
                const hasAll = selectedSpecifics.every(sm => exMuscles.includes(sm));
                const hasSome = selectedSpecifics.some(sm => exMuscles.includes(sm));

                if (hasAll) {
                    exactMatches.push(ex);
                } else if (hasSome) {
                    partialMatches.push(ex);
                }
            });

            exactMatches.sort((a, b) => store.getExerciseDisplayName(a).localeCompare(store.getExerciseDisplayName(b)));
            partialMatches.sort((a, b) => store.getExerciseDisplayName(a).localeCompare(store.getExerciseDisplayName(b)));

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

            const exGroup = ex.muscleGroup || ex.primaryBodyPart || 'Whole Body';
            const specifics = ex.specificMuscles || ex.secondaryBodyParts || [];
            const specificsText = specifics.length > 0 ? ` • ${specifics.join(', ')}` : '';

            item.innerHTML = `
                <div style="flex: 1; min-width: 0; padding-right: 12px;">
                    <div style="font-weight:600; font-size:15px;">${store.getExerciseDisplayName(ex)}</div>
                    <div class="text-secondary" style="font-size:12px; margin-top:2px;">
                        <span style="color:var(--primary-color); font-weight:600;">${exGroup}</span> • ${ex.equipment || 'Bodyweight'} • ${ex.type || 'weight_reps'}
                    </div>
                    ${specifics.length > 0 ? `<div class="text-secondary" style="font-size:11px; margin-top:2px; opacity:0.85;">${specifics.slice(0, 4).join(', ')}${specifics.length > 4 ? ` +${specifics.length - 4} more` : ''}</div>` : ''}
                </div>
                <div class="flex-row" style="flex-shrink: 0;">
                    <button class="btn btn-sm" onclick="app.showEditExerciseModal('${ex.id}')" style="margin-right:8px;">Edit</button>
                    <button class="btn btn-sm btn-danger" onclick="app.confirmDeleteGlobalExercise('${ex.id}')">Delete</button>
                </div>
            `;
            listEl.appendChild(item);
        });

        // Render Dashboard Heat Map (Last 7 Days)
        this.renderMuscleHeatmap('dashboard-heatmap-container', new Date(), 'dashboard-heatmap-detail');
    },

    // This one is for the picker/search in other views
    renderExercises: function (filterText = '') {
        const listEl = document.getElementById('exercise-list');
        if (!listEl) return;
        listEl.innerHTML = '';
        const exercises = store.getExercises();

        const filtered = exercises.filter(ex => {
            const displayName = store.getExerciseDisplayName(ex).toLowerCase();
            return displayName.includes(filterText.toLowerCase());
        });

        if (filtered.length === 0) {
            listEl.innerHTML = `<div class="text-center" style="margin-top:20px; color: grey;">No exercises found.</div>`;
            return;
        }

        filtered.forEach(ex => {
            const item = document.createElement('div');
            item.className = 'card flex-row justify-between align-center';
            item.style.marginBottom = '8px';
            item.style.padding = '12px';
            item.innerHTML = `
                <div>
                    <div style="font-weight:600;">${store.getExerciseDisplayName(ex)}</div>
                    <div style="font-size:12px; color:var(--text-secondary);">${ex.equipment} • ${ex.type}</div>
                </div>
                <div class="flex-row">
                    <button class="btn btn-sm" onclick="app.showEditExerciseModal('${ex.id}')" style="margin-right:8px;">Edit</button>
                    <button class="btn btn-sm btn-danger" onclick="app.confirmDeleteGlobalExercise('${ex.id}')">Delete</button>
                </div>
            `;

            listEl.appendChild(item);
        });

        // Render Dashboard Heat Map (Last 7 Days)
        this.renderMuscleHeatmap('dashboard-heatmap-container', new Date(), 'dashboard-heatmap-detail');
    },

    getExerciseFormHTML: function (exercise = null) {
        const muscleGroups = ['Abdominals', 'Arms', 'Back', 'Chest', 'Legs', 'Shoulders', 'Whole Body'];
        const specificMusclesList = [
            'Upper Chest', 'Lower Chest', 'Lats', 'Traps', 'Rhomboids', 'Lower Back',
            'Front Delts', 'Side Delts', 'Rear Delts', 'Rotator Cuff', 'Biceps', 'Triceps',
            'Forearms', 'Quadriceps', 'Hamstrings', 'Glutes', 'Calves', 'Hip Flexors', 'Groin', 'Shins',
            'Neck', 'Abdominals'
        ];
        const equipments = ['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Cable Machine', 'Plate Machine', 'Medicine Ball', 'Kettlebell', 'Bodyweight', 'Other'];
        const types = [
            { id: 'weight_reps', label: 'Weight & Reps' }, 
            { id: 'reps_only', label: 'Reps Only' }, 
            { id: 'weight_distance', label: 'Weight & Distance' },
            { id: 'duration', label: 'Duration (Time)' },
            { id: 'laps', label: 'Laps' },
            { id: 'distance', label: 'Distance' },
            { id: 'weight_duration', label: 'Weight & Duration' }
        ];
        const movements = ['Push', 'Pull', 'Squat', 'Hinge', 'Carry'];
        const splits = ['Unilateral', 'Bilateral'];

        const ex = exercise || { 
            name: '', type: 'weight_reps', equipment: 'Barbell', 
            muscleGroup: '', specificMuscles: [], movement: '', split: '' 
        };

        const currentGroup = ex.muscleGroup || ex.primaryBodyPart || '';
        const currentSpecifics = ex.specificMuscles || ex.secondaryBodyParts || [];

        let html = `
            <h2>${exercise ? 'Edit Exercise' : 'New Exercise'}</h2>
            <div class="flex-col" style="max-height: 60vh; overflow-y: auto; padding-right:10px; text-align: left;">
                <div class="input-group">
                    <label>Name *</label>
                    <input type="text" id="ex-name" value="${ex.name}" placeholder="E.g. Squat">
                </div>
                
                <div class="flex-row" style="gap: 12px; margin-bottom: 16px;">
                    <div class="input-group" style="flex: 1; margin-bottom: 0;">
                        <label>Type *</label>
                        <select id="ex-type">
                            ${types.map(t => `<option value="${t.id}" ${ex.type === t.id ? 'selected' : ''}>${t.label}</option>`).join('')}
                        </select>
                    </div>
                    <div class="input-group" style="flex: 1; margin-bottom: 0;">
                        <label>Equipment *</label>
                        <select id="ex-equipment">
                            ${equipments.map(e => `<option value="${e}" ${(ex.equipment || '').toLowerCase() === e.toLowerCase() ? 'selected' : ''}>${e}</option>`).join('')}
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

                <div class="flex-row" style="gap: 12px; margin-bottom: 16px;">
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
                            ${splits.map(s => `<option value="${s.toLowerCase()}" ${ex.split === s.toLowerCase() ? 'selected' : ''}>${s}</option>`).join('')}
                        </select>
                    </div>
                </div>

                <div class="input-group">
                    <label style="margin-bottom: 8px; display: block;">Specific Muscles (Check all that apply)</label>
                    <div style="background: var(--bg-color); border-radius: 8px; padding: 12px; border: 1px solid var(--border-color);">
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
        `;

        specificMusclesList.forEach(m => {
            const isChecked = currentSpecifics.includes(m);
            html += `
                <label style="display: flex; align-items: center; font-size: 13px; cursor: pointer;">
                    <input type="checkbox" class="ex-specific-checkbox" value="${m}" ${isChecked ? 'checked' : ''} style="margin-right: 8px; width: auto;">
                    ${m}
                </label>
            `;
        });

        html += `
                        </div>
                    </div>
                </div>
            </div>
            <div class="flex-row justify-between" style="margin-top:16px;">
                <button class="btn btn-danger" onclick="closeModal()">Cancel</button>
                <button class="btn btn-primary" onclick="${exercise ? `app.saveEditedExercise('${exercise.id}')` : 'app.saveNewExercise()'}">Save</button>
            </div>
        `;
        return html;
    },

    showAddExerciseModal: function (fromPicker = false, isActiveSession = false) {
        this.state.addExerciseContext = { fromPicker, isActiveSession };
        const modal = document.getElementById('modal-overlay');
        const content = document.getElementById('modal-content');
        content.innerHTML = this.getExerciseFormHTML();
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
            alert('Please enter an exercise name.');
            return null;
        }

        if (!muscleGroup) {
            alert('Please select a Muscle Group (required).');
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
        if (context && context.fromPicker) {
            this.state.addExerciseContext = null;
            this.showAddExercisePickerModal(context.isActiveSession);
        } else {
            closeModal();
        }
        this.renderExerciseDatabase();
        this.renderExercises(); // Refresh pickers
    },

    showEditExerciseModal: function (id) {
        const exercise = store.getExercises().find(ex => ex.id === id);
        if (!exercise) return;
        const modal = document.getElementById('modal-overlay');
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
        this.renderExercises(); // Refresh pickers
    },

    restoreLibrary: function () {
        if (confirm('This will add any missing exercises from the default library to your list. Do you want to proceed?')) {
            const count = store.importExerciseLibrary();
            if (this.currentView === 'exercises') {
                this.renderExerciseDatabase();
            }
        }
    },

    // --- Data Management ---

    renderRoutines: function () {
        const listEl = document.getElementById('routines-list');
        if (!listEl) return;

        listEl.innerHTML = '';

        const routines = store.getRoutines();

        if (routines.length === 0) {
            listEl.innerHTML = `<div class="text-center text-secondary">No routines yet.<br>Create one to get started!</div>`;
            return;
        }

        routines.forEach(r => {
            listEl.appendChild(this.createRoutineCard(r, r.id === store.data.defaultRoutineId));
        });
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
                <div class="text-center text-secondary" style="padding: 24px; border: 1px dashed var(--border-color); border-radius: 8px; margin-bottom: 24px;">
                    <p style="margin-bottom: 16px;">You don't have a default routine set.</p>
                    <button class="btn btn-primary" onclick="app.navigateTo('workouts')">Choose a Routine</button>
                </div>
            `;
        } else {
            html += `<h2 style="font-size: 16px; color: var(--text-secondary); margin-bottom: 12px;">Current Routine: ${defaultRoutine.name}</h2>`;
            
            if (!defaultRoutine.workouts || defaultRoutine.workouts.length === 0) {
                html += `<div class="text-center text-secondary" style="margin-bottom: 24px;">This routine has no workouts.</div>`;
            } else {
                defaultRoutine.workouts.forEach(workout => {
                    // Find last completed date
                    let lastCompletedStr = 'Never completed';
                    const history = store.getLogs();
                    // Find the most recent completed log by filtering and comparing end_time
                    const matchingLogs = history.filter(log => log.routine_id === defaultRoutine.id && log.workout_id === workout.id);
                    let mostRecentLog = null;
                    if (matchingLogs.length > 0) {
                        mostRecentLog = matchingLogs.reduce((latest, current) => {
                            const timeLatest = new Date(latest.end_time || latest.start_time).getTime();
                            const timeCurrent = new Date(current.end_time || current.start_time).getTime();
                            return timeCurrent > timeLatest ? current : latest;
                        }, matchingLogs[0]);
                    }
                    if (mostRecentLog) {
                        lastCompletedStr = `Last completed: ${new Date(mostRecentLog.end_time).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`;
                    }

                    html += `
                        <div class="card flex-row justify-between align-center" style="margin-bottom: 8px;">
                            <div style="flex: 1; cursor: pointer;" onclick="app.openWorkoutPlan('${defaultRoutine.id}', '${workout.id}')">
                                <div style="font-weight: 600; font-size: 16px;">${workout.name}</div>
                                <div class="text-secondary" style="font-size: 12px; margin-top: 4px;">${lastCompletedStr}</div>
                            </div>
                            <button class="btn btn-sm btn-primary" onclick="app.directStartWorkout('${defaultRoutine.id}', '${workout.id}')">Begin</button>
                        </div>
                    `;
                });
            }
        }

        html += `
            <div class="flex-col" style="gap: 12px; margin-top: 24px;">
                <button class="btn btn-primary" onclick="app.startUniqueSession()">Unique Workout Session</button>
                <button class="btn" style="background: var(--bg-card); border: 1px solid var(--border-color);" onclick="app.navigateTo('workouts')">Change Routine</button>
            </div>
        `;

        container.innerHTML = html;
    },

    directStartWorkout: function(routineId, workoutId) {
        this.state.activeRoutineId = routineId;
        this.state.activeWorkoutId = workoutId;
        this.startWorkoutSession();
    },

    createRoutineCard: function (r, isDefault) {
        const item = document.createElement('div');
        item.className = 'card flex-row justify-between align-center';
        if (isDefault) item.style.border = '1px solid var(--accent-color)';
        
        item.innerHTML = `
            <div style="flex:1; cursor:pointer;" onclick="app.openRoutineDetail('${r.id}')">
                <div style="font-weight:600;">${r.name} ${isDefault ? '★' : ''}</div>
                <div class="text-secondary" style="font-size:12px;">${r.workouts.length} workout days</div>
            </div>
            <button class="btn btn-sm btn-danger" onclick="app.confirmDeleteRoutine('${r.id}')">Delete</button>
        `;
        return item;
    },

    openRoutineDetail: function (id, skipHistory = false) {
        this.state.activeRoutineId = id;
        const routine = store.getRoutines().find(r => r.id === id);
        if (!routine) return;

        document.getElementById('routine-detail-title').innerText = routine.name;

        // Update the Set as Default button label
        const defaultBtn = document.getElementById('btn-set-default-routine');
        if (defaultBtn) {
            const defaultRoutine = store.getDefaultRoutine();
            if (defaultRoutine && defaultRoutine.id === id) {
                defaultBtn.innerText = '★ Default';
                defaultBtn.style.opacity = '0.6';
                defaultBtn.disabled = true;
            } else {
                defaultBtn.innerText = 'Set as Default';
                defaultBtn.style.opacity = '1';
                defaultBtn.disabled = false;
            }
        }

        this.renderRoutineWorkouts(routine);
        navigateTo('routine-detail', skipHistory);
    },

    setAsDefaultRoutine: function () {
        const id = this.state.activeRoutineId;
        if (!id) return;
        store.setDefaultRoutine(id);
        // Update button to reflect new state
        const defaultBtn = document.getElementById('btn-set-default-routine');
        if (defaultBtn) {
            defaultBtn.innerText = '★ Default';
            defaultBtn.style.opacity = '0.6';
            defaultBtn.disabled = true;
        }
        // Refresh dashboard stats if we navigate back
        this.renderDashboard();
    },

    renderRoutineWorkouts: function (routine) {
        const listEl = document.getElementById('routine-workout-list');
        listEl.innerHTML = '';

        if (routine.workouts.length === 0) {
            listEl.innerHTML = `<div class="text-center text-secondary">No workouts in this routine.</div>`;
        } else {
            routine.workouts.forEach(workout => {
                const item = document.createElement('div');
                item.className = 'card flex-row justify-between align-center';
                item.style.marginBottom = '8px';
                item.style.padding = '12px';
                item.innerHTML = `
                    <div style="flex:1; cursor:pointer;" onclick="app.openWorkoutPlan('${routine.id}', '${workout.id}')">
                        <div style="font-weight:600; margin-bottom:4px;">${workout.name}</div>
                        <div class="text-secondary" style="font-size:12px;">${workout.exercises.length} Exercises</div>
                    </div>
                    <button class="btn btn-sm btn-danger" onclick="app.confirmDeleteWorkout('${routine.id}', '${workout.id}')">Delete</button>
                `;
                listEl.appendChild(item);
            });
        }
    },

    confirmDeleteWorkout: function (routineId, workoutId) {
        if (confirm('Are you sure you want to delete this workout day?')) {
            store.deleteWorkout(routineId, workoutId);
            this.openRoutineDetail(routineId); // Refresh routine detail
        }
    },

    showCreateRoutineModal: function () {
        const modal = document.getElementById('modal-overlay');
        const content = document.getElementById('modal-content');

        content.innerHTML = `
            <h2>New Routine</h2>
            <div class="input-group">
                <label>Routine Name</label>
                <input type="text" id="new-routine-name" placeholder="E.g. Bro Split">
            </div>
            <div class="flex-row justify-between" style="margin-top:16px;">
                <button class="btn btn-danger" onclick="closeModal()">Cancel</button>
                <button class="btn btn-primary" onclick="app.saveNewRoutine()">Create</button>
            </div>
        `;
        modal.classList.remove('hidden');
    },

    saveNewRoutine: function () {
        const name = document.getElementById('new-routine-name').value;
        if (!name) return alert('Name required');

        store.addRoutine({
            name: name,
            workouts: [],
            schedule_type: 'days_of_week'
        });

        closeModal();
        this.renderRoutines();
    },

    showAddWorkoutModal: function () {
        const modal = document.getElementById('modal-overlay');
        const content = document.getElementById('modal-content');

        content.innerHTML = `
            <h2>Add Workout Day</h2>
            <div class="input-group">
                <label>Workout Name</label>
                <input type="text" id="new-workout-name" placeholder="E.g. Chest Day">
            </div>
            <div class="flex-row justify-between" style="margin-top:16px;">
                <button class="btn btn-danger" onclick="closeModal()">Cancel</button>
                <button class="btn btn-primary" onclick="app.saveNewWorkout()">Add</button>
            </div>
        `;
        modal.classList.remove('hidden');
    },

    saveNewWorkout: function () {
        const name = document.getElementById('new-workout-name').value;
        if (!name) return alert('Name required');

        const createdWorkout = store.addWorkoutToRoutine(this.state.activeRoutineId, {
            name: name
        });

        closeModal();
        if (createdWorkout) {
            this.openWorkoutPlan(this.state.activeRoutineId, createdWorkout.id);
        } else {
            this.openRoutineDetail(this.state.activeRoutineId);
        }
    },

    startUniqueSession: function () {
        this.state.activeRoutineId = '__unique__';
        this.state.activeWorkoutId = 'unique_session';
        this.state.uniqueWorkout = {
            id: 'unique_session',
            name: 'Unique Workout Session',
            exercises: []
        };
        this.openWorkoutPlan('__unique__', 'unique_session');
    },

    openWorkoutPlan: function (routineId, workoutId, skipHistory = false) {
        this.state.activeRoutineId = routineId;
        this.state.activeWorkoutId = workoutId;

        let workout;
        if (routineId === '__unique__') {
            workout = this.state.uniqueWorkout;
        } else {
            const routine = store.getRoutines().find(r => r.id === routineId);
            if (!routine) return;
            workout = routine.workouts.find(w => w.id === workoutId);
        }

        if (!workout) return;

        document.getElementById('workout-plan-title').innerText = workout.name;
        this.renderWorkoutPlan(workout);
        navigateTo('workout-plan', skipHistory);
    },

    goBackFromWorkoutPlan: function () {
        if (this.state.activeRoutineId && this.state.activeRoutineId !== '__unique__') {
            this.openRoutineDetail(this.state.activeRoutineId);
        } else {
            this.navigateTo('workouts');
        }
    },

    renderWorkoutPlan: function (workout) {
        const listEl = document.getElementById('workout-plan-list');
        listEl.innerHTML = '';

        const notesContainer = document.getElementById('workout-plan-notes-container');
        if (notesContainer) {
            const notesText = workout.notes || '';
            const isEditing = notesContainer.dataset.editing === "true";
            
            if (isEditing) {
                notesContainer.innerHTML = `
                    <textarea id="workout-notes-edit" style="width:100%; min-height:80px; margin-bottom:8px;" placeholder="Pace, tempo, or URLs...">${notesText}</textarea>
                    <div class="flex-row">
                        <button class="btn btn-primary btn-sm" onclick="app.saveWorkoutNotes('${workout.id}')">Save Notes</button>
                    </div>
                `;
            } else {
                notesContainer.innerHTML = `
                    <div class="notes-display" onclick="app.toggleNotesEdit('${workout.id}')" style="background:var(--bg-card); padding:12px; border-radius:8px; border:1px solid var(--border-color); cursor:text; min-height:40px; white-space: pre-wrap; text-align: left;">${notesText ? app.linkify(notesText) : '<span class="text-secondary" style="font-size:14px; font-style:italic;">Tap to add pacing, instructions, or URLs...</span>'}</div>
                `;
            }
        }

        if (!workout.exercises || workout.exercises.length === 0) {
            listEl.innerHTML = `<div class="text-center text-secondary">No exercises. Add one!</div>`;
            return;
        }

        const allExercises = store.getExercises();

        workout.exercises.forEach((exItem, idx) => {
            const exId = typeof exItem === 'string' ? exItem : exItem.id;
            const targetSets = typeof exItem === 'string' ? 3 : (exItem.targetSets || 3);

            const exerciseData = allExercises.find(e => e.id === exId) || {
                id: exId,
                name: (typeof exItem === 'object' && exItem.name) ? exItem.name : 'Archived Exercise',
                equipment: '',
                type: 'weight_reps'
            };

            const displayName = exerciseData.name === 'Unknown' ? 'Unknown' : store.getExerciseDisplayName(exerciseData);

            const item = document.createElement('div');
            item.className = 'card flex-col';
            item.style.marginBottom = '8px';
            item.style.padding = '12px';
            item.dataset.index = idx;
            item.dataset.type = 'plan';

            item.innerHTML = `
                <div class="flex-row justify-between align-center" style="margin-bottom:8px;">
                    <div class="flex-row align-center">
                        <div class="drag-handle" draggable="true">≡</div>
                        <div style="font-weight:600;">${displayName}</div>
                    </div>
                    <div class="text-secondary" style="font-size:12px;">${exerciseData.equipment}</div>
                </div>
                <div class="flex-row justify-between align-center" style="background:var(--bg-color); padding:8px; border-radius:4px;">
                    <div class="text-secondary" style="font-size:14px;">Target Sets</div>
                    <div class="flex-row align-center">
                        <button class="btn btn-sm" style="padding:4px 10px;" onclick="app.adjustTargetSets('${workout.id}', ${idx}, -1)">-</button>
                        <div style="width:40px; text-align:center; font-weight:bold; font-size:16px;">${targetSets}</div>
                        <button class="btn btn-sm" style="padding:4px 10px;" onclick="app.adjustTargetSets('${workout.id}', ${idx}, 1)">+</button>
                        <button class="btn btn-sm btn-danger" style="margin-left:8px;" onclick="app.confirmRemoveExercise('${this.state.activeRoutineId}', '${workout.id}', ${idx})">Remove</button>
                    </div>
                </div>
            `;

            // Selective Drag listeners on handle
            const handle = item.querySelector('.drag-handle');
            handle.addEventListener('dragstart', (e) => app.handleDragStart(e, item));
            item.addEventListener('dragover', (e) => app.handleDragOver(e));
            item.addEventListener('drop', (e) => app.handleDrop(e));
            handle.addEventListener('dragend', (e) => app.handleDragEnd(e, item));

            listEl.appendChild(item);
        });

        // Render Dashboard Heat Map (Last 7 Days)
        this.renderMuscleHeatmap('dashboard-heatmap-container', new Date(), 'dashboard-heatmap-detail');
    },

    adjustTargetSets: function (workoutId, index, delta) {
        let workout;
        if (this.state.activeRoutineId === '__unique__') {
            const ex = this.state.uniqueWorkout.exercises[index];
            if (ex) {
                ex.targetSets = Math.max(1, (ex.targetSets || 3) + delta);
            }
            workout = this.state.uniqueWorkout;
        } else {
            store.updateExerciseTargetSets(this.state.activeRoutineId, workoutId, index, delta);
            const routine = store.getRoutines().find(r => r.id === this.state.activeRoutineId);
            workout = routine.workouts.find(w => w.id === workoutId);
        }
        this.renderWorkoutPlan(workout);
    },

    toggleNotesEdit: function (workoutId) {
        const notesContainer = document.getElementById('workout-plan-notes-container');
        if (notesContainer) {
            notesContainer.dataset.editing = "true";
            // Re-render specifically using the active workout object
            let workout;
            if (this.state.activeRoutineId === '__unique__') {
                workout = this.state.uniqueWorkout;
            } else {
                const routine = store.getRoutines().find(r => r.id === this.state.activeRoutineId);
                workout = routine.workouts.find(w => w.id === workoutId);
            }
            this.renderWorkoutPlan(workout);
            setTimeout(() => {
                const ta = document.getElementById('workout-notes-edit');
                if (ta) ta.focus();
            }, 50);
        }
    },

    saveWorkoutNotes: function (workoutId) {
        const ta = document.getElementById('workout-notes-edit');
        if (!ta) return;
        
        const newNotes = ta.value.trim();
        
        let workout;
        if (this.state.activeRoutineId === '__unique__') {
            this.state.uniqueWorkout.notes = newNotes;
            workout = this.state.uniqueWorkout;
        } else {
            store.updateWorkoutNotes(this.state.activeRoutineId, workoutId, newNotes);
            const routine = store.getRoutines().find(r => r.id === this.state.activeRoutineId);
            workout = routine.workouts.find(w => w.id === workoutId);
        }
        
        const notesContainer = document.getElementById('workout-plan-notes-container');
        if (notesContainer) {
            notesContainer.dataset.editing = "false";
        }
        
        this.renderWorkoutPlan(workout);
    },

    linkify: function (text) {
        // Regex to find URLs and convert to clickable a-tags
        const urlRegex = /(https?:\/\/[^\s]+)/g;
        return text.replace(urlRegex, function(url) {
            return `<a href="${url}" target="_blank" style="color: var(--primary-color); text-decoration: underline;" onclick="event.stopPropagation()">${url}</a>`;
        });
    },

    _pickerIsActiveSession: false,

    showAddExercisePickerModal: function (isActiveSession = false, filter = '') {
        this._pickerIsActiveSession = !!isActiveSession;
        const modal = document.getElementById('modal-overlay');
        const content = document.getElementById('modal-content');

        const muscleGroups = ['Abdominals', 'Arms', 'Back', 'Chest', 'Legs', 'Shoulders', 'Whole Body'];
        const equipments = ['Barbell', 'Dumbbell', 'Kettlebell', 'Machine', 'Cable', 'Cable Machine', 'Plate Machine', 'Medicine Ball', 'Bodyweight', 'Other'];
        const specificMusclesList = [
            'Upper Chest', 'Lower Chest', 'Lats', 'Traps', 'Rhomboids', 'Lower Back',
            'Front Delts', 'Side Delts', 'Rear Delts', 'Rotator Cuff', 'Biceps', 'Triceps',
            'Forearms', 'Quadriceps', 'Hamstrings', 'Glutes', 'Calves', 'Hip Flexors', 'Groin', 'Shins',
            'Neck', 'Abdominals'
        ];

        const escapedFilter = String(filter || '').replace(/"/g, '&quot;');

        let html = `<h2>Select Exercise</h2>
        <div class="input-group" style="margin-bottom: 8px;">
            <input type="text" placeholder="Search exercises..." value="${escapedFilter}"
                oninput="app.renderPickerExerciseList()"
                id="picker-search">
        </div>
        <div class="flex-row" style="gap: 8px; margin-bottom: 8px;">
            <div class="input-group" style="flex: 1; margin-bottom: 0;">
                <select id="picker-filter-muscle-group" onchange="app.renderPickerExerciseList()">
                    <option value="">All Muscle Groups</option>
                    ${muscleGroups.map(g => `<option value="${g}">${g}</option>`).join('')}
                </select>
            </div>
            <div class="input-group" style="flex: 1; margin-bottom: 0;">
                <select id="picker-filter-equipment" onchange="app.renderPickerExerciseList()">
                    <option value="">All Equipment</option>
                    ${equipments.map(eq => `<option value="${eq}">${eq}</option>`).join('')}
                </select>
            </div>
        </div>
        <div style="margin-bottom: 12px;">
            <button class="btn btn-sm" id="picker-specific-toggle-btn" type="button" onclick="app.togglePickerSpecificMuscleFilter()" style="width: 100%; display: flex; justify-content: space-between; align-items: center; background: var(--surface-color); border: 1px solid var(--border-color, #444); color: var(--text-primary); padding: 8px 12px; font-size: 13px;">
                <span id="picker-specific-filter-label">Filter Specific Muscles (0 selected)</span>
                <span id="picker-specific-toggle-arrow">▾</span>
            </button>
            <div id="picker-specific-muscles-panel" class="hidden" style="background: var(--surface-color); border: 1px solid var(--border-color, #444); border-radius: 8px; padding: 10px; max-height: 180px; overflow-y: auto; margin-top: 6px;">
                <div class="flex-row justify-between align-center" style="margin-bottom: 8px; border-bottom: 1px solid var(--border-color, #444); padding-bottom: 4px;">
                    <span style="font-size: 12px; font-weight: bold; color: var(--text-secondary);">Specific Muscles</span>
                    <button class="btn btn-sm" type="button" onclick="app.clearPickerSpecificMuscleFilter()" style="padding: 2px 8px; font-size: 11px;">Clear All</button>
                </div>
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px;">
                    ${specificMusclesList.map(m => `
                        <label style="display: flex; align-items: center; font-size: 12px; cursor: pointer;">
                            <input type="checkbox" class="picker-filter-specific-checkbox" value="${m}" onchange="app.handlePickerSpecificMuscleFilterChange()" style="margin-right: 6px; width: auto;">
                            ${m}
                        </label>
                    `).join('')}
                </div>
            </div>
        </div>
        <div style="margin-bottom: 12px;">
            <button class="btn btn-primary" style="width:100%;" onclick="app.showAddExerciseModal(true, ${this._pickerIsActiveSession})">+ Create New Exercise</button>
        </div>
        <div id="picker-list" style="max-height: 320px; overflow-y: auto;"></div>
        <button class="btn btn-danger" style="width:100%; margin-top:12px;" onclick="closeModal()">Cancel</button>`;

        content.innerHTML = html;
        modal.classList.remove('hidden');

        this.renderPickerExerciseList();

        const searchInput = document.getElementById('picker-search');
        if (searchInput) {
            searchInput.focus();
            if (filter) {
                searchInput.setSelectionRange(filter.length, filter.length);
            }
        }
    },

    togglePickerSpecificMuscleFilter: function () {
        const panel = document.getElementById('picker-specific-muscles-panel');
        const arrow = document.getElementById('picker-specific-toggle-arrow');
        if (!panel) return;
        if (panel.classList.contains('hidden')) {
            panel.classList.remove('hidden');
            if (arrow) arrow.innerText = '▴';
        } else {
            panel.classList.add('hidden');
            if (arrow) arrow.innerText = '▾';
        }
    },

    clearPickerSpecificMuscleFilter: function () {
        document.querySelectorAll('.picker-filter-specific-checkbox').forEach(cb => cb.checked = false);
        this.handlePickerSpecificMuscleFilterChange();
    },

    handlePickerSpecificMuscleFilterChange: function () {
        const selected = Array.from(document.querySelectorAll('.picker-filter-specific-checkbox:checked')).map(cb => cb.value);
        const label = document.getElementById('picker-specific-filter-label');
        if (label) {
            label.innerText = selected.length > 0 ? `Specific Muscles (${selected.length} selected)` : 'Filter Specific Muscles (0 selected)';
        }
        this.renderPickerExerciseList();
    },

    renderPickerExerciseList: function () {
        const listEl = document.getElementById('picker-list');
        if (!listEl) return;

        const exercises = store.getExercises();
        const searchInput = document.getElementById('picker-search');
        const searchText = searchInput ? searchInput.value.toLowerCase().trim() : '';
        const groupEl = document.getElementById('picker-filter-muscle-group');
        const filterGroup = groupEl ? groupEl.value : '';
        const eqEl = document.getElementById('picker-filter-equipment');
        const filterEquipment = eqEl ? eqEl.value : '';
        const selectedSpecifics = Array.from(document.querySelectorAll('.picker-filter-specific-checkbox:checked')).map(cb => cb.value);

        const baseFiltered = exercises.filter(ex => {
            const displayName = store.getExerciseDisplayName(ex).toLowerCase();
            const matchesSearch = !searchText || displayName.includes(searchText) || (ex.name && ex.name.toLowerCase().includes(searchText));

            const exEq = (ex.equipment || '').toLowerCase();
            const matchesEquipment = !filterEquipment || exEq === filterEquipment.toLowerCase();

            const exGroup = ex.muscleGroup || ex.primaryBodyPart || '';
            const matchesGroup = !filterGroup || exGroup === filterGroup;

            return matchesSearch && matchesEquipment && matchesGroup;
        });

        let finalExercises = [];
        if (selectedSpecifics.length === 0) {
            finalExercises = [...baseFiltered].sort((a, b) =>
                store.getExerciseDisplayName(a).localeCompare(store.getExerciseDisplayName(b))
            );
        } else {
            const exactMatches = [];
            const partialMatches = [];
            baseFiltered.forEach(ex => {
                const exMuscles = ex.specificMuscles || ex.secondaryBodyParts || [];
                const hasAll = selectedSpecifics.every(sm => exMuscles.includes(sm));
                const hasSome = selectedSpecifics.some(sm => exMuscles.includes(sm));
                if (hasAll) {
                    exactMatches.push(ex);
                } else if (hasSome) {
                    partialMatches.push(ex);
                }
            });
            exactMatches.sort((a, b) => store.getExerciseDisplayName(a).localeCompare(store.getExerciseDisplayName(b)));
            partialMatches.sort((a, b) => store.getExerciseDisplayName(a).localeCompare(store.getExerciseDisplayName(b)));
            finalExercises = [...exactMatches, ...partialMatches];
        }

        if (finalExercises.length === 0) {
            listEl.innerHTML = `<p class="text-center text-secondary" style="padding: 16px 0;">No exercises match your criteria.</p>`;
            return;
        }

        const isActiveSession = this._pickerIsActiveSession;
        let html = '';
        finalExercises.forEach(ex => {
            const exGroup = ex.muscleGroup || ex.primaryBodyPart || '';
            const specifics = ex.specificMuscles || ex.secondaryBodyParts || [];
            const groupHtml = exGroup ? `<span style="color:var(--primary-color); font-weight:600;">${exGroup}</span> &bull; ` : '';
            const specificsHtml = specifics.length > 0 ? `<div style="font-size:11px; color:var(--text-secondary); margin-top:2px;">${specifics.join(', ')}</div>` : '';
            html += `
                <div class="card" style="margin-bottom:8px; cursor:pointer; padding:12px;" onclick="app.handleExercisePicked('${ex.id}', ${isActiveSession})">
                    <div style="font-weight:600;">${store.getExerciseDisplayName(ex)}</div>
                    <div style="font-size:12px; color:var(--text-secondary); margin-top:2px;">${groupHtml}${ex.equipment || 'Bodyweight'}</div>
                    ${specificsHtml}
                </div>
            `;
        });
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
        let workout;
        if (this.state.activeRoutineId === '__unique__') {
            this.state.uniqueWorkout.exercises.push({ id: exId, targetSets: 3 });
            workout = this.state.uniqueWorkout;
        } else {
            store.addExerciseToWorkout(this.state.activeRoutineId, this.state.activeWorkoutId, exId);
            const routine = store.getRoutines().find(r => r.id === this.state.activeRoutineId);
            workout = routine.workouts.find(w => w.id === this.state.activeWorkoutId);
        }

        closeModal();
        this.renderWorkoutPlan(workout);
    },

    showAddExerciseToSessionModal: function (exId) {
        const exDef = store.getExercises().find(e => e.id === exId);
        if (!exDef || !this.activeLog) return;

        const exName = store.getExerciseDisplayName(exDef);
        const isEstablishedRoutine = this.activeLog.routine_id !== '__unique__' && Boolean(
            store.getRoutines().find(r => r.id === this.activeLog.routine_id)?.workouts?.find(w => w.id === this.activeLog.workout_id)
        );

        const modal = document.getElementById('modal-overlay');
        const content = document.getElementById('modal-content');

        const promptText = isEstablishedRoutine
            ? `Would you like to add <strong>${exName}</strong> to this workout permanently, or only to the current session?`
            : `Would you like to add <strong>${exName}</strong> to the current session?`;

        const addPermBtn = isEstablishedRoutine
            ? `<button class="btn btn-primary" style="width:100%;" onclick="app.confirmAddExerciseToActiveSession('${exId}', true)">Add Permanently</button>`
            : '';

        const addSessionClass = isEstablishedRoutine ? 'btn' : 'btn btn-primary';

        content.innerHTML = `
            <h2>Add Exercise</h2>
            <p class="text-secondary" style="font-size:14px; margin-bottom:20px;">${promptText}</p>
            <div class="flex-col" style="gap: 10px;">
                ${addPermBtn}
                <button class="${addSessionClass}" style="width:100%;" onclick="app.confirmAddExerciseToActiveSession('${exId}', false)">Add to Current Session</button>
                <button class="btn btn-danger" style="width:100%;" onclick="closeModal()">Cancel</button>
            </div>
        `;
        modal.classList.remove('hidden');
    },

    addExerciseToActiveSessionLog: function (exId) {
        this.showAddExerciseToSessionModal(exId);
    },

    confirmAddExerciseToActiveSession: function (exId, addPermanently = false) {
        const exDef = store.getExercises().find(e => e.id === exId);
        if (!exDef || !this.activeLog) return;

        const exType = exDef.type || 'weight_reps';
        let defaultSet = { completed: false };
        if (exType === 'weight_reps') {
            defaultSet.weight = '';
            defaultSet.reps = '';
        } else if (exType === 'reps_only') {
            defaultSet.reps = '';
        } else if (exType === 'duration') {
            defaultSet.duration = '';
            defaultSet.duration_hrs = '';
            defaultSet.duration_mins = '';
            defaultSet.duration_secs = '';
        } else if (exType === 'laps') {
            defaultSet.laps = '';
        } else if (exType === 'distance') {
            defaultSet.distance = '';
            defaultSet.unit = 'feet';
        } else if (exType === 'weight_distance') {
            defaultSet.weight = '';
            defaultSet.distance = '';
            defaultSet.unit = 'feet';
        } else if (exType === 'weight_duration') {
            defaultSet.weight = '';
            defaultSet.duration = '';
            defaultSet.duration_hrs = '';
            defaultSet.duration_mins = '';
            defaultSet.duration_secs = '';
        }

        this.activeLog.exercises.push({
            exercise_id: exId,
            name: store.getExerciseDisplayName(exDef),
            sets: [defaultSet]
        });

        if (addPermanently && this.activeLog.routine_id !== '__unique__') {
            store.addExerciseToWorkout(this.activeLog.routine_id, this.activeLog.workout_id, exId);
        }

        store.saveActiveSession(this.activeLog);
        closeModal();
        this.renderActiveSession();
    },

    // --- Active Session ---

    activeLog: null,
    activeTimerInterval: null,

    startWorkoutSession: function () {
        let routine, workout;
        if (this.state.activeRoutineId === '__unique__') {
            routine = { id: '__unique__', name: 'Unique Session' };
            workout = this.state.uniqueWorkout;
        } else {
            routine = store.getRoutines().find(r => r.id === this.state.activeRoutineId);
            workout = routine.workouts.find(w => w.id === this.state.activeWorkoutId);
        }

        if (!workout) return;

        this.activeLog = {
            routine_id: routine.id,
            routine_name: routine.name,
            workout_id: workout.id,
            name: workout.name,
            start_time: new Date().toISOString(),
            exercises: workout.exercises.map(exItem => {
                const exId = typeof exItem === 'string' ? exItem : exItem.id;
                const targetSets = typeof exItem === 'string' ? 3 : (exItem.targetSets || 3);
                const exDef = store.getExercises().find(e => e.id === exId);

                const sets = [];
                const lastLog = store.getLastLogForExercise(exId);

                const exType = exDef ? exDef.type : 'weight_reps';
                for (let i = 0; i < targetSets; i++) {
                    let nextSet = { weight: '', reps: '', completed: false };
                    if (lastLog && lastLog.sets[i]) {
                        nextSet.placeholderWeight = lastLog.sets[i].weight;
                        nextSet.placeholderReps = lastLog.sets[i].reps;
                        if (lastLog.sets[i].distance) nextSet.placeholderDistance = lastLog.sets[i].distance;
                        if (lastLog.sets[i].unit) nextSet.unit = lastLog.sets[i].unit;
                    } else if (lastLog && lastLog.sets.length > 0) {
                        nextSet.placeholderWeight = lastLog.sets[0].weight;
                        nextSet.placeholderReps = lastLog.sets[0].reps;
                        if (lastLog.sets[0].distance) nextSet.placeholderDistance = lastLog.sets[0].distance;
                        if (lastLog.sets[0].unit) nextSet.unit = lastLog.sets[0].unit;
                    }
                    if (exType === 'weight_distance' || exType === 'distance') {
                        nextSet.distance = '';
                        nextSet.unit = nextSet.unit || 'feet';
                    }
                    sets.push(nextSet);
                }

                return {
                    exercise_id: exId,
                    name: exDef ? store.getExerciseDisplayName(exDef) : ((typeof exItem === 'object' && exItem.name) ? exItem.name : 'Archived Exercise'),
                    sets: sets
                };
            }),
            notes: workout.notes || ''
        };

        this.startTimer();
        store.saveActiveSession(this.activeLog);
        
        // Add a history buffer state specifically for the workout
        history.pushState({ workout: true }, null, window.location.pathname);
        
        this.renderActiveSession();
        navigateTo('active-workout');
    },

    startTimer: function () {
        if (this.activeTimerInterval) clearInterval(this.activeTimerInterval);
        const startTime = new Date(this.activeLog.start_time).getTime();

        this.activeTimerInterval = setInterval(() => {
            const now = new Date().getTime();
            const diffSecs = Math.floor((now - startTime) / 1000);
            const mins = Math.floor(diffSecs / 60);
            const secs = diffSecs % 60;
            const timeStr = String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');

            const timerEl = document.getElementById('active-timer');
            if (timerEl) {
                timerEl.innerText = timeStr;
            }
        }, 1000);
    },

    renderActiveSession: function () {
        document.getElementById('active-workout-title').innerText = this.activeLog.name;
        
        const notesContainer = document.getElementById('active-workout-notes');
        if (notesContainer && this.activeLog.notes) {
            notesContainer.style.display = 'block';
            // Replace newlines with <br> for proper rendering
            const formattedNotes = this.activeLog.notes.replace(/\n/g, '<br>');
            notesContainer.innerHTML = app.linkify(formattedNotes);
        } else if (notesContainer) {
            notesContainer.style.display = 'none';
        }

        const listEl = document.getElementById('active-exercise-list');
        listEl.innerHTML = '';

        this.activeLog.exercises.forEach((exLog, index) => {
            const lastLog = store.getLastLogForExercise(exLog.exercise_id);
            const exDef = store.getExercises().find(e => e.id === exLog.exercise_id);
            const exType = exDef ? exDef.type : 'weight_reps';

            const card = document.createElement('div');
            card.className = 'card';
            card.dataset.index = index;
            card.dataset.type = 'active';

            let html = `<div style="margin-bottom:12px;" class="flex-row align-center justify-between">
                    <div class="flex-row align-center" style="flex:1;">
                        <div class="drag-handle" draggable="true">≡</div>
                        <div style="flex:1">
                            <div style="font-weight:700; font-size:18px;">${exLog.name}</div>`;

            // PB 1RM and Most Recent 1RM display above Last:
            if (exType === 'weight_reps') {
                const est1RM = store.getEstimated1RMForExercise(exLog.exercise_id, exLog.name);
                const pbStr = (est1RM && est1RM.pb1RM !== null) ? `${est1RM.pb1RM} lbs` : 'none';
                const recentStr = (est1RM && est1RM.mostRecent1RM !== null) ? `${est1RM.mostRecent1RM} lbs` : 'none';
                html += `<div class="text-secondary" style="font-size:12px; margin-top:2px; display:flex; flex-wrap:wrap; column-gap:8px; row-gap:2px;"><span style="white-space:nowrap;">PB 1RM: <span style="color:var(--text-primary); font-weight:600;">${pbStr}</span></span><span style="white-space:nowrap;">Most Recent 1RM: <span style="color:var(--text-primary); font-weight:600;">${recentStr}</span></span></div>`;
            }

            if (lastLog && Array.isArray(lastLog.sets) && lastLog.sets.length > 0) {
                const isNonEmpty = (v) => v !== undefined && v !== null && String(v).trim() !== '';
                const toNum = (v) => {
                    const n = parseFloat(v);
                    return Number.isFinite(n) ? n : -Infinity;
                };

                const isUni = (exDef && exDef.split === 'unilateral') || /unilateral/i.test(exLog.name || '');
                let validSets = lastLog.sets.filter(s => s && s.completed);
                if (exType === 'weight_reps') {
                    validSets = validSets.filter(s => isNonEmpty(s.weight) && isNonEmpty(s.reps));
                } else if (exType === 'reps_only') {
                    validSets = validSets.filter(s => isNonEmpty(s.reps));
                } else if (exType === 'duration') {
                    validSets = validSets.filter(s => isNonEmpty(s.duration) || isNonEmpty(s.reps));
                } else if (exType === 'laps') {
                    validSets = validSets.filter(s => isNonEmpty(s.laps) || isNonEmpty(s.reps));
                } else if (exType === 'distance') {
                    validSets = validSets.filter(s => isNonEmpty(s.distance) || isNonEmpty(s.reps));
                } else if (exType === 'weight_distance') {
                    validSets = validSets.filter(s => isNonEmpty(s.weight) || isNonEmpty(s.distance));
                } else if (exType === 'weight_duration') {
                    validSets = validSets.filter(s => isNonEmpty(s.weight) || isNonEmpty(s.duration) || isNonEmpty(s.reps));
                }

                let bestSet = null;
                if (validSets.length > 0) {
                    if (exType === 'reps_only') {
                        bestSet = validSets.reduce((prev, curr) => {
                            const prevR = store.parseReps(prev.reps, isUni).oneRMReps || 0;
                            const currR = store.parseReps(curr.reps, isUni).oneRMReps || 0;
                            return currR > prevR ? curr : prev;
                        }, validSets[0]);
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
                    let bestDisplay = '';
                    if (exType === 'duration') {
                        bestDisplay = `${bestSet.duration || bestSet.reps || '00:00:00'}`;
                    } else if (exType === 'laps') {
                        bestDisplay = `${bestSet.laps || bestSet.reps || 0} Laps`;
                    } else if (exType === 'distance') {
                        bestDisplay = `${bestSet.distance || bestSet.reps || '0.0 miles'}`;
                    } else if (exType === 'weight_distance') {
                        bestDisplay = `${bestSet.weight || 0}lbs x ${bestSet.distance || 0} ${bestSet.unit || 'feet'}`;
                    } else if (exType === 'weight_duration') {
                        bestDisplay = `${bestSet.weight || 0}lbs x ${bestSet.duration || bestSet.reps || '00:00:00'}`;
                    } else if (exType === 'reps_only') {
                        bestDisplay = `${bestSet.reps || 0} reps`;
                    } else {
                        const hasSlash = String(bestSet.reps).includes('/');
                        const uniSuffix = isUni && !hasSlash ? ' (ea)' : '';
                        bestDisplay = `${bestSet.weight}lbs x ${bestSet.reps}${uniSuffix}`;
                    }
                    html += `<div class="text-secondary" style="font-size:12px;">Last: ${bestDisplay}</div>`;
                }
            }

            html += `</div></div>
                    <button class="btn btn-sm btn-danger" style="padding: 4px 8px; font-size: 11px; margin-left: 8px;" 
                        onclick="app.removeExerciseFromActiveSession(${index})">Remove</button>
                </div>`;

            const isUnilateral = (exDef && exDef.split === 'unilateral') || /unilateral/i.test(exLog.name || '');
            const repsHeader = isUnilateral ? 'Reps (ea)' : 'Reps';

            let headerHTML = '';
            if (exType === 'reps_only') {
                headerHTML = `
                    <div style="width:30px;">#</div>
                    <div style="flex:1; margin-right:8px;">${repsHeader}</div>
                    <div style="width:80px; text-align:center;">Status</div>
                `;
            } else if (exType === 'laps') {
                headerHTML = `
                    <div style="width:30px;">#</div>
                    <div style="flex:1; margin-right:8px;">Laps</div>
                    <div style="width:80px; text-align:center;">Status</div>
                `;
            } else if (exType === 'distance') {
                headerHTML = `
                    <div style="width:24px; text-align:center;">#</div>
                    <div style="flex:1; margin-right:6px;">Distance</div>
                    <div style="width:75px; text-align:center; margin-right:6px;">Unit</div>
                    <div style="width:72px; text-align:center;">Status</div>
                `;
            } else if (exType === 'weight_distance') {
                headerHTML = `
                    <div style="width:24px; text-align:center;">#</div>
                    <div style="width:58px; text-align:center;">lbs</div>
                    <div style="width:58px; text-align:center;">Dist</div>
                    <div style="width:62px; text-align:center;">Unit</div>
                    <div style="width:72px; text-align:center;">Status</div>
                `;
            } else if (exType === 'duration') {
                headerHTML = `
                    <div style="width:30px;">#</div>
                    <div style="flex:1; margin-right:8px; text-align:center;">Time (hh : mm : ss)</div>
                    <div style="width:80px; text-align:center;">Status</div>
                `;
            } else if (exType === 'weight_duration') {
                headerHTML = `
                    <div style="width:30px;">#</div>
                    <div style="width:60px; margin-right:8px;">lbs</div>
                    <div style="flex:1; margin-right:8px; text-align:center;">Time (hh : mm : ss)</div>
                    <div style="width:80px; text-align:center;">Status</div>
                `;
            } else {
                headerHTML = `
                    <div style="width:30px;">#</div>
                    <div style="flex:1; margin-right:8px;">lbs</div>
                    <div style="flex:1; margin-right:8px;">${repsHeader}</div>
                    <div style="width:80px; text-align:center;">Status</div>
                `;
            }

            const isWeightDist = exType === 'weight_distance';
            const rowGap = isWeightDist ? 'gap:6px;' : '';

            html += `<div class="flex-row text-secondary" style="font-size:12px; margin-bottom:4px; align-items:flex-end; ${rowGap}">
                    ${headerHTML}
                </div>`;

            exLog.sets.forEach((set, setIdx) => {
                const btnClass = set.completed ? 'btn btn-primary' : 'btn';
                const btnText = set.completed ? 'Done ✓' : 'Record';
                const opacity = set.completed ? '0.7' : '1';
                
                const pWeight = set.placeholderWeight || '0';
                const pReps = set.placeholderReps || '0';

                let inputsHTML = '';
                if (exType === 'reps_only') {
                    inputsHTML = isUnilateral
                        ? `<input type="text" value="${set.reps || ''}" placeholder="${pReps || '10 or 10/8'}"
                            oninput="app.updateSet(${index}, ${setIdx}, 'reps', this.value)" style="flex:1; margin-right:8px;">`
                        : `<input type="number" value="${set.reps || ''}" placeholder="${pReps}"
                            oninput="app.updateSet(${index}, ${setIdx}, 'reps', this.value)" style="flex:1; margin-right:8px;">`;
                } else if (exType === 'laps') {
                    inputsHTML = `
                        <input type="number" value="${set.laps || ''}" placeholder="0"
                            oninput="app.updateSet(${index}, ${setIdx}, 'laps', this.value)" style="flex:1; margin-right:8px;">
                    `;
                } else if (exType === 'distance') {
                    inputsHTML = `
                        <input type="number" step="any" inputmode="decimal" value="${set.distance || ''}" placeholder="0.0"
                            oninput="app.updateSet(${index}, ${setIdx}, 'distance', this.value)" style="flex:1; min-width:0; margin-right:6px;">
                        <select onchange="app.updateSet(${index}, ${setIdx}, 'unit', this.value)" class="set-select-unit" style="width:75px; margin-right:6px;">
                            <option value="feet" ${set.unit === 'feet' || !set.unit ? 'selected' : ''}>ft</option>
                            <option value="yards" ${set.unit === 'yards' ? 'selected' : ''}>yd</option>
                            <option value="meters" ${set.unit === 'meters' ? 'selected' : ''}>m</option>
                            <option value="kilometers" ${set.unit === 'kilometers' ? 'selected' : ''}>km</option>
                            <option value="miles" ${set.unit === 'miles' ? 'selected' : ''}>mi</option>
                        </select>
                    `;
                } else if (exType === 'duration') {
                    inputsHTML = `
                        <div class="flex-row align-center" style="flex:1; margin-right:8px; gap:4px;">
                            <input type="text" maxlength="2" inputmode="numeric" pattern="[0-9]*" value="${set.duration_hrs || ''}" placeholder="00"
                                oninput="app.updateDurationField(${index}, ${setIdx}, 'duration_hrs', this.value)" style="width:34px; text-align:center; padding: 4px;">
                            <span>:</span>
                            <input type="text" maxlength="2" inputmode="numeric" pattern="[0-9]*" value="${set.duration_mins || ''}" placeholder="00"
                                oninput="app.updateDurationField(${index}, ${setIdx}, 'duration_mins', this.value)" style="width:34px; text-align:center; padding: 4px;">
                            <span>:</span>
                            <input type="text" maxlength="2" inputmode="numeric" pattern="[0-9]*" value="${set.duration_secs || ''}" placeholder="00"
                                oninput="app.updateDurationField(${index}, ${setIdx}, 'duration_secs', this.value)" style="width:34px; text-align:center; padding: 4px;">
                        </div>
                    `;
                } else if (exType === 'weight_distance') {
                    const pDist = set.placeholderDistance || '0.0';
                    inputsHTML = `
                        <input type="number" value="${set.weight || ''}" placeholder="${pWeight}"
                            oninput="app.updateSet(${index}, ${setIdx}, 'weight', this.value)" class="set-input-weight">
                        <input type="number" step="any" inputmode="decimal" value="${set.distance || ''}" placeholder="${pDist}"
                            oninput="app.updateSet(${index}, ${setIdx}, 'distance', this.value)" class="set-input-dist">
                        <select onchange="app.updateSet(${index}, ${setIdx}, 'unit', this.value)" class="set-select-unit">
                            <option value="feet" ${set.unit === 'feet' || !set.unit ? 'selected' : ''}>ft</option>
                            <option value="yards" ${set.unit === 'yards' ? 'selected' : ''}>yd</option>
                            <option value="meters" ${set.unit === 'meters' ? 'selected' : ''}>m</option>
                            <option value="kilometers" ${set.unit === 'kilometers' ? 'selected' : ''}>km</option>
                            <option value="miles" ${set.unit === 'miles' ? 'selected' : ''}>mi</option>
                        </select>
                    `;
                } else if (exType === 'weight_duration') {
                    inputsHTML = `
                        <input type="number" value="${set.weight || ''}" placeholder="${pWeight}"
                            oninput="app.updateSet(${index}, ${setIdx}, 'weight', this.value)" style="width:60px; margin-right:8px;">
                        <div class="flex-row align-center" style="flex:1; margin-right:8px; gap:4px;">
                            <input type="text" maxlength="2" inputmode="numeric" pattern="[0-9]*" value="${set.duration_hrs || ''}" placeholder="00"
                                oninput="app.updateDurationField(${index}, ${setIdx}, 'duration_hrs', this.value)" style="width:30px; text-align:center; padding: 4px;">
                            <span>:</span>
                            <input type="text" maxlength="2" inputmode="numeric" pattern="[0-9]*" value="${set.duration_mins || ''}" placeholder="00"
                                oninput="app.updateDurationField(${index}, ${setIdx}, 'duration_mins', this.value)" style="width:30px; text-align:center; padding: 4px;">
                            <span>:</span>
                            <input type="text" maxlength="2" inputmode="numeric" pattern="[0-9]*" value="${set.duration_secs || ''}" placeholder="00"
                                oninput="app.updateDurationField(${index}, ${setIdx}, 'duration_secs', this.value)" style="width:30px; text-align:center; padding: 4px;">
                        </div>
                    `;
                } else {
                    const repsInputHTML = isUnilateral
                        ? `<input type="text" value="${set.reps || ''}" placeholder="${pReps || '10 or 10/8'}"
                            oninput="app.updateSet(${index}, ${setIdx}, 'reps', this.value)" style="flex:1; margin-right:8px;">`
                        : `<input type="number" value="${set.reps || ''}" placeholder="${pReps}"
                            oninput="app.updateSet(${index}, ${setIdx}, 'reps', this.value)" style="flex:1; margin-right:8px;">`;
                    inputsHTML = `
                        <input type="number" value="${set.weight || ''}" placeholder="${pWeight}"
                            oninput="app.updateSet(${index}, ${setIdx}, 'weight', this.value)" style="flex:1; margin-right:8px;">
                        ${repsInputHTML}
                    `;
                }

                const numWidth = isWeightDist ? '24px' : '30px';
                const btnBoxWidth = isWeightDist ? '72px' : '80px';
                html += `<div class="flex-row" style="margin-bottom:8px; align-items:center; opacity:${opacity}; ${rowGap}">
                        <div style="width:${numWidth}; font-weight:bold; text-align:center;">${setIdx + 1}</div>
                        ${inputsHTML}
                        <div style="width:${btnBoxWidth};">
                            <button class="${btnClass}" style="width:100%; padding:6px 0; font-size:12px;"
                                onclick="app.toggleSetComplete(${index}, ${setIdx})">${btnText}</button>
                        </div>
                    </div>`;
            });

            html += `<div class="text-center" style="margin-top:8px;">
                    <button class="btn btn-sm" onclick="app.addSetToExercise(${index})">+ Add Set</button>
                </div>`;

            card.innerHTML = html;

            const handle = card.querySelector('.drag-handle');
            handle.addEventListener('dragstart', (e) => app.handleDragStart(e, card));
            card.addEventListener('dragover', (e) => app.handleDragOver(e));
            card.addEventListener('drop', (e) => app.handleDrop(e));
            handle.addEventListener('dragend', (e) => app.handleDragEnd(e, card));

            listEl.appendChild(card);
        });
    },

    removeExerciseFromActiveSession: function (index) {
        if (!this.activeLog || !this.activeLog.exercises[index]) return;
        const exLog = this.activeLog.exercises[index];

        let canRemovePermanently = false;
        if (this.activeLog.routine_id !== '__unique__') {
            const routine = store.getRoutines().find(r => r.id === this.activeLog.routine_id);
            const workout = routine && routine.workouts ? routine.workouts.find(w => w.id === this.activeLog.workout_id) : null;
            if (workout && Array.isArray(workout.exercises)) {
                canRemovePermanently = workout.exercises.some(e => (typeof e === 'string' ? e : e.id) === exLog.exercise_id);
            }
        }

        const modal = document.getElementById('modal-overlay');
        const content = document.getElementById('modal-content');

        const promptText = canRemovePermanently
            ? `Are you sure you want to remove <strong>${exLog.name}</strong> permanently from this workout, or only from the current session?`
            : `Are you sure you want to remove <strong>${exLog.name}</strong> from this active session?`;

        const removePermBtn = canRemovePermanently
            ? `<button class="btn btn-danger" style="width:100%;" onclick="app.confirmRemoveExerciseFromActiveSession(${index}, true)">Remove Permanently</button>`
            : '';

        const removeSessionClass = canRemovePermanently ? 'btn' : 'btn btn-danger';

        content.innerHTML = `
            <h2>Remove Exercise</h2>
            <p class="text-secondary" style="font-size:14px; margin-bottom:20px;">${promptText}</p>
            <div class="flex-col" style="gap: 10px;">
                ${removePermBtn}
                <button class="${removeSessionClass}" style="width:100%;" onclick="app.confirmRemoveExerciseFromActiveSession(${index}, false)">Remove from Current Session</button>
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
            if (routine) {
                const workout = routine.workouts.find(w => w.id === this.activeLog.workout_id);
                if (workout && Array.isArray(workout.exercises)) {
                    const templateIdx = workout.exercises.findIndex(e => (typeof e === 'string' ? e : e.id) === exLog.exercise_id);
                    if (templateIdx >= 0) {
                        store.removeExerciseFromWorkout(this.activeLog.routine_id, this.activeLog.workout_id, templateIdx);
                    }
                }
            }
        }

        this.activeLog.exercises.splice(index, 1);
        store.saveActiveSession(this.activeLog);
        closeModal();
        this.renderActiveSession();
    },

    addSetToExercise: function (exIndex) {
        const exLog = this.activeLog.exercises[exIndex];
        const exDef = store.getExercises().find(e => e.id === exLog.exercise_id);
        const exType = exDef ? exDef.type : 'weight_reps';

        const currentSets = exLog.sets;
        let nextSet = { completed: false };

        if (exType === 'weight_reps') {
            nextSet.weight = '';
            nextSet.reps = '';
        } else if (exType === 'reps_only') {
            nextSet.reps = '';
        } else if (exType === 'duration') {
            nextSet.duration = '';
            nextSet.duration_hrs = '';
            nextSet.duration_mins = '';
            nextSet.duration_secs = '';
        } else if (exType === 'laps') {
            nextSet.laps = '';
        } else if (exType === 'distance') {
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
            nextSet.placeholderWeight = last.weight || last.placeholderWeight;
            nextSet.placeholderReps = last.reps || last.placeholderReps;
            if (last.distance || last.placeholderDistance) {
                nextSet.placeholderDistance = last.distance || last.placeholderDistance;
            }
            if (last.unit) {
                nextSet.unit = last.unit;
            }
        } else {
            const lastLog = store.getLastLogForExercise(exLog.exercise_id);
            if (lastLog && lastLog.sets.length > 0) {
                nextSet.placeholderWeight = lastLog.sets[0].weight;
                nextSet.placeholderReps = lastLog.sets[0].reps;
                if (lastLog.sets[0].distance) {
                    nextSet.placeholderDistance = lastLog.sets[0].distance;
                }
                if (lastLog.sets[0].unit) {
                    nextSet.unit = lastLog.sets[0].unit;
                }
            }
        }

        exLog.sets.push(nextSet);
        store.saveActiveSession(this.activeLog);
        this.renderActiveSession();
    },

    updateSet: function (exIndex, setIndex, field, value) {
        const set = this.activeLog.exercises[exIndex].sets[setIndex];
        set[field] = value;
        store.saveActiveSession(this.activeLog);
    },

    updateDurationField: function (exIndex, setIdx, field, val) {
        let cleaned = val.replace(/\D/g, '');
        if (cleaned.length > 2) {
            cleaned = cleaned.slice(0, 2);
        }
        
        let num = parseInt(cleaned, 10);
        if (!isNaN(num)) {
            if (field === 'duration_hrs' && num > 99) {
                cleaned = '99';
            } else if ((field === 'duration_mins' || field === 'duration_secs') && num > 59) {
                cleaned = '59';
            }
        }

        const set = this.activeLog.exercises[exIndex].sets[setIdx];
        set[field] = cleaned;
        
        const hrs = String(set.duration_hrs || '').padStart(2, '0');
        const mins = String(set.duration_mins || '').padStart(2, '0');
        const secs = String(set.duration_secs || '').padStart(2, '0');
        set.duration = `${hrs}:${mins}:${secs}`;
        
        store.saveActiveSession(this.activeLog);
    },

    toggleSetComplete: function (exIndex, setIndex) {
        const set = this.activeLog.exercises[exIndex].sets[setIndex];
        const exLog = this.activeLog.exercises[exIndex];
        const exDef = store.getExercises().find(e => e.id === exLog.exercise_id);
        const exType = exDef ? exDef.type : 'weight_reps';

        if (!set.completed) {
            if (exType === 'distance') {
                if (!set.distance) {
                    alert('Please enter a distance value.');
                    return;
                }
                if (!set.unit) {
                    alert('Please select a unit of measure.');
                    return;
                }
            }

            if (exType === 'duration' || exType === 'weight_duration') {
                const hrs = String(set.duration_hrs || '0').padStart(2, '0');
                const mins = String(set.duration_mins || '0').padStart(2, '0');
                const secs = String(set.duration_secs || '0').padStart(2, '0');
                set.duration_hrs = hrs;
                set.duration_mins = mins;
                set.duration_secs = secs;
                set.duration = `${hrs}:${mins}:${secs}`;
                
                set.reps = set.duration;
            } else if (exType === 'laps') {
                set.reps = set.laps || '0';
            } else if (exType === 'distance') {
                set.reps = `${set.distance} ${set.unit}`;
            } else if (exType === 'weight_distance') {
                if (!set.distance) {
                    alert('Please enter a distance value.');
                    return;
                }
                if (!set.weight && set.placeholderWeight) {
                    set.weight = set.placeholderWeight;
                }
                set.unit = set.unit || 'feet';
                set.reps = `${set.distance} ${set.unit}`;
            } else if (exType === 'reps_only') {
                set.weight = '';
                if (!set.reps && set.placeholderReps) set.reps = set.placeholderReps;
            } else {
                if (!set.weight && set.placeholderWeight) set.weight = set.placeholderWeight;
                if (!set.reps && set.placeholderReps) set.reps = set.placeholderReps;
            }
        }

        set.completed = !set.completed;
        store.saveActiveSession(this.activeLog);
        this.renderActiveSession();
    },

    finishWorkoutSession: function (skipAlert = false) {
        if (this.activeTimerInterval) clearInterval(this.activeTimerInterval);
        store.saveWorkoutLog(this.activeLog);
        this.activeLog = null;
        store.clearActiveSession();
        if (!skipAlert) alert('Workout Saved!');
        this.renderDashboard();
    },

    cancelWorkoutSession: function () {
        if (this.activeTimerInterval) clearInterval(this.activeTimerInterval);
        this.activeLog = null;
        store.clearActiveSession();
        this.renderDashboard();
    },

    showNavigationGuardModal: function (destinationViewId = 'dashboard') {
        const modal = document.getElementById('modal-overlay');
        const content = document.getElementById('modal-content');

        content.innerHTML = `
            <h2>Workout in Progress</h2>
            <p class="text-secondary" style="font-size: 14px; margin-bottom: 20px;">You have an active workout session. What would you like to do?</p>
            
            <div class="flex-col" style="gap: 12px;">
                <button class="btn btn-primary" onclick="app.handleNavigationGuard('save', '${destinationViewId}')">Save Workout</button>
                <div style="border-top: 1px solid var(--border-color); margin: 8px 0;"></div>
                <button class="btn btn-danger" onclick="app.handleNavigationGuard('discard', '${destinationViewId}')">Conclude without Saving</button>
                <button class="btn" onclick="closeModal()">Cancel (Return to Workout)</button>
            </div>
        `;
        modal.classList.remove('hidden');
    },

    handleNavigationGuard: function (action, destinationViewId) {
        closeModal();
        if (action === 'save') {
            this.finishWorkoutSession(true);
            this.navigateTo(destinationViewId);
        } else if (action === 'discard') {
            this.cancelWorkoutSession();
            this.navigateTo(destinationViewId);
        }
    },

    showResumeSessionModal: function (savedLog) {
        const modal = document.getElementById('modal-overlay');
        const content = document.getElementById('modal-content');

        const dateStr = new Date(savedLog.start_time).toLocaleDateString(undefined, {
            month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
        });

        content.innerHTML = `
            <h2>In-Progress Workout Found</h2>
            <p class="text-secondary" style="font-size: 14px; margin-bottom: 20px;">You have an unsaved workout from <strong>${dateStr}</strong>. Would you like to resume it?</p>
            
            <div class="flex-col" style="gap: 12px;">
                <button class="btn btn-primary" onclick="app.resumeActiveSession()">Resume Workout</button>
                <button class="btn btn-danger" onclick="app.discardActiveSession()">Discard Workout</button>
            </div>
        `;
        modal.classList.remove('hidden');
    },

    resumeActiveSession: function () {
        closeModal();
        const savedLog = store.getActiveSession();
        if (savedLog) {
            this.activeLog = savedLog;
            this.state.activeRoutineId = savedLog.routine_id;
            this.state.activeWorkoutId = savedLog.workout_id;
            this.startTimer();
            
            // Add a history buffer state
            history.pushState({ workout: true }, null, window.location.pathname);
            
            this.renderActiveSession();
            this.navigateTo('active-workout');
        }
    },

    discardActiveSession: function () {
        closeModal();
        store.clearActiveSession();
        this.activeLog = null;
        if (this.activeTimerInterval) clearInterval(this.activeTimerInterval);
    },


    // --- Calendar & History ---

    changeMonth: function (delta) {
        this.state.calendarMonthOffset += delta;
        this.renderCalendar();
    },

    renderCalendar: function () {
        const grid = document.getElementById('calendar-grid');
        const label = document.getElementById('calendar-month-label');
        if (!grid) return;
        grid.innerHTML = '';

        const now = new Date();
        const targetDate = new Date(now.getFullYear(), now.getMonth() + this.state.calendarMonthOffset, 1);
        const year = targetDate.getFullYear();
        const month = targetDate.getMonth();

        if (label) {
            const options = { month: 'long', year: 'numeric' };
            label.innerText = targetDate.toLocaleDateString(undefined, options);
        }

        const firstDay = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const logs = store.getLogs();

        const days = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
        days.forEach(d => {
            grid.innerHTML += `<div class="text-center text-secondary" style="font-size:12px; padding:4px;">${d}</div>`;
        });

        for (let i = 0; i < firstDay; i++) {
            grid.innerHTML += `<div></div>`;
        }

        for (let d = 1; d <= daysInMonth; d++) {
            const cellDateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            const daysLogs = logs.filter(l => new Date(l.end_time).toLocaleDateString('en-CA') === cellDateStr);
            const hasLog = daysLogs.length > 0;

            const cell = document.createElement('div');
            cell.className = 'card';
            cell.style.marginBottom = '0';
            cell.style.padding = '0';
            cell.style.height = '40px';
            cell.style.display = 'flex';
            cell.style.alignItems = 'center';
            cell.style.justifyContent = 'center';
            cell.style.background = hasLog ? 'var(--primary-color)' : 'var(--surface-color)';
            cell.style.color = hasLog ? '#000' : 'var(--text-primary)';
            cell.style.cursor = 'pointer';
            cell.innerHTML = hasLog ? `<span>${d}</span> <span style="font-size:10px; margin-left:4px; font-weight:bold;">✓</span>` : d;
            cell.onclick = () => app.showLogsForDay(daysLogs, cellDateStr);
            grid.appendChild(cell);
        }

        this.renderMuscleHeatmap('calendar-heatmap-container', new Date(), 'calendar-heatmap-detail');
    },

    showLogsForDay: function (logs, selectedDateStr = null) {
        if (selectedDateStr) {
            const dateObj = new Date(selectedDateStr + 'T23:59:59');
            const dateLabelEl = document.getElementById('calendar-heatmap-date-label');
            if (dateLabelEl) {
                dateLabelEl.innerText = new Date(selectedDateStr + 'T00:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
            }
            this.renderMuscleHeatmap('calendar-heatmap-container', dateObj, 'calendar-heatmap-detail');
        }
        const container = document.getElementById('calendar-day-details');
        container.innerHTML = '';

        if (logs.length === 0) {
            container.innerHTML = `<div class="text-center text-secondary">No workouts this day.</div>`;
            return;
        }

        logs.forEach(log => {
            const stats = this.calculateWorkoutStats(log);
            const item = document.createElement('div');
            item.className = 'card';
            item.style.cursor = 'pointer';
            item.onclick = () => app.openLogDetail(log);
            item.innerHTML = `
                <div class="flex-row justify-between">
                    <div style="font-weight:600;">${log.name}</div>
                    <div class="text-secondary" style="font-size:12px;">${new Date(log.end_time).toLocaleTimeString()}</div>
                </div>
                <div class="text-secondary" style="font-size:12px; margin-top:4px;">
                    ${stats.duration} • ${stats.volume.toLocaleString()} lbs • ${stats.sets} sets
                </div>
            `;
            container.appendChild(item);
        });
    },

    openLogDetail: function (log) {
        this.state.viewingLog = JSON.parse(JSON.stringify(log)); // deep copy

        const editBtn = document.getElementById('log-edit-btn');
        if (editBtn) editBtn.style.display = 'block';
        const delBtn = document.getElementById('log-delete-btn');
        if (delBtn) delBtn.style.display = 'block';

        const stats = this.calculateWorkoutStats(log);
        document.getElementById('log-detail-title').innerText = log.name;
        const container = document.getElementById('log-detail-content');
        container.innerHTML = `
            <div class="card flex-row justify-between text-center" style="padding:12px; background:var(--surface-highlight);">
                <div>
                    <div class="text-secondary" style="font-size:10px; text-transform:uppercase;">Duration</div>
                    <div style="font-weight:bold;">${stats.duration}</div>
                </div>
                <div>
                    <div class="text-secondary" style="font-size:10px; text-transform:uppercase;">Volume</div>
                    <div style="font-weight:bold;">${stats.volume.toLocaleString()} lbs</div>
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

        log.exercises.forEach(ex => {
            let html = `<div class="card">
                <div style="font-weight:600; margin-bottom:8px;">${ex.name}</div>
                <div class="flex-col">`;

            ex.sets.forEach((set, idx) => {
                const exDef = store.getExercises().find(e => e.id === ex.exercise_id || e.id === ex.id);
                const exType = exDef ? exDef.type : 'weight_reps';
                const isUnilateral = (exDef && exDef.split === 'unilateral') || /unilateral/i.test(ex.name || '');
                let detailText = '';
                if (exType === 'reps_only') {
                    const hasSlash = String(set.reps).includes('/');
                    const uniSuffix = isUnilateral && !hasSlash ? ' (ea)' : '';
                    detailText = `${set.reps || 0} reps${uniSuffix}`;
                } else if (exType === 'duration') {
                    detailText = `${set.reps || '00:00:00'}`;
                } else if (exType === 'laps') {
                    detailText = `${set.reps || 0} Laps`;
                } else if (exType === 'distance') {
                    detailText = `${set.reps || (set.distance ? `${set.distance} ${set.unit || 'feet'}` : '0.0 miles')}`;
                } else if (exType === 'weight_distance') {
                    const dist = set.distance || (set.reps ? set.reps : '0 feet');
                    const unitStr = (!String(dist).includes(' ') && set.unit) ? ` ${set.unit}` : '';
                    const distDisplay = String(dist).includes(' ') ? dist : `${dist}${unitStr}`;
                    detailText = `${set.weight || 0}lbs x ${distDisplay}`;
                } else if (exType === 'weight_duration') {
                    detailText = `${set.weight || 0}lbs x ${set.reps || '00:00:00'}`;
                } else {
                    const hasSlash = String(set.reps).includes('/');
                    const uniSuffix = isUnilateral && !hasSlash ? ' (ea)' : '';
                    detailText = `${set.weight || 0}lbs x ${set.reps || 0}${uniSuffix}`;
                }
                html += `<div class="flex-row justify-between" style="font-size:14px; border-bottom:1px solid #333; padding-bottom:4px;">
                    <span class="text-secondary">Set ${idx + 1}</span>
                    <span>${detailText}</span>
                </div>`;
            });

            html += `</div></div>`;
            container.innerHTML += html;
        });

        navigateTo('log-detail');
    },

    confirmDeleteCurrentWorkoutLog: function () {
        const log = this.state.viewingLog;
        if (!log || !log.id) return;
        if (confirm(`Are you sure you want to permanently delete "${log.name}"? This action cannot be undone.`)) {
            store.deleteWorkoutLog(log.id);
            this.state.viewingLog = null;
            this.renderCalendar();
            this.renderDashboard();
            navigateTo('calendar');
        }
    },

    enableLogEdit: function () {
        const log = this.state.viewingLog;
        if (!log) return;

        const editBtn = document.getElementById('log-edit-btn');
        if (editBtn) editBtn.style.display = 'none';
        const delBtn = document.getElementById('log-delete-btn');
        if (delBtn) delBtn.style.display = 'none';

        const container = document.getElementById('log-detail-content');
        let html = '<div class="text-secondary text-sm mb-2" style="font-size:12px; margin-bottom:12px;">Edit recorded workout details.</div>';

        log.exercises.forEach((ex, exIdx) => {
            const exDef = store.getExercises().find(e => e.id === ex.exercise_id || e.id === ex.id);
            const exType = exDef ? exDef.type : 'weight_reps';
            const isUnilateral = (exDef && exDef.split === 'unilateral') || /unilateral/i.test(ex.name || '');

            html += `<div class="card">
                <div style="font-weight:600; margin-bottom:8px;">${ex.name}</div>
                <div class="flex-col">`;

            ex.sets.forEach((set, setIdx) => {
                let inputsHTML = '';
                if (exType === 'reps_only') {
                    const repsType = isUnilateral ? 'text' : 'number';
                    const repsPh = isUnilateral ? '10 or 10/8' : 'reps';
                    inputsHTML = `<input type="${repsType}" id="edit-reps-${exIdx}-${setIdx}" class="input-light" style="width:80px;" value="${set.reps || ''}" placeholder="${repsPh}">`;
                } else if (exType === 'laps') {
                    inputsHTML = `<input type="number" id="edit-laps-${exIdx}-${setIdx}" class="input-light" style="width:80px;" value="${set.laps || set.reps || ''}" placeholder="Laps">`;
                } else if (exType === 'distance') {
                    const currentDist = set.distance || (set.reps ? set.reps.split(' ')[0] : '');
                    const currentUnit = set.unit || (set.reps ? set.reps.split(' ')[1] : 'feet');
                    inputsHTML = `
                        <input type="number" step="any" inputmode="decimal" id="edit-distance-${exIdx}-${setIdx}" class="input-light set-input-dist" style="width:70px;" value="${currentDist}" placeholder="dist">
                        <select id="edit-unit-${exIdx}-${setIdx}" class="input-light set-select-unit" style="width:75px;">
                            <option value="feet" ${currentUnit === 'feet' || !currentUnit ? 'selected' : ''}>ft</option>
                            <option value="yards" ${currentUnit === 'yards' ? 'selected' : ''}>yd</option>
                            <option value="meters" ${currentUnit === 'meters' ? 'selected' : ''}>m</option>
                            <option value="kilometers" ${currentUnit === 'kilometers' ? 'selected' : ''}>km</option>
                            <option value="miles" ${currentUnit === 'miles' ? 'selected' : ''}>mi</option>
                        </select>
                    `;
                } else if (exType === 'weight_distance') {
                    const currentDist = set.distance || (set.reps ? set.reps.split(' ')[0] : '');
                    const currentUnit = set.unit || (set.reps && set.reps.split(' ').length > 1 ? set.reps.split(' ')[1] : 'feet');
                    inputsHTML = `
                        <input type="number" id="edit-weight-${exIdx}-${setIdx}" class="input-light set-input-weight" style="width:58px;" value="${set.weight || ''}" placeholder="lbs">
                        <input type="number" step="any" inputmode="decimal" id="edit-distance-${exIdx}-${setIdx}" class="input-light set-input-dist" style="width:58px;" value="${currentDist}" placeholder="dist">
                        <select id="edit-unit-${exIdx}-${setIdx}" class="input-light set-select-unit" style="width:62px;">
                            <option value="feet" ${currentUnit === 'feet' || !currentUnit ? 'selected' : ''}>ft</option>
                            <option value="yards" ${currentUnit === 'yards' ? 'selected' : ''}>yd</option>
                            <option value="meters" ${currentUnit === 'meters' ? 'selected' : ''}>m</option>
                            <option value="kilometers" ${currentUnit === 'kilometers' ? 'selected' : ''}>km</option>
                            <option value="miles" ${currentUnit === 'miles' ? 'selected' : ''}>mi</option>
                        </select>
                    `;
                } else if (exType === 'duration') {
                    const durParts = (set.duration || set.reps || '00:00:00').split(':');
                    const dHrs = set.duration_hrs || durParts[0] || '';
                    const dMins = set.duration_mins || durParts[1] || '';
                    const dSecs = set.duration_secs || durParts[2] || '';
                    inputsHTML = `
                        <div class="flex-row align-center" style="gap:4px;">
                            <input type="text" maxlength="2" inputmode="numeric" id="edit-duration-hrs-${exIdx}-${setIdx}" class="input-light" style="width:34px; text-align:center; padding: 4px;" value="${dHrs}" placeholder="00">
                            <span>:</span>
                            <input type="text" maxlength="2" inputmode="numeric" id="edit-duration-mins-${exIdx}-${setIdx}" class="input-light" style="width:34px; text-align:center; padding: 4px;" value="${dMins}" placeholder="00">
                            <span>:</span>
                            <input type="text" maxlength="2" inputmode="numeric" id="edit-duration-secs-${exIdx}-${setIdx}" class="input-light" style="width:34px; text-align:center; padding: 4px;" value="${dSecs}" placeholder="00">
                        </div>
                    `;
                } else if (exType === 'weight_duration') {
                    const durParts = (set.duration || set.reps || '00:00:00').split(':');
                    const dHrs = set.duration_hrs || durParts[0] || '';
                    const dMins = set.duration_mins || durParts[1] || '';
                    const dSecs = set.duration_secs || durParts[2] || '';
                    inputsHTML = `
                        <input type="number" id="edit-weight-${exIdx}-${setIdx}" class="input-light" style="width:60px;" value="${set.weight || ''}" placeholder="lbs">
                        <div class="flex-row align-center" style="gap:4px;">
                            <input type="text" maxlength="2" inputmode="numeric" id="edit-duration-hrs-${exIdx}-${setIdx}" class="input-light" style="width:30px; text-align:center; padding: 4px;" value="${dHrs}" placeholder="00">
                            <span>:</span>
                            <input type="text" maxlength="2" inputmode="numeric" id="edit-duration-mins-${exIdx}-${setIdx}" class="input-light" style="width:30px; text-align:center; padding: 4px;" value="${dMins}" placeholder="00">
                            <span>:</span>
                            <input type="text" maxlength="2" inputmode="numeric" id="edit-duration-secs-${exIdx}-${setIdx}" class="input-light" style="width:30px; text-align:center; padding: 4px;" value="${dSecs}" placeholder="00">
                        </div>
                    `;
                } else {
                    const repsType = isUnilateral ? 'text' : 'number';
                    const repsPh = isUnilateral ? '10 or 10/8' : 'reps';
                    inputsHTML = `
                        <input type="number" id="edit-weight-${exIdx}-${setIdx}" class="input-light" style="width:70px;" value="${set.weight}" placeholder="lbs">
                        <input type="${repsType}" id="edit-reps-${exIdx}-${setIdx}" class="input-light" style="width:70px;" value="${set.reps}" placeholder="${repsPh}">
                    `;
                }

                html += `<div class="flex-row justify-between align-center" style="margin-bottom:8px; border-bottom:1px solid #333; margin-top:8px; padding-bottom:8px;">
                    <span class="text-secondary" style="width: 50px;">Set ${setIdx + 1}</span>
                    <div class="flex-row align-center" style="gap:8px;">
                        ${inputsHTML}
                    </div>
                </div>`;
            });

            html += `</div></div>`;
        });

        html += `
            <div class="flex-row justify-between" style="gap:8px; margin-top: 16px;">
                <button class="btn btn-primary" style="flex:1;" onclick="app.saveLogEdit()">Save Changes</button>
                <button class="btn btn-danger" style="flex:1;" onclick="app.openLogDetail(app.state.viewingLog)">Cancel</button>
            </div>
        `;

        container.innerHTML = html;
    },

    saveLogEdit: function () {
        const log = this.state.viewingLog;
        if (!log) return;

        let validationFailed = false;

        log.exercises.forEach((ex, exIdx) => {
            const exDef = store.getExercises().find(e => e.id === ex.exercise_id);
            const exType = exDef ? exDef.type : 'weight_reps';

            ex.sets.forEach((set, setIdx) => {
                if (exType === 'reps_only') {
                    const repsInput = document.getElementById(`edit-reps-${exIdx}-${setIdx}`);
                    if (repsInput) {
                        set.reps = repsInput.value;
                        set.weight = '';
                    }
                } else if (exType === 'laps') {
                    const lapsInput = document.getElementById(`edit-laps-${exIdx}-${setIdx}`);
                    if (lapsInput) {
                        set.laps = lapsInput.value || '0';
                        set.reps = set.laps;
                    }
                } else if (exType === 'distance') {
                    const distInput = document.getElementById(`edit-distance-${exIdx}-${setIdx}`);
                    const unitInput = document.getElementById(`edit-unit-${exIdx}-${setIdx}`);
                    if (distInput && unitInput) {
                        if (distInput.value && !unitInput.value) {
                            alert('Distance type exercises MUST have a unit of measure selected.');
                            validationFailed = true;
                            return;
                        }
                        set.distance = distInput.value;
                        set.unit = unitInput.value;
                        set.reps = `${set.distance} ${set.unit}`;
                    }
                } else if (exType === 'weight_distance') {
                    const weightInput = document.getElementById(`edit-weight-${exIdx}-${setIdx}`);
                    const distInput = document.getElementById(`edit-distance-${exIdx}-${setIdx}`);
                    const unitInput = document.getElementById(`edit-unit-${exIdx}-${setIdx}`);
                    if (weightInput && distInput && unitInput) {
                        if (!distInput.value) {
                            alert('Please enter a distance value.');
                            validationFailed = true;
                            return;
                        }
                        set.weight = weightInput.value || '0';
                        set.distance = distInput.value;
                        set.unit = unitInput.value || 'feet';
                        set.reps = `${set.distance} ${set.unit}`;
                    }
                } else if (exType === 'duration') {
                    const hInput = document.getElementById(`edit-duration-hrs-${exIdx}-${setIdx}`);
                    const mInput = document.getElementById(`edit-duration-mins-${exIdx}-${setIdx}`);
                    const sInput = document.getElementById(`edit-duration-secs-${exIdx}-${setIdx}`);
                    if (hInput && mInput && sInput) {
                        let h = String(hInput.value.replace(/\D/g, '') || '0');
                        let m = String(mInput.value.replace(/\D/g, '') || '0');
                        let s = String(sInput.value.replace(/\D/g, '') || '0');

                        let hNum = Math.min(99, parseInt(h, 10) || 0);
                        let mNum = Math.min(59, parseInt(m, 10) || 0);
                        let sNum = Math.min(59, parseInt(s, 10) || 0);

                        set.duration_hrs = String(hNum).padStart(2, '0');
                        set.duration_mins = String(mNum).padStart(2, '0');
                        set.duration_secs = String(sNum).padStart(2, '0');
                        set.duration = `${set.duration_hrs}:${set.duration_mins}:${set.duration_secs}`;
                        set.reps = set.duration;
                    }
                } else if (exType === 'weight_duration') {
                    const wInput = document.getElementById(`edit-weight-${exIdx}-${setIdx}`);
                    const hInput = document.getElementById(`edit-duration-hrs-${exIdx}-${setIdx}`);
                    const mInput = document.getElementById(`edit-duration-mins-${exIdx}-${setIdx}`);
                    const sInput = document.getElementById(`edit-duration-secs-${exIdx}-${setIdx}`);
                    if (wInput && hInput && mInput && sInput) {
                        set.weight = wInput.value || '0';

                        let h = String(hInput.value.replace(/\D/g, '') || '0');
                        let m = String(mInput.value.replace(/\D/g, '') || '0');
                        let s = String(sInput.value.replace(/\D/g, '') || '0');

                        let hNum = Math.min(99, parseInt(h, 10) || 0);
                        let mNum = Math.min(59, parseInt(m, 10) || 0);
                        let sNum = Math.min(59, parseInt(s, 10) || 0);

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
                        set.weight = weightInput.value;
                        set.reps = repsInput.value;
                    }
                }
            });
        });

        if (validationFailed) return;

        store.updateWorkoutLog(log);

        // Re-render
        this.openLogDetail(log);
        this.renderCalendar();
        this.renderDashboard();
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
            alert('Please enter a valid weight.');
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
            alert('Please enter at least the Weight.');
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
            alert('Please enter at least one measurement.');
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
                        <div class="flex-row justify-between align-center" style="margin-top:8px; border-top:1px solid rgba(255,255,255,0.06); padding-top:6px;">
                            <button class="btn btn-sm" onclick="app.editBodyMetricSubmission('${m.id}')" style="font-size:11px; padding:3px 10px;">✏️ Edit</button>
                            <button class="btn btn-sm btn-danger" onclick="app.confirmDeleteBodyMetric('${m.id}')" style="font-size:11px; padding:3px 10px;">🗑️ Delete</button>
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

    confirmDeleteBodyMetric: function (id) {
        const m = store.getBodyMetrics().find(item => item.id === id);
        const dateStr = m ? new Date(m.timestamp).toLocaleDateString() : '';
        if (confirm(`Permanently delete this ${m ? m.type.replace('_', ' ') : 'metric'} entry from ${dateStr}? This action cannot be undone.`)) {
            store.deleteBodyMetric(id);
            this.renderBodyMetrics();
            this.renderDashboard();
            this.showBodyMetricsHistoryModal(this.state.historyModalFilter);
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
            toast.style.cssText = 'position:fixed;bottom:80px;left:50%;transform:translateX(-50%);background:var(--surface-color);border:1px solid var(--primary-color);color:var(--text-primary);padding:8px 16px;border-radius:20px;font-size:12px;font-weight:600;z-index:1000;box-shadow:0 4px 12px rgba(0,0,0,0.5);pointer-events:none;transition:opacity 0.2s ease;';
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

    // --- Deletion Handlers ---

    confirmDeleteRoutine: function (id) {
        if (confirm('Are you sure?')) {
            store.deleteRoutine(id);
            this.renderRoutines();
        }
    },

    confirmDeleteWorkout: function (routineId, workoutId) {
        if (confirm('Are you sure?')) {
            store.deleteWorkout(routineId, workoutId);
            this.openRoutineDetail(routineId);
        }
    },

    confirmRemoveExercise: function (routineId, workoutId, exIndex) {
        if (confirm('Remove this exercise?')) {
            if (routineId === '__unique__') {
                this.state.uniqueWorkout.exercises.splice(exIndex, 1);
                this.openWorkoutPlan(routineId, workoutId);
            } else {
                store.removeExerciseFromWorkout(routineId, workoutId, exIndex);
                this.openWorkoutPlan(routineId, workoutId);
            }
        }
    },

    confirmDeleteGlobalExercise: function (id) {
        if (confirm('Delete from global database?')) {
            store.deleteExercise(id);
            this.renderExercises();
        }
    },

    // --- Drag and Drop Handlers ---

    draggedIndex: null,
    draggedType: null,

    handleDragStart: function (e, cardEl) {
        this.draggedIndex = parseInt(cardEl.dataset.index);
        this.draggedType = cardEl.dataset.type;
        cardEl.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
    },

    handleDragOver: function (e) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
    },

    handleDragEnd: function (e, cardEl) {
        cardEl.classList.remove('dragging');
    },

    handleDrop: function (e) {
        e.preventDefault();
        e.stopPropagation();

        const target = e.target.closest('.card');
        if (!target || target.dataset.type !== this.draggedType) return;

        const targetIndex = parseInt(target.dataset.index);
        if (this.draggedIndex === targetIndex) return;

        if (this.draggedType === 'plan') {
            if (this.state.activeRoutineId === '__unique__') {
                const element = this.state.uniqueWorkout.exercises.splice(this.draggedIndex, 1)[0];
                this.state.uniqueWorkout.exercises.splice(targetIndex, 0, element);
                this.openWorkoutPlan(this.state.activeRoutineId, this.state.activeWorkoutId);
            } else {
                store.reorderExercisesInWorkout(this.state.activeRoutineId, this.state.activeWorkoutId, this.draggedIndex, targetIndex);
                this.openWorkoutPlan(this.state.activeRoutineId, this.state.activeWorkoutId);
            }
        } else if (this.draggedType === 'active') {
            const element = this.activeLog.exercises.splice(this.draggedIndex, 1)[0];
            this.activeLog.exercises.splice(targetIndex, 0, element);
            store.saveActiveSession(this.activeLog);
            this.renderActiveSession();
        }
    },

    // --- Utils ---

    showExportModal: function () {
        const modal = document.getElementById('modal-overlay');
        const content = document.getElementById('modal-content');
        
        content.innerHTML = `
            <h2>Export Data</h2>
            <p class="text-secondary" style="margin-bottom:16px;">Select what you want to include in the backup file.</p>
            
            <label class="flex-row align-center" style="margin-bottom:12px; gap:8px;">
                <input type="checkbox" id="export-routines" checked>
                <span><b>Workout Programs</b><br><span class="text-secondary" style="font-size:12px;">Routines and Exercises database (Safe to share)</span></span>
            </label>
            
            <label class="flex-row align-center" style="margin-bottom:20px; gap:8px;">
                <input type="checkbox" id="export-history" checked>
                <span><b>Personal History</b><br><span class="text-secondary" style="font-size:12px;">Completed Workouts and Bodyweight logs</span></span>
            </label>

            <div class="flex-row" style="gap:8px;">
                <button class="btn btn-primary" style="flex:1;" onclick="app.executeExport()">Download JSON</button>
                <button class="btn btn-danger" style="flex:1;" onclick="closeModal()">Cancel</button>
            </div>
        `;
        modal.classList.remove('hidden');
    },

    executeExport: function () {
        const routines = document.getElementById('export-routines').checked;
        const history = document.getElementById('export-history').checked;

        if (!routines && !history) {
            alert('Please select at least one option to export.');
            return;
        }

        const data = store.exportJSON({ routines, history });
        const blob = new Blob([data], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ironlog_backup_${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        closeModal();
    },

    shareRoutine: function (routineId) {
        const json = store.exportRoutineJSON(routineId);
        if (!json) return;

        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const routine = store.getRoutines().find(r => r.id === routineId);
        a.href = url;
        a.download = `IronLog_Routine_${routine ? routine.name.replace(/\s+/g, '_') : 'Export'}.json`;
        a.click();
        URL.revokeObjectURL(url);
    },

    exportData: function () {
        const modal = document.getElementById('modal-overlay');
        const content = document.getElementById('modal-content');

        content.innerHTML = `
            <h2>Selective Backup</h2>
            <p class="text-secondary" style="font-size: 14px; margin-bottom: 20px;">Choose what you would like to export. You can restore these files later individually.</p>
            <div class="flex-col" style="gap: 12px;">
                <button class="btn btn-primary" onclick="app.executeExport('full')">Full Database Backup (Everything)</button>
                <div class="flex-row" style="gap: 12px;">
                    <button class="btn btn-secondary" style="flex:1" onclick="app.executeExport('workouts')">Logs Only</button>
                    <button class="btn btn-secondary" style="flex:1" onclick="app.executeExport('exercises')">Exercises Only</button>
                </div>
                <div class="flex-row" style="gap: 12px;">
                    <button class="btn btn-secondary" style="flex:1" onclick="app.executeExport('routines')">Routines Only</button>
                    <button class="btn btn-secondary" style="flex:1" onclick="app.executeExport('bodyMetrics')">Body Metrics Only</button>
                </div>
                <button class="btn" style="margin-top: 10px;" onclick="closeModal()">Close</button>
            </div>
        `;
        modal.classList.remove('hidden');
    },

    executeExport: function (type) {
        let json;
        let filename;
        const date = new Date().toISOString().slice(0, 10);

        if (type === 'full') {
            json = store.exportJSON();
            filename = `IronLog_Full_Backup_${date}.json`;
        } else {
            json = store.exportDomain(type);
            filename = `IronLog_${type.charAt(0).toUpperCase() + type.slice(1)}_${date}.json`;
        }

        if (!json) return alert('No data found for this category.');

        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
        closeModal();
    },

    shareRoutine: function (routineId) {
        // We reuse the domain export logic for routines but for a specific one
        const json = store.exportRoutineJSON(routineId);
        if (!json) return;

        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const routine = store.getRoutines().find(r => r.id === routineId);
        a.href = url;
        a.download = `IronLog_Routine_${routine ? routine.name.replace(/\s+/g, '_') : 'Export'}.json`;
        a.click();
        URL.revokeObjectURL(url);
    },

    importData: function (input) {
        if (!input || !input.files[0]) {
            const fileInput = document.getElementById('importFile') || document.createElement('input');
            fileInput.type = 'file';
            fileInput.onchange = (e) => app.importData(e.target);
            fileInput.click();
            return;
        }
        const file = input.files[0];
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const summary = store.getBackupSummary(e.target.result);
                if (!summary) throw new Error('Invalid file format');

                // If it's a legacy or full backup, we show options
                if (summary.type === 'legacy_full' || summary.type === 'ironlog_full_v1') {
                    this.showRestoreOptionsModal(summary);
                } else {
                    // It's a single domain or routine package, proceed with standard import
                    const result = store.importJSON(e.target.result);
                    this.handleImportResult(result);
                }
            } catch (err) {
                console.error(err);
                alert('Invalid file format or corrupted JSON.');
            }
            input.value = ''; // Reset
        };
        reader.readAsText(file);
    },

    showRestoreOptionsModal: function (summary) {
        const modal = document.getElementById('modal-overlay');
        const content = document.getElementById('modal-content');

        // Store the data in state to avoid embedding large JSON in HTML attributes
        this.pendingRestoreData = summary.rawData;

        content.innerHTML = `
            <h2>Restore Options</h2>
            <p class="text-secondary" style="font-size: 14px; margin-bottom: 20px;">We found a full backup file. Choose how you want to restore the data.</p>
            
            <div class="card" style="background: var(--bg-color); margin-bottom: 20px; padding: 12px;">
                <h3 style="font-size: 14px; margin-bottom: 8px;">Contents Found:</h3>
                <ul id="restore-summary-list" style="font-size: 13px; list-style: none; padding: 0; margin: 0;">
                    ${summary.counts.exercises > 0 ? `<li><label class="flex-row align-center" style="gap:8px; margin-bottom: 8px;"><input type="checkbox" id="restore-chk-exercises" checked> ${summary.counts.exercises} Exercises</label></li>` : ''}
                    ${summary.counts.routines > 0 ? `<li><label class="flex-row align-center" style="gap:8px; margin-bottom: 8px;"><input type="checkbox" id="restore-chk-routines" checked> ${summary.counts.routines} Routines</label></li>` : ''}
                    ${summary.counts.workouts > 0 ? `<li><label class="flex-row align-center" style="gap:8px; margin-bottom: 8px;"><input type="checkbox" id="restore-chk-workouts" checked> ${summary.counts.workouts} Workout logs</label></li>` : ''}
                    ${summary.counts.bodyMetrics > 0 ? `<li><label class="flex-row align-center" style="gap:8px; margin-bottom: 8px;"><input type="checkbox" id="restore-chk-bodyMetrics" checked> ${summary.counts.bodyMetrics} Body metrics</label></li>` : ''}
                </ul>
            </div>

            <div class="flex-col" style="gap: 12px;">
                <button class="btn btn-primary" onclick="app.executeSelectiveMerge()">Smart Merge Selected</button>
                <div style="border-top: 1px solid var(--border-color); margin: 8px 0;"></div>
                <button class="btn btn-danger" onclick="app.executeFullOverwrite()">Full Overwrite (Clean Start)</button>
                <button class="btn" onclick="closeModal()">Cancel</button>
            </div>
        `;
        modal.classList.remove('hidden');
    },

    executeSelectiveMerge: function () {
        try {
            const data = this.pendingRestoreData;
            if (!data) { alert('No restore data found. Please try selecting the file again.'); return; }

            const options = {
                exercises: document.getElementById('restore-chk-exercises')?.checked || false,
                routines: document.getElementById('restore-chk-routines')?.checked || false,
                workouts: document.getElementById('restore-chk-workouts')?.checked || false,
                bodyMetrics: document.getElementById('restore-chk-bodyMetrics')?.checked || false
            };

            let totalAdded = 0;
            let totalSkipped = 0;
            const domainsImported = [];

            for (const [domain, selected] of Object.entries(options)) {
                if (selected && data[domain]) {
                    const result = store.mergeDomainData(domain, data[domain]);
                    if (result.success) {
                        totalAdded += result.addedCount;
                        totalSkipped += result.skippedCount;
                        domainsImported.push(domain);
                    }
                }
            }

            if (domainsImported.length === 0) {
                alert('No categories selected for import.');
                return;
            }

            this.pendingRestoreData = null;
            alert(`Merge success!\nAdded ${totalAdded} items across ${domainsImported.join(', ')}.\nSkipped ${totalSkipped} duplicates.`);
            closeModal();
            this.refreshCurrentView();
        } catch (err) {
            console.error(err);
            alert('Merge failed. Check console for details.');
        }
    },

    executeFullOverwrite: function () {
        if (!confirm('WARNING: This will delete ALL current data and replace it with the backup content. This cannot be undone. Proceed?')) return;

        try {
            const data = this.pendingRestoreData;
            if (!data) { alert('No restore data found. Please try selecting the file again.'); return; }

            const result = store.importJSON({ type: 'ironlog_full_v1', payload: data });
            if (result.success) {
                this.pendingRestoreData = null;
                alert('Full Database restored successfully! The app will now reload.');
                window.location.reload();
            } else {
                alert('Restore failed: ' + result.error);
            }
        } catch (err) {
            console.error(err);
            alert('Restore failed. Check console for details.');
        }
    },

    handleImportResult: function (result) {
        if (result.success) {
            if (result.type === 'full') {
                alert('Full Database restored successfully! The app will now reload.');
                window.location.reload();
            } else if (result.type === 'domain') {
                alert(`Imported ${result.addedCount} new ${result.domain} items. (Skipped ${result.skippedCount} duplicates)`);
                this.refreshCurrentView();
            } else if (result.type === 'routine') {
                alert(`Successfully imported routine: ${result.routineName}`);
                this.renderRoutines();
            }
        } else {
            alert(`Import failed: ${result.error}`);
        }
    },

    refreshCurrentView: function() {
        // Redraw whatever the user is looking at
        if (this.currentView === 'dashboard') this.renderDashboard();
        if (this.currentView === 'workouts') this.renderRoutines();
        if (this.currentView === 'exercises') this.renderExerciseDatabase();
        if (this.currentView === 'personal-bests') this.renderPersonalBests();
        if (this.currentView === 'calendar') this.renderCalendar();
        if (this.currentView === 'inbody') this.renderBodyMetrics();
    },

    navigateTo: function (viewId, skipHistory = false) {
        // Guard against navigating away from active workout
        if (this.activeLog && viewId !== 'active-workout') {
            this.showNavigationGuardModal(viewId);
            return;
        }

        // 1. Hide all views and close side menu
        document.querySelectorAll('.view').forEach(el => el.classList.add('hidden'));
        this.closeMenu();
        
        // 2. Show target view
        const target = document.getElementById(`view-${viewId}`);
        if (target) {
            target.classList.remove('hidden');
            // Scroll viewport to top on navigation
            const viewport = document.getElementById('app-viewport');
            if (viewport) viewport.scrollTop = 0;
            this.currentView = viewId;
        }

        // 3. History push state if not skipped
        if (!skipHistory && viewId !== 'active-workout') {
            history.pushState({ viewId }, null, window.location.pathname);
        }

        // 4. Special Initializations
        if (viewId === 'exercises') {
            this.renderExerciseDatabase();
        }
        if (viewId === 'personal-bests') {
            this.renderPersonalBests();
        }
        if (viewId === 'workouts') {
            this.renderRoutines();
        }
        if (viewId === 'workout-selection') {
            this.renderWorkoutSelection();
        }
        if (viewId === 'dashboard') {
            this.renderDashboard();
        }
        if (viewId === 'app-info') {
            this.renderAppInfo();
        }
    },

    toggleMenu: function() {
        const drawer = document.getElementById('side-drawer');
        const overlay = document.getElementById('drawer-overlay');
        if (!drawer || !overlay) return;

        const isHidden = drawer.classList.contains('drawer-hidden');
        if (isHidden) {
            drawer.classList.remove('drawer-hidden');
            overlay.classList.remove('hidden');
        } else {
            drawer.classList.add('drawer-hidden');
            overlay.classList.add('hidden');
        }
    },

    closeMenu: function() {
        const drawer = document.getElementById('side-drawer');
        const overlay = document.getElementById('drawer-overlay');
        if (drawer) drawer.classList.add('drawer-hidden');
        if (overlay) overlay.classList.add('hidden');
    },

    showDataManagement: function() {
        this.closeMenu();
        const modal = document.getElementById('modal-overlay');
        const content = document.getElementById('modal-content');

        content.innerHTML = `
            <h2>Data Management</h2>
            
            <div style="margin-bottom: 24px;">
                <h3 style="font-size: 14px; color: var(--primary-color); text-transform: uppercase; margin-bottom: 8px;">Backup Data</h3>
                <p class="text-secondary" style="font-size: 13px; margin-bottom: 12px;">Export your history, routines, or exercises as a JSON file.</p>
                <div class="flex-col" style="gap: 8px;">
                    <button class="btn btn-primary" style="width:100%" onclick="app.executeExport('full')">Full Backup (Everything)</button>
                    <div class="flex-row" style="gap: 8px;">
                        <button class="btn btn-secondary btn-sm" style="flex:1" onclick="app.executeExport('workouts')">Logs Only</button>
                        <button class="btn btn-secondary btn-sm" style="flex:1" onclick="app.executeExport('exercises')">Exercises Only</button>
                    </div>
                    <div class="flex-row" style="gap: 8px;">
                        <button class="btn btn-secondary btn-sm" style="flex:1" onclick="app.executeExport('routines')">Routines Only</button>
                        <button class="btn btn-secondary btn-sm" style="flex:1" onclick="app.executeExport('bodyMetrics')">Body Metrics</button>
                    </div>
                </div>
            </div>

            <hr style="border: 0; border-top: 1px solid var(--surface-highlight); margin: 20px 0;">

            <div style="margin-bottom: 24px;">
                <h3 style="font-size: 14px; color: var(--primary-color); text-transform: uppercase; margin-bottom: 8px;">Restore Data</h3>
                <p class="text-secondary" style="font-size: 13px; margin-bottom: 12px;">Import a JSON file. Items will be merged safely without overwriting your current exercise library.</p>
                <div class="flex-col" style="gap: 8px;">
                    <button class="btn btn-primary" style="width:100%" onclick="app.importData()">Select Restore File</button>
                    <button class="btn btn-sm" style="background: var(--bg-card); border: 1px solid var(--border-color); width:100%" onclick="app.restoreLibrary()">Restore Default Exercise Library</button>
                </div>
            </div>

            <button class="btn" style="width:100%; margin-top: 10px;" onclick="closeModal()">Close</button>
        `;
        modal.classList.remove('hidden');
    },


    // --- Personal Bests View Controller ---

    renderPersonalBests: function () {
        const listEl = document.getElementById('pb-list');
        if (!listEl) return;
        listEl.innerHTML = '';

        const searchInput = document.getElementById('pb-search');
        const query = searchInput ? searchInput.value.toLowerCase().trim() : '';

        const allPBs = store.getPersonalBests();

        const filtered = allPBs.filter(pb => {
            if (!query) return true;
            return pb.exerciseName.toLowerCase().includes(query);
        });

        if (filtered.length === 0) {
            listEl.innerHTML = `
                <div class="card text-center text-secondary" style="padding: 24px;">
                    ${query ? 'No personal bests match your search.' : 'No personal bests recorded yet. Complete workouts to see your estimated 1-rep maxes here!'}
                </div>
            `;
            return;
        }

        filtered.forEach(pb => {
            const card = document.createElement('div');
            card.className = 'card flex-row align-center justify-between';
            card.style.marginBottom = '8px';
            card.style.padding = '14px';

            const isStarred = pb.isStarred;
            const starClass = isStarred ? 'star-btn starred' : 'star-btn';
            const starIcon = isStarred ? '★' : '☆';

            let statsHtml = '';
            let badgeHtml = '';

            if (pb.isOutOfDate) {
                badgeHtml = '<span class="badge-outdated" style="margin-left:8px;">Out of date (&gt;120d)</span>';
            } else {
                badgeHtml = '<span class="badge-active" style="margin-left:8px;">Active</span>';
            }

            const fmtDate = (ts) => ts ? new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '';

            if (pb.type === 'weight_reps') {
                const peakVal = Math.round(pb.peak1RM);
                const currentVal = pb.current1RM !== null ? Math.round(pb.current1RM) : null;
                const recentVal = pb.mostRecent1RM !== null ? Math.round(pb.mostRecent1RM) : null;

                const peakMeta = pb.peakSet ? `${pb.peakSet.weight} lbs × ${pb.peakSet.reps} on ${fmtDate(pb.peakSet.date)}` : '';
                const currentMeta = pb.currentSet ? `${pb.currentSet.weight} lbs × ${pb.currentSet.reps} on ${fmtDate(pb.currentSet.date)}` : '';
                const recentMeta = pb.mostRecentSet ? `${pb.mostRecentSet.weight} lbs × ${pb.mostRecentSet.reps} on ${fmtDate(pb.mostRecentSet.date)}` : '';

                const currentRow = currentVal !== null
                    ? `<span style="color:var(--text-primary); font-weight:600;">${currentVal} lbs</span> <span class="text-secondary" style="font-size:12px;">(${currentMeta})</span>`
                    : `<span class="text-secondary" style="font-size:12px;">None in last 120 days</span>`;

                const recentRow = recentVal !== null
                    ? `<span style="color:var(--text-primary); font-weight:600;">${recentVal} lbs</span> <span class="text-secondary" style="font-size:12px;">(${recentMeta})</span>`
                    : `<span class="text-secondary" style="font-size:12px;">None</span>`;

                statsHtml = `
                    <div class="flex-col" style="gap: 4px; margin-top: 6px; font-size: 13px;">
                        <div>
                            <span class="text-secondary" style="font-weight:600;">PB 1RM:</span>
                            <span style="color:var(--primary-color); font-weight:700;">${peakVal} lbs</span>
                            ${peakMeta ? `<span class="text-secondary" style="font-size:12px;">(${peakMeta})</span>` : ''}
                        </div>
                        <div>
                            <span class="text-secondary" style="font-weight:600;">Current 1RM (120d):</span>
                            ${currentRow}
                        </div>
                        <div>
                            <span class="text-secondary" style="font-weight:600;">Most Recent 1RM:</span>
                            ${recentRow}
                        </div>
                    </div>
                `;
            } else if (pb.type === 'reps_only') {
                const peakReps = pb.peakReps;
                const peakDateStr = pb.peakRepsSet ? fmtDate(pb.peakRepsSet.date) : '';
                statsHtml = `
                    <div style="font-size: 14px; font-weight: 600; margin-bottom: 2px;">
                        Max Reps: <span style="color:var(--primary-color);">${peakReps} reps</span>
                    </div>
                    <div class="text-secondary" style="font-size: 12px;">
                        Achieved on ${peakDateStr}
                    </div>
                `;
            }

            card.innerHTML = `
                <div style="flex: 1; min-width: 0; padding-right: 12px;">
                    <div class="flex-row align-center" style="margin-bottom: 4px; flex-wrap: wrap; row-gap: 4px;">
                        <span style="font-weight: 700; font-size: 16px;">${pb.exerciseName}</span>
                        ${badgeHtml}
                    </div>
                    ${statsHtml}
                </div>
                <div class="flex-row align-center" style="gap: 8px;">
                    <button class="${starClass}" onclick="app.togglePersonalBestStar('${pb.exerciseId}')" title="Star to pin to top">
                        ${starIcon}
                    </button>
                    <button class="btn btn-sm" onclick="app.confirmResetPersonalBest('${pb.exerciseId}', '${pb.exerciseName.replace(/'/g, "\\'")}')" title="Reset PB" style="padding: 4px 8px; font-size: 11px; color: var(--text-secondary); border: 1px solid var(--border-color);">
                        Reset
                    </button>
                </div>
            `;

            listEl.appendChild(card);
        });
    },

    togglePersonalBestStar: function (exerciseId) {
        store.toggleStarredPersonalBest(exerciseId);
        this.renderPersonalBests();
    },

    confirmResetPersonalBest: function (exerciseId, exerciseName) {
        const confirmed = confirm(`Are you sure you want to reset the personal best for "${exerciseName}"? Past workouts will no longer count towards this personal best, and it will recalculate from future workouts.`);
        if (!confirmed) return;
        store.resetPersonalBest(exerciseId, exerciseName);
        this.renderPersonalBests();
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

    renderAppInfo: function() {
        document.getElementById('app-info-version').innerText = this.VERSION;
        document.getElementById('app-info-build-date').innerText = this.BUILD_DATE;
    },

    checkForUpdate: function() {
        if ('serviceWorker' in navigator) {
            // Register a controllerchange listener so that as soon as the new SW
            // takes control, the page reloads to show the new version.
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

                alert('Checking for updates...');

                let updatePromises = registrations.map(reg => {
                    return reg.update().then(() => {
                        // If there is already a waiting worker, we prompt skip waiting
                        if (reg.waiting) {
                            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
                        }
                    });
                });

                Promise.all(updatePromises).then(() => {
                    // Give the service worker a moment to install/activate
                    setTimeout(() => {
                        alert('Update check complete. Reloading page...');
                        window.location.reload();
                    }, 1500);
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

// Set global app instance
window.app = app;

// Start app
document.addEventListener('DOMContentLoaded', () => {
    app.init();
});
