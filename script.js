"use strict";

const TASKS_KEY = "studysprint-tasks";
const THEME_KEY = "studysprint-theme";
const FOCUS_MS = 25 * 60 * 1000;
const BREAK_MS = 5 * 60 * 1000;
const PRIORITIES = ["low", "medium", "high"];
const VIEWS = ["dashboard", "tasks", "timer"];

const state = {
  tasks: [],
  statusFilter: "all",
  priorityFilter: "all",
  editingId: null,
  pendingDeleteId: null
};

const timer = {
  mode: "focus",
  remainingMs: FOCUS_MS,
  endAt: null,
  running: false,
  intervalId: null,
  message: ""
};

const els = {};

document.addEventListener("DOMContentLoaded", init);

function init() {
  cacheElements();
  state.tasks = loadTasks();
  applyStoredTheme();
  bindEvents();
  const initialView = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "dashboard";
  showView(initialView);
  renderTasks();
  renderDashboard();
  renderTimer();
}

function cacheElements() {
  [
    "sidebar", "backdrop", "menuBtn", "themeToggle", "themeLabel",
    "greeting", "todayDate", "statTotal", "statDone", "statPending",
    "progress", "progressFill", "progressPercent", "progressCaption", "upcoming",
    "taskList", "taskEmpty", "emptyTitle", "emptyText", "taskCount",
    "taskDialog", "taskForm", "dialogTitle", "saveTaskBtn",
    "titleError", "descriptionError", "subjectError", "dueError", "priorityError",
    "confirmDialog", "confirmText", "timerRing", "timerModeLabel",
    "timeDisplay", "timerStatus", "timerMessage", "startBtn", "pauseBtn"
  ].forEach(function (id) {
    els[id] = document.getElementById(id);
  });
}

function bindEvents() {
  document.querySelectorAll(".nav-btn").forEach(function (button) {
    button.addEventListener("click", function () {
      showView(button.dataset.view);
      closeSidebar();
    });
  });

  els.menuBtn.addEventListener("click", toggleSidebar);
  els.backdrop.addEventListener("click", closeSidebar);
  els.themeToggle.addEventListener("click", toggleTheme);

  document.getElementById("dashAddBtn").addEventListener("click", function () {
    openTaskDialog(null);
  });
  document.getElementById("addTaskBtn").addEventListener("click", function () {
    openTaskDialog(null);
  });

  document.querySelectorAll("[data-status]").forEach(function (button) {
    button.addEventListener("click", function () {
      state.statusFilter = button.dataset.status;
      renderTasks();
    });
  });

  document.querySelectorAll("[data-priority]").forEach(function (button) {
    button.addEventListener("click", function () {
      state.priorityFilter = button.dataset.priority;
      renderTasks();
    });
  });

  els.taskForm.addEventListener("submit", onTaskSubmit);
  document.getElementById("closeDialog").addEventListener("click", function () {
    els.taskDialog.close();
  });
  document.getElementById("cancelDialog").addEventListener("click", function () {
    els.taskDialog.close();
  });
  els.taskDialog.addEventListener("click", function (event) {
    if (event.target === els.taskDialog) els.taskDialog.close();
  });

  document.getElementById("confirmCancel").addEventListener("click", function () {
    els.confirmDialog.close();
  });
  document.getElementById("confirmDelete").addEventListener("click", confirmDelete);
  els.confirmDialog.addEventListener("close", function () {
    state.pendingDeleteId = null;
  });

  document.getElementById("modeFocus").addEventListener("click", function () {
    setTimerMode("focus");
  });
  document.getElementById("modeBreak").addEventListener("click", function () {
    setTimerMode("break");
  });
  els.startBtn.addEventListener("click", startTimer);
  els.pauseBtn.addEventListener("click", pauseTimer);
  document.getElementById("resetBtn").addEventListener("click", resetTimer);

  document.addEventListener("visibilitychange", function () {
    if (timer.running) tick();
  });

  window.addEventListener("hashchange", function () {
    const view = location.hash.slice(1);
    if (VIEWS.includes(view)) showView(view);
  });
}

function showView(name) {
  if (!VIEWS.includes(name)) name = "dashboard";
  document.querySelectorAll("[data-view-panel]").forEach(function (panel) {
    panel.hidden = panel.dataset.viewPanel !== name;
  });
  document.querySelectorAll(".nav-btn").forEach(function (button) {
    if (button.dataset.view === name) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  if (location.hash !== "#" + name) {
    history.replaceState(null, "", "#" + name);
  }
  if (name === "dashboard") renderDashboard();
}

function toggleSidebar() {
  const open = els.sidebar.classList.toggle("is-open");
  els.backdrop.hidden = !open;
  els.menuBtn.setAttribute("aria-expanded", String(open));
  els.menuBtn.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
}

function closeSidebar() {
  els.sidebar.classList.remove("is-open");
  els.backdrop.hidden = true;
  els.menuBtn.setAttribute("aria-expanded", "false");
  els.menuBtn.setAttribute("aria-label", "Open navigation");
}

function loadTasks() {
  try {
    const raw = localStorage.getItem(TASKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidStoredTask);
  } catch (error) {
    return [];
  }
}

function isValidStoredTask(task) {
  return Boolean(task)
    && typeof task.id === "string"
    && typeof task.title === "string"
    && typeof task.description === "string"
    && typeof task.subject === "string"
    && PRIORITIES.includes(task.priority)
    && typeof task.dueDate === "string"
    && typeof task.completed === "boolean";
}

function saveTasks() {
  try {
    localStorage.setItem(TASKS_KEY, JSON.stringify(state.tasks));
  } catch (error) {
    showToast("Could not save tasks in this browser.");
  }
}

function applyStoredTheme() {
  const theme = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  updateThemeButton(theme);
}

function toggleTheme() {
  const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch (error) {
    showToast("Could not save the theme preference.");
  }
  updateThemeButton(next);
}

function updateThemeButton(theme) {
  const dark = theme === "dark";
  els.themeToggle.setAttribute("aria-pressed", String(dark));
  els.themeLabel.textContent = dark ? "Light mode" : "Dark mode";
}

function renderDashboard() {
  const now = new Date();
  const hour = now.getHours();
  els.greeting.textContent = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  els.todayDate.textContent = now.toLocaleDateString(undefined, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric"
  });

  const total = state.tasks.length;
  const done = state.tasks.filter(function (task) { return task.completed; }).length;
  const pending = total - done;
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);

  els.statTotal.textContent = String(total);
  els.statDone.textContent = String(done);
  els.statPending.textContent = String(pending);
  els.progressFill.style.width = percent + "%";
  els.progress.setAttribute("aria-valuenow", String(percent));
  els.progressPercent.textContent = percent + "%";

  if (total === 0) {
    els.progressCaption.textContent = "Add a task to start your sprint.";
  } else {
    els.progressCaption.textContent = done + " of " + total + " tasks completed. " + pending + " still pending.";
  }

  renderUpcoming();
}

function renderUpcoming() {
  const today = todayISO();
  const upcoming = state.tasks
    .filter(function (task) { return !task.completed; })
    .slice()
    .sort(compareTasks)
    .slice(0, 4);

  els.upcoming.replaceChildren();
  if (upcoming.length === 0) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = state.tasks.length === 0
      ? "Your list is empty. Add a task when you are ready."
      : "Nothing pending. You are clear for now.";
    els.upcoming.appendChild(empty);
    return;
  }

  upcoming.forEach(function (task) {
    const row = document.createElement("div");
    row.className = "upcoming-item";

    const copy = document.createElement("div");
    const title = document.createElement("p");
    title.className = "upcoming-title";
    title.textContent = task.title;
    const meta = document.createElement("p");
    meta.className = "muted";
    meta.textContent = task.subject + " · " + duePhrase(task, today);
    copy.append(title, meta);

    const badge = document.createElement("span");
    badge.className = "pill " + task.priority;
    badge.textContent = labelPriority(task.priority);

    row.append(copy, badge);
    els.upcoming.appendChild(row);
  });
}

function renderTasks() {
  const visible = state.tasks.filter(matchesFilter).slice().sort(compareTasks);
  const total = state.tasks.length;

  document.querySelectorAll("[data-status]").forEach(function (button) {
    button.setAttribute("aria-pressed", String(button.dataset.status === state.statusFilter));
  });
  document.querySelectorAll("[data-priority]").forEach(function (button) {
    button.setAttribute("aria-pressed", String(button.dataset.priority === state.priorityFilter));
  });

  if (total === 0) {
    els.taskCount.textContent = "No tasks yet";
  } else if (visible.length === total) {
    els.taskCount.textContent = total + (total === 1 ? " task" : " tasks");
  } else {
    els.taskCount.textContent = "Showing " + visible.length + " of " + total;
  }

  els.taskList.replaceChildren();
  const filtersActive = state.statusFilter !== "all" || state.priorityFilter !== "all";

  if (visible.length === 0) {
    els.taskEmpty.hidden = false;
    els.emptyTitle.textContent = filtersActive ? "No matching tasks" : "No tasks yet";
    els.emptyText.textContent = filtersActive
      ? "Try another status or priority, or add a new task."
      : "Add a task with a subject, priority, and due date.";
    return;
  }

  els.taskEmpty.hidden = true;
  const today = todayISO();
  visible.forEach(function (task) {
    els.taskList.appendChild(createTaskCard(task, today));
  });
}

function matchesFilter(task) {
  if (state.statusFilter === "pending" && task.completed) return false;
  if (state.statusFilter === "done" && !task.completed) return false;
  if (state.priorityFilter !== "all" && task.priority !== state.priorityFilter) return false;
  return true;
}

function compareTasks(a, b) {
  if (a.completed !== b.completed) return Number(a.completed) - Number(b.completed);
  if (a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1;
  const rank = { high: 0, medium: 1, low: 2 };
  return rank[a.priority] - rank[b.priority];
}

function createTaskCard(task, today) {
  const card = document.createElement("article");
  card.className = "task-card priority-" + task.priority + (task.completed ? " is-done" : "");

  const top = document.createElement("div");
  top.className = "task-top";

  const heading = document.createElement("h2");
  heading.className = "task-title";
  heading.textContent = task.title;

  const priority = document.createElement("span");
  priority.className = "pill " + task.priority;
  priority.textContent = labelPriority(task.priority);
  top.append(heading, priority);

  const description = document.createElement("p");
  description.className = "task-desc";
  if (task.description) description.textContent = task.description;

  const meta = document.createElement("div");
  meta.className = "task-meta";
  const subject = document.createElement("span");
  subject.className = "pill";
  subject.textContent = task.subject;

  const due = document.createElement("span");
  due.className = "pill";
  due.textContent = formatDisplayDate(task.dueDate);

  meta.append(subject, due);
  if (!task.completed && task.dueDate < today) {
    const overdue = document.createElement("span");
    overdue.className = "pill overdue";
    overdue.textContent = "Overdue";
    meta.appendChild(overdue);
  } else if (!task.completed && task.dueDate === today) {
    const dueToday = document.createElement("span");
    dueToday.className = "pill today";
    dueToday.textContent = "Due today";
    meta.appendChild(dueToday);
  }

  const actions = document.createElement("div");
  actions.className = "task-actions";
  actions.append(
    actionButton(task.completed ? "Mark pending" : "Mark complete", task.completed ? "i-check" : "i-check", function () {
      toggleComplete(task.id);
    }),
    actionButton("Edit", "i-edit", function () { openTaskDialog(task); }),
    actionButton("Delete", "i-trash", function () { askDelete(task); })
  );

  card.append(top, meta, actions);
  if (task.description) card.insertBefore(description, meta);
  return card;
}

function actionButton(label, iconId, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "btn small";
  button.append(icon(iconId), document.createTextNode(label));
  button.addEventListener("click", onClick);
  return button;
}

function icon(id) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", "#" + id);
  svg.appendChild(use);
  return svg;
}

function toggleComplete(id) {
  const task = state.tasks.find(function (item) { return item.id === id; });
  if (!task) return;
  task.completed = !task.completed;
  persistAndRender();
}

function askDelete(task) {
  state.pendingDeleteId = task.id;
  els.confirmText.textContent = "“" + task.title + "” will be removed from this browser. This cannot be undone.";
  els.confirmDialog.showModal();
}

function confirmDelete() {
  if (!state.pendingDeleteId) return;
  state.tasks = state.tasks.filter(function (task) { return task.id !== state.pendingDeleteId; });
  state.pendingDeleteId = null;
  els.confirmDialog.close();
  persistAndRender();
}

function openTaskDialog(task) {
  els.taskForm.reset();
  clearErrors();
  state.editingId = task ? task.id : null;
  els.dialogTitle.textContent = task ? "Edit task" : "Add task";
  els.saveTaskBtn.textContent = task ? "Save changes" : "Add task";
  if (task) {
    els.taskForm.elements.title.value = task.title;
    els.taskForm.elements.description.value = task.description;
    els.taskForm.elements.subject.value = task.subject;
    els.taskForm.elements.due.value = task.dueDate;
    const priority = els.taskForm.querySelector('input[value="' + task.priority + '"]');
    if (priority) priority.checked = true;
  }
  els.taskDialog.showModal();
  els.taskForm.elements.title.focus();
}

function onTaskSubmit(event) {
  event.preventDefault();
  const data = readForm();
  const errors = validateTask(data);
  showErrors(errors);
  if (Object.keys(errors).length > 0) {
    const first = els.taskForm.querySelector(".field-error:not([hidden])");
    if (first && first.previousElementSibling) first.previousElementSibling.focus();
    return;
  }

  if (state.editingId) {
    const existing = state.tasks.find(function (task) { return task.id === state.editingId; });
    if (!existing) return;
    existing.title = data.title;
    existing.description = data.description;
    existing.subject = data.subject;
    existing.priority = data.priority;
    existing.dueDate = data.dueDate;
  } else {
    state.tasks.push({
      id: createId(),
      title: data.title,
      description: data.description,
      subject: data.subject,
      priority: data.priority,
      dueDate: data.dueDate,
      completed: false,
      createdAt: Date.now()
    });
  }

  els.taskDialog.close();
  state.editingId = null;
  persistAndRender();
  showView("tasks");
}

function readForm() {
  const form = els.taskForm;
  const selected = form.querySelector('input[name="priority"]:checked');
  return {
    title: form.elements.title.value.trim(),
    description: form.elements.description.value.trim(),
    subject: form.elements.subject.value.trim(),
    dueDate: form.elements.due.value,
    priority: selected ? selected.value : ""
  };
}

function validateTask(data) {
  const errors = {};
  if (!data.title) errors.title = "Enter a title.";
  else if (data.title.length > 80) errors.title = "Title must be 80 characters or fewer.";

  if (data.description.length > 400) errors.description = "Description must be 400 characters or fewer.";

  if (!data.subject) errors.subject = "Enter a subject.";
  else if (data.subject.length > 40) errors.subject = "Subject must be 40 characters or fewer.";

  if (!data.dueDate) errors.due = "Choose a due date.";
  else if (!isRealDate(data.dueDate)) errors.due = "Enter a valid due date.";

  if (!PRIORITIES.includes(data.priority)) errors.priority = "Choose a priority.";
  return errors;
}

function showErrors(errors) {
  setError("titleError", errors.title);
  setError("descriptionError", errors.description);
  setError("subjectError", errors.subject);
  setError("dueError", errors.due);
  setError("priorityError", errors.priority);
}

function setError(id, message) {
  const node = els[id];
  node.hidden = !message;
  node.textContent = message || "";
}

function clearErrors() {
  showErrors({});
}

function persistAndRender() {
  saveTasks();
  renderDashboard();
  renderTasks();
}

function setTimerMode(mode) {
  if (mode !== "focus" && mode !== "break") return;
  stopTicking();
  timer.mode = mode;
  timer.remainingMs = durationFor(mode);
  timer.endAt = null;
  timer.message = "";
  renderTimer();
}

function startTimer() {
  if (timer.running) return;
  if (timer.remainingMs <= 0) timer.remainingMs = durationFor(timer.mode);
  timer.message = "";
  timer.endAt = Date.now() + timer.remainingMs;
  timer.running = true;
  timer.intervalId = window.setInterval(tick, 200);
  tick();
}

function pauseTimer() {
  if (!timer.running) return;
  timer.remainingMs = Math.max(0, timer.endAt - Date.now());
  stopTicking();
  renderTimer();
}

function resetTimer() {
  stopTicking();
  timer.remainingMs = durationFor(timer.mode);
  timer.endAt = null;
  timer.message = "";
  renderTimer();
}

function tick() {
  if (!timer.running) return;
  const left = timer.endAt - Date.now();
  if (left <= 0) {
    completeSession();
    return;
  }
  timer.remainingMs = left;
  renderTimer();
}

function completeSession() {
  const finished = timer.mode;
  stopTicking();
  timer.mode = finished === "focus" ? "break" : "focus";
  timer.remainingMs = durationFor(timer.mode);
  timer.endAt = null;
  timer.message = finished === "focus"
    ? "Focus session complete. Your 5-minute break is ready."
    : "Break finished. Ready for another focus session.";
  renderTimer();
  showToast(timer.message);
}

function stopTicking() {
  timer.running = false;
  if (timer.intervalId) {
    clearInterval(timer.intervalId);
    timer.intervalId = null;
  }
}

function renderTimer() {
  const total = durationFor(timer.mode);
  const remaining = Math.max(0, timer.remainingMs);
  const elapsed = total === 0 ? 0 : (1 - remaining / total) * 100;

  els.timerRing.style.setProperty("--progress", elapsed.toFixed(2));
  els.timerRing.classList.toggle("is-running", timer.running);
  els.timerModeLabel.textContent = timer.mode === "focus" ? "Focus" : "Short break";
  els.timeDisplay.textContent = formatClock(remaining);
  els.timeDisplay.setAttribute("aria-label", (timer.mode === "focus" ? "Focus" : "Short break") + " " + formatClock(remaining));
  els.timerStatus.textContent = timer.running ? "Running" : remaining === total ? "Ready" : remaining === 0 ? "Complete" : "Paused";
  els.timerMessage.textContent = timer.message;

  const fresh = Math.abs(remaining - total) < 250;
  els.startBtn.textContent = fresh ? "Start" : "Resume";
  els.startBtn.disabled = timer.running;
  els.pauseBtn.disabled = !timer.running;

  document.getElementById("modeFocus").setAttribute("aria-pressed", String(timer.mode === "focus"));
  document.getElementById("modeBreak").setAttribute("aria-pressed", String(timer.mode === "break"));

  if (timer.running) {
    document.title = formatClock(remaining) + " · StudySprint";
  } else {
    document.title = "StudySprint";
  }
}

function durationFor(mode) {
  return mode === "break" ? BREAK_MS : FOCUS_MS;
}

function formatClock(ms) {
  const seconds = ms <= 0 ? 0 : Math.ceil(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return String(minutes).padStart(2, "0") + ":" + String(remainder).padStart(2, "0");
}

function todayISO() {
  const now = new Date();
  return dateToISO(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

function dateToISO(year, month, day) {
  return String(year) + "-" + String(month).padStart(2, "0") + "-" + String(day).padStart(2, "0");
}

function isRealDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function formatDisplayDate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return iso;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function duePhrase(task, today) {
  if (task.dueDate < today) return "Overdue · " + formatDisplayDate(task.dueDate);
  if (task.dueDate === today) return "Due today";
  return "Due " + formatDisplayDate(task.dueDate);
}

function labelPriority(priority) {
  if (priority === "high") return "High";
  if (priority === "low") return "Low";
  return "Medium";
}

function createId() {
  if (window.crypto && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return "task-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
}

let toastTimer = 0;
function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(function () {
    toast.classList.remove("show");
  }, 3400);
}
