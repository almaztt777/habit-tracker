"use strict";

(() => {
  // Календарные даты хранятся без времени и преобразования в UTC.
  function today() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }

  function validDate(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
    const [year, month, day] = date.split("-").map(Number);
    const check = new Date(0);
    check.setFullYear(year, month - 1, day);
    return year >= 1 && check.getFullYear() === year && check.getMonth() === month - 1 && check.getDate() === day;
  }

  function displayDate(date) {
    const [year, month, day] = date.split("-");
    return `${day}.${month}.${year}`;
  }

  function parseDate(text, allowFuture = false) {
    const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(text.trim());
    if (!match) return null;
    const date = `${match[3]}-${match[2]}-${match[1]}`;
    return validDate(date) && (allowFuture || date <= today()) ? date : null;
  }

  function parseValue(text) {
    const normalized = text.trim().replace(",", ".");
    if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(normalized)) return null;
    const value = Number(normalized);
    return Number.isFinite(value) && value >= 0 ? value : null;
  }

  function displayValue(value) {
    return value.toLocaleString("ru-RU", { useGrouping: false, maximumSignificantDigits: 21 });
  }

  const goalKinds = { total: "Общая сумма за период", daily: "Ежедневная норма" };
  const goalConditions = { atLeast: "Не меньше", atMost: "Не больше" };
  const goalPeriods = { custom: "Произвольный диапазон", day: "День", week: "Неделя",
    month: "Месяц", quarter: "Квартал", year: "Год" };
  const weekdayNames = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"];

  function goalScheduleText(goal) {
    return goal.schedule?.mode === "weekdays" ?
      `Дни недели: ${goal.schedule.days.map((day) => weekdayNames[day - 1].toLowerCase()).join(", ")}` : "Каждый день";
  }

  function calendarDate(date) {
    const [year, month, day] = date.split("-").map(Number);
    const result = new Date(0);
    result.setHours(12, 0, 0, 0);
    result.setFullYear(year, month - 1, day);
    return result;
  }

  function dateKey(date) {
    return `${String(date.getFullYear()).padStart(4, "0")}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }

  function periodBounds(date, period) {
    if (!validDate(date) || !Object.hasOwn(goalPeriods, period) || period === "custom") return null;
    const start = calendarDate(date);
    const end = calendarDate(date);
    const year = start.getFullYear();
    const month = start.getMonth();
    if (period === "week") {
      start.setDate(start.getDate() - (start.getDay() + 6) % 7);
      end.setFullYear(start.getFullYear(), start.getMonth(), start.getDate() + 6);
    } else if (period === "month") {
      start.setDate(1);
      end.setFullYear(year, month + 1, 0);
    } else if (period === "quarter") {
      const firstMonth = Math.floor(month / 3) * 3;
      start.setFullYear(year, firstMonth, 1);
      end.setFullYear(year, firstMonth + 3, 0);
    } else if (period === "year") {
      start.setFullYear(year, 0, 1);
      end.setFullYear(year, 11, 31);
    }
    const bounds = { start: dateKey(start), end: dateKey(end) };
    return validDate(bounds.start) && validDate(bounds.end) ? bounds : null;
  }

  function validateGoals(goals, unit) {
    if (!Array.isArray(goals) || (goals.length > 0 && !unit.trim())) throw new Error("Некорректные цели");
    const ids = new Set();
    const keys = ["id", "kind", "condition", "period", "mode", "start", "end", "value", "schedule", "stoppedAt", "revisions"];
    for (const goal of goals) {
      if (!goal || typeof goal !== "object" || Array.isArray(goal) ||
          Object.keys(goal).some((key) => !keys.includes(key)) ||
          typeof goal.id !== "string" || !goal.id || ids.has(goal.id) ||
          !Object.hasOwn(goalKinds, goal.kind) || !Object.hasOwn(goalConditions, goal.condition) ||
          !Object.hasOwn(goalPeriods, goal.period) || !["once", "repeat"].includes(goal.mode) ||
          (Object.hasOwn(goal, "stoppedAt") && (goal.mode !== "repeat" ||
            typeof goal.stoppedAt !== "string" || !validDate(goal.stoppedAt))) ||
          typeof goal.start !== "string" || !validDate(goal.start) ||
          typeof goal.end !== "string" || !validDate(goal.end) || goal.start > goal.end ||
          typeof goal.value !== "number" || !Number.isFinite(goal.value) || goal.value < 0 ||
          (goal.condition === "atLeast" && goal.value === 0)) {
        throw new Error("Некорректная цель");
      }
      if (Object.hasOwn(goal, "schedule")) {
        const schedule = goal.schedule;
        if (goal.kind !== "daily" || !schedule || typeof schedule !== "object" || Array.isArray(schedule) ||
            Object.keys(schedule).some((key) => !["mode", "days"].includes(key)) ||
            !["everyDay", "weekdays"].includes(schedule.mode) || !Array.isArray(schedule.days) ||
            schedule.days.some((day) => !Number.isInteger(day) || day < 1 || day > 7) ||
            new Set(schedule.days).size !== schedule.days.length ||
            (schedule.mode === "weekdays" ? schedule.days.length === 0 : schedule.days.length !== 0)) {
          throw new Error("Некорректное расписание");
        }
      }
      if (goal.period !== "custom") {
        const bounds = periodBounds(goal.start, goal.period);
        if (!bounds || bounds.start !== goal.start || bounds.end !== goal.end) throw new Error("Некорректный период");
      }
      if (Object.hasOwn(goal, "revisions")) {
        if (goal.mode !== "repeat" || !Array.isArray(goal.revisions) || !goal.revisions.length ||
            goal.revisions.some((rule) => !rule || Object.hasOwn(rule, "revisions") || rule.mode !== "repeat")) {
          throw new Error("Некорректная история серии");
        }
        validateGoals(goal.revisions, unit);
        if (goal.revisions.some((rule, index) => rule.start < goal.start ||
            rawLastIndex(rule) < 0 || (index > 0 && rule.start <= goal.revisions[index - 1].start))) {
          throw new Error("Некорректный порядок истории");
        }
      }
      ids.add(goal.id);
    }
    const sorted = goals.flatMap(goalSpans).sort((a, b) => a.start.localeCompare(b.start));
    if (sorted.some((goal, index) => index > 0 && sorted[index - 1].end >= goal.start)) {
      throw new Error("Пересекающиеся цели");
    }
    return goals;
  }

  // История состоит из ограниченных правил и последнего правила продолжения.
  // Просмотр не создаёт записей на каждый день и не меняет сохранённые данные.
  function calendarDaysBetween(start, end) {
    return Math.round((calendarDate(end) - calendarDate(start)) / 86400000);
  }

  function rawIndex(goal, date) {
    if (date < goal.start) return -1;
    const first = calendarDate(goal.start);
    const target = calendarDate(date);
    const months = (target.getFullYear() - first.getFullYear()) * 12 + target.getMonth() - first.getMonth();
    if (goal.period === "month") return months;
    if (goal.period === "quarter") return Math.floor(months / 3);
    if (goal.period === "year") return Math.floor(months / 12);
    const length = calendarDaysBetween(goal.start, goal.end) + 1;
    return Math.floor(calendarDaysBetween(goal.start, date) / length);
  }

  function rawPeriod(goal, index) {
    if (!Number.isInteger(index) || index < 0) return null;
    const start = calendarDate(goal.start);
    if (["month", "quarter", "year"].includes(goal.period)) {
      const months = { month: 1, quarter: 3, year: 12 }[goal.period];
      start.setFullYear(start.getFullYear(), start.getMonth() + months * index, 1);
      return periodBounds(dateKey(start), goal.period);
    }
    const length = calendarDaysBetween(goal.start, goal.end) + 1;
    start.setDate(start.getDate() + length * index);
    const end = new Date(start);
    end.setDate(end.getDate() + length - 1);
    const bounds = { start: dateKey(start), end: dateKey(end) };
    return validDate(bounds.start) && validDate(bounds.end) ? bounds : null;
  }

  function rawLastIndex(goal) {
    let index = rawIndex(goal, goal.stoppedAt ?? "9999-12-31");
    if (index >= 0 && !rawPeriod(goal, index)) index--;
    return index;
  }

  function seriesRules(goal) {
    return (goal.revisions ?? [goal]).map((rule) => goal.stoppedAt ?
      { ...rule, stoppedAt: rule.stoppedAt && rule.stoppedAt < goal.stoppedAt ? rule.stoppedAt : goal.stoppedAt } : rule);
  }

  function seriesLastIndex(goal) {
    return seriesRules(goal).reduce((count, rule) => count + rawLastIndex(rule) + 1, 0) - 1;
  }

  function seriesPeriod(goal, index) {
    if (!Number.isInteger(index) || index < 0) return null;
    for (const rule of seriesRules(goal)) {
      const count = rawLastIndex(rule) + 1;
      if (index < count) return { ...rule, ...rawPeriod(rule, index) };
      index -= count;
    }
    return null;
  }

  function seriesIndex(goal, date) {
    let offset = 0;
    for (const rule of seriesRules(goal)) {
      const count = rawLastIndex(rule) + 1;
      if (date < rule.start) return offset - 1;
      const index = rawIndex(rule, date);
      if (index < count) return offset + index;
      offset += count;
    }
    return offset - 1;
  }

  function goalSpans(goal) {
    if (goal.mode === "once") return [goal];
    return seriesRules(goal).flatMap((rule) => {
      const last = rawPeriod(rule, rawLastIndex(rule));
      return last ? [{ start: rule.start, end: last.end }] : [];
    });
  }

  function goalSpan(goal) {
    const spans = goalSpans(goal);
    return spans.length ? { start: spans[0].start, end: spans.at(-1).end } : null;
  }

  function goalsOverlap(left, right) {
    return goalSpans(left).some((a) => goalSpans(right).some((b) => a.start <= b.end && a.end >= b.start));
  }

  function seriesPrefix(goal, count) {
    const rules = [];
    for (const rule of seriesRules(goal)) {
      if (count <= 0) break;
      const keep = Math.min(count, rawLastIndex(rule) + 1);
      if (keep > 0) {
        const { revisions, ...saved } = rule;
        rules.push({ ...saved, id: `part-${rules.length}`, stoppedAt: rawPeriod(rule, keep - 1).end });
      }
      count -= keep;
    }
    return rules;
  }

  function seriesEditAvailable(goal) {
    const index = seriesIndex(goal, today());
    const period = seriesPeriod(goal, index);
    return Boolean((period && period.end >= today()) || seriesPeriod(goal, index + 1));
  }

  function goalAtDate(goals, date) {
    for (const goal of goals) {
      const period = goal.mode === "repeat" ? seriesPeriod(goal, seriesIndex(goal, date)) : goal;
      if (period && period.start <= date && period.end >= date) return period;
    }
    return null;
  }

  function goalSummaryText(goal, unit) {
    const condition = `${goalConditions[goal.condition]} ${displayValue(goal.value)} ${unit}`;
    if (goal.kind === "daily") return `${condition} в запланированный день`;
    let period;
    switch (goal.period) {
      case "day": period = displayDate(goal.start); break;
      case "week": period = `неделю ${displayDate(goal.start)}–${displayDate(goal.end)}`; break;
      case "month":
        period = calendarDate(goal.start).toLocaleDateString("ru-RU", { month: "long", year: "numeric" })
          .replace(/\d+/, goal.start.slice(0, 4));
        break;
      case "quarter": period = `${["I", "II", "III", "IV"][Math.floor((Number(goal.start.slice(5, 7)) - 1) / 3)]} квартал ${goal.start.slice(0, 4)} года`; break;
      case "year": period = `${goal.start.slice(0, 4)} год`; break;
      default: period = `период ${displayDate(goal.start)}–${displayDate(goal.end)}`;
    }
    return `${condition} за ${period}`;
  }

  function stopSeries(goals, date = today()) {
    return goals.map((goal) => goal.mode === "repeat" && !goal.stoppedAt ? { ...goal, stoppedAt: date } : goal);
  }

  // Весь список, история и выданные ID сохраняются одной операцией.
  // Существующий новый ключ всегда приоритетен, даже пустой или повреждённый.
  const storage = {
    key: "habit-tracker.data",
    legacyKey: "habit-tracker.habits",
    load() {
      const stored = localStorage.getItem(this.key);
      const legacy = stored === null;
      const legacyStored = legacy ? localStorage.getItem(this.legacyKey) : null;
      const raw = legacy ? JSON.parse(legacyStored ?? "[]") : JSON.parse(stored);
      const source = legacy ? raw : raw?.habits;
      if (!Array.isArray(source) || (!legacy && (raw.version !== 1 || !Array.isArray(raw.usedIds)))) {
        throw new Error("Некорректные данные");
      }
      const ids = new Set();
      const habits = source.map((habit) => {
        if (!habit || typeof habit.id !== "string" || !habit.id || ids.has(habit.id) ||
            typeof habit.name !== "string" || !habit.name.trim() ||
            (habit.unit !== undefined && typeof habit.unit !== "string") ||
            (habit.archived !== undefined && typeof habit.archived !== "boolean")) {
          throw new Error("Некорректная привычка");
        }
        ids.add(habit.id);
        const values = habit.values === undefined ? {} : habit.values;
        if (!values || typeof values !== "object" || Array.isArray(values) ||
            Object.entries(values).some(([date, value]) => !validDate(date) ||
              typeof value !== "number" || !Number.isFinite(value) || value < 0)) {
          throw new Error("Некорректные значения");
        }
        const goals = validateGoals(habit.goals === undefined ? [] : habit.goals, habit.unit ?? "");
        return { id: habit.id, name: habit.name, unit: habit.unit ?? "", archived: habit.archived ?? false, values, goals };
      });
      const usedIds = legacy ? [...ids] : raw.usedIds;
      if (usedIds.some((id) => typeof id !== "string" || !id) ||
          new Set(usedIds).size !== usedIds.length || [...ids].some((id) => !usedIds.includes(id))) {
        throw new Error("Некорректные ID");
      }
      const loaded = { version: 1, habits, usedIds };
      if (legacy && legacyStored !== null) {
        // Ошибка записи сохраняет старый ключ и не выдаёт неперенесённые данные интерфейсу.
        this.save(loaded);
      } else if (!legacy) {
        this.removeLegacy();
      }
      return loaded;
    },
    save(data) {
      localStorage.setItem(this.key, JSON.stringify(data));
      this.removeLegacy();
    },
    removeLegacy() {
      // Ошибка очистки не отменяет выполненную запись; повторим при загрузке/сохранении.
      try { localStorage.removeItem(this.legacyKey); } catch {}
    },
  };

  function createHabit(name, unit, data) {
    let id;
    do {
      id = Array.from(crypto.getRandomValues(new Uint8Array(16)),
        (byte) => byte.toString(16).padStart(2, "0")).join("");
    } while (data.usedIds.includes(id));
    return { id, name, unit, archived: false, values: {}, goals: [] };
  }

  const form = document.querySelector("#habit-form");
  const addButton = document.querySelector("#add-habit-button");
  const addPanel = document.querySelector("#add-panel");
  const nameInput = document.querySelector("#habit-name");
  const unitInput = document.querySelector("#habit-unit");
  const formError = document.querySelector("#form-error");
  const loadError = document.querySelector("#load-error");
  const dateForm = document.querySelector("#date-form");
  const dateInput = document.querySelector("#execution-date");
  const calendarToggle = document.querySelector("#calendar-toggle");
  const calendarPanel = document.querySelector("#calendar-panel");
  const calendarMonth = document.querySelector("#calendar-month");
  const calendarDays = document.querySelector("#calendar-days");
  const calendarPrevious = document.querySelector("#calendar-previous");
  const calendarNext = document.querySelector("#calendar-next");
  const dateError = document.querySelector("#date-error");
  const selectedDateText = document.querySelector("#selected-date");
  const list = document.querySelector("#habit-list");
  const archiveList = document.querySelector("#archive-list");
  const template = document.querySelector("#habit-template");
  const views = new Map();
  let data = null;
  let selectedDate = today();
  let calendarMonthDate = `${selectedDate.slice(0, 7)}-01`;
  let nextFieldId = 0;
  dateInput.value = displayDate(selectedDate);

  function showError(element, message = "", input = null, invalid = false) {
    element.textContent = message;
    element.hidden = !message;
    if (input) {
      if (invalid) input.setAttribute("aria-invalid", "true");
      else input.removeAttribute("aria-invalid");
    }
  }

  function save(nextData) {
    storage.save(nextData);
    data = nextData;
    render();
  }

  function updateHabit(id, transform) {
    save({ ...data, habits: data.habits.map((habit) => habit.id === id ? transform(habit) : habit) });
  }

  function createGoalCalendar(container, input, id, onSelect) {
    const panel = document.querySelector("#goal-calendar-template").content.firstElementChild.cloneNode(true);
    const toggle = container.querySelector(".goal-calendar-toggle");
    const monthText = panel.querySelector(".calendar-month");
    const days = panel.querySelector(".calendar-days");
    const previous = panel.querySelector(".calendar-previous");
    const next = panel.querySelector(".calendar-next");
    let monthDate = "";
    panel.id = id;
    monthText.id = `${id}-month`;
    days.setAttribute("aria-labelledby", monthText.id);
    toggle.setAttribute("aria-controls", panel.id);
    container.querySelector(".goal-calendar-host").append(panel);

    function close(focus = false) {
      panel.hidden = true;
      toggle.setAttribute("aria-expanded", "false");
      if (focus) toggle.focus();
    }

    function renderDays() {
      const first = calendarDate(monthDate);
      const year = first.getFullYear();
      const month = first.getMonth();
      monthText.textContent = first.toLocaleDateString("ru-RU", { month: "long", year: "numeric" })
        .replace(/\d+/, String(year).padStart(4, "0"));
      previous.disabled = year === 1 && month === 0;
      next.disabled = year === 9999 && month === 11;
      const last = calendarDate(monthDate);
      last.setFullYear(year, month + 1, 0);
      const selected = parseDate(input.value, true);
      days.replaceChildren();
      for (let index = 0; index < (first.getDay() + 6) % 7; index++) {
        const spacer = document.createElement("span");
        spacer.setAttribute("aria-hidden", "true");
        days.append(spacer);
      }
      for (let day = 1; day <= last.getDate(); day++) {
        const date = `${monthDate.slice(0, 8)}${String(day).padStart(2, "0")}`;
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = day;
        button.dataset.date = date;
        button.setAttribute("aria-label", displayDate(date));
        button.setAttribute("aria-pressed", String(date === selected));
        if (date === today()) button.setAttribute("aria-current", "date");
        days.append(button);
      }
    }

    function sync() {
      if (panel.hidden) return;
      const date = parseDate(input.value, true);
      if (date) monthDate = `${date.slice(0, 7)}-01`;
      renderDays();
    }

    toggle.addEventListener("click", () => {
      if (!panel.hidden) { close(true); return; }
      const date = parseDate(input.value, true) ?? today();
      monthDate = `${date.slice(0, 7)}-01`;
      panel.setAttribute("aria-label", `Календарь: ${input.labels[0].textContent}`);
      panel.hidden = false;
      toggle.setAttribute("aria-expanded", "true");
      renderDays();
      (days.querySelector('[aria-pressed="true"]') ?? days.querySelector("button")).focus();
    });
    for (const [button, direction] of [[previous, -1], [next, 1]]) {
      button.addEventListener("click", () => {
        const date = calendarDate(monthDate);
        date.setMonth(date.getMonth() + direction);
        monthDate = dateKey(date);
        renderDays();
        if (button.disabled) (direction < 0 ? next : previous).focus();
      });
    }
    days.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-date]");
      if (!button) return;
      input.value = displayDate(button.dataset.date);
      onSelect();
      close(true);
    });
    panel.addEventListener("keydown", (event) => {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(true); }
    });
    return { close, sync };
  }

  function createView(habit) {
    const item = template.content.firstElementChild.cloneNode(true);
    const find = (selector) => item.querySelector(selector);
    const title = find(".habit-name");
    const unit = find(".habit-unit");
    const editButton = find(".edit-button");
    const editForm = find(".edit-form");
    const settings = find(".habit-settings");
    const nameField = editForm.elements.name;
    const unitField = editForm.elements.unit;
    const itemError = find(".item-error");
    const archiveButton = find(".archive-button");
    const restoreButton = find(".restore-button");
    const deleteButton = find(".delete-button");
    const summary = find(".execution-summary");
    const valueButton = find(".value-button");
    const deleteValueButton = find(".delete-value-button");
    const valueForm = find(".value-form");
    const valueField = valueForm.elements.value;
    const valueError = find(".value-error");
    const goalButton = find(".goal-button");
    const goalForm = find(".goal-form");
    const goalFields = goalForm.elements;
    const goalList = find(".goal-list");
    const goalError = find(".goal-error");
    const goalStartError = find(".goal-start-error");
    const goalEndError = find(".goal-end-error");
    const goalValueError = find(".goal-value-error");
    const goalScheduleError = find(".goal-schedule-error");
    const goalActionError = find(".goal-action-error");
    const dayFields = [...goalForm.querySelectorAll('[name="days"]')];
    const prefix = `habit-${++nextFieldId}`;
    let initialName = "";
    let initialUnit = "";
    let initialValue = "";
    let initialGoal = "";
    let editingGoalId = null;
    let goalOpener = goalButton;
    let shownGoals = null;
    let shownGoalUnit = null;
    const seriesPositions = new Map();
    let previousScope = "current";
    const scopeDrafts = new Map();
    const scopeInitials = new Map();
    const draftFields = ["kind", "condition", "period", "mode", "start", "end", "value", "schedule"];
    const current = () => data.habits.find((entry) => entry.id === habit.id);

    function labelField(field, label, suffix, error) {
      field.id = `${prefix}-${suffix}`;
      label.htmlFor = field.id;
      field.setAttribute("aria-describedby", error.id);
    }
    itemError.id = `${prefix}-error`;
    valueError.id = `${prefix}-value-error`;
    labelField(nameField, editForm.querySelector("label"), "name", itemError);
    labelField(unitField, find(".unit-label"), "unit", itemError);
    labelField(valueField, valueForm.querySelector("label"), "value", valueError);
    for (const button of [archiveButton, restoreButton, deleteButton]) button.setAttribute("aria-describedby", itemError.id);
    deleteValueButton.setAttribute("aria-describedby", valueError.id);
    goalError.id = `${prefix}-goal-error`;
    goalActionError.id = `${prefix}-goal-action-error`;
    for (const [field, suffix, error] of [
      [goalFields.kind, "kind", goalError], [goalFields.condition, "condition", goalError],
      [goalFields.period, "period", goalError], [goalFields.start, "start", goalStartError],
      [goalFields.end, "end", goalEndError], [goalFields.value, "value", goalValueError],
      [goalFields.schedule, "schedule", goalScheduleError],
      [goalFields.mode, "mode", goalError],
      [goalFields.scope, "scope", goalError],
    ]) {
      error.id ||= `${prefix}-goal-${suffix}-error`;
      labelField(field, find(`.goal-${suffix}-label`), `goal-${suffix}`, error);
    }
    for (const field of dayFields) field.setAttribute("aria-describedby", goalScheduleError.id);
    const goalBoundsText = find(".goal-bounds");
    goalBoundsText.id = `${prefix}-goal-bounds`;
    goalFields.start.setAttribute("aria-describedby", `${goalStartError.id} ${goalBoundsText.id} ${goalError.id}`);
    goalFields.end.setAttribute("aria-describedby", `${goalEndError.id} ${goalBoundsText.id} ${goalError.id}`);
    find(".goal-unit").id = `${prefix}-goal-unit`;
    goalFields.value.setAttribute("aria-describedby", `${goalValueError.id} ${prefix}-goal-unit ${goalError.id}`);
    const startCalendar = createGoalCalendar(find(".goal-start"), goalFields.start, `${prefix}-goal-start-calendar`, updateGoalForm);
    const endCalendar = createGoalCalendar(find(".goal-end"), goalFields.end, `${prefix}-goal-end-calendar`, updateGoalForm);

    function readGoalDraft() {
      return { fields: Object.fromEntries(draftFields.map((name) => [name, goalFields[name].value])),
        days: dayFields.map((field) => field.checked) };
    }

    function restoreGoalDraft(draft) {
      for (const name of draftFields) goalFields[name].value = draft.fields[name];
      dayFields.forEach((field, index) => { field.checked = draft.days[index]; });
    }

    function fillGoalFields(source) {
      for (const name of ["kind", "condition", "period", "mode"]) goalFields[name].value = source[name];
      goalFields.start.value = displayDate(source.start);
      goalFields.end.value = displayDate(source.end);
      goalFields.value.value = displayValue(source.value);
      goalFields.schedule.value = source.schedule?.mode ?? "everyDay";
      for (const field of dayFields) field.checked = source.schedule?.days.includes(Number(field.value)) ?? false;
    }

    function goalDraft() {
      return JSON.stringify(readGoalDraft());
    }

    function goalDirty() {
      if (goalForm.hidden) return false;
      if (!scopeInitials.size) return goalDraft() !== initialGoal;
      return goalDraft() !== scopeInitials.get(goalFields.scope.value) ||
        [...scopeDrafts].some(([scope, draft]) => scope !== goalFields.scope.value &&
          JSON.stringify(draft) !== scopeInitials.get(scope));
    }

    function sameGoalConditions(left, right) {
      const leftSchedule = left.schedule ?? { mode: "everyDay", days: [] };
      const rightSchedule = right.schedule ?? { mode: "everyDay", days: [] };
      return ["kind", "condition", "period", "mode", "value"].every((name) => left[name] === right[name]) &&
        (left.period !== "custom" || calendarDaysBetween(left.start, left.end) === calendarDaysBetween(right.start, right.end)) &&
        leftSchedule.mode === rightSchedule.mode && leftSchedule.days.length === rightSchedule.days.length &&
        leftSchedule.days.every((day) => rightSchedule.days.includes(day));
    }

    function unchangedFuture(target, goal) {
      return !target.changesCurrent && target.period && sameGoalConditions(target.period, goal) &&
        target.period.start === goal.start && target.period.end === goal.end;
    }

    function futureReplacementWarning(original, goal, target) {
      if (!target.period || unchangedFuture(target, goal)) return "";
      const replaced = seriesRules(original).filter((rule) => {
        const last = rawPeriod(rule, rawLastIndex(rule));
        return last && last.end > today() && last.end >= target.period.start &&
          !sameGoalConditions(rule, goal);
      });
      if (!replaced.length) return "";
      const describe = (plan) => `${goalKinds[plan.kind]}, ${goalConditions[plan.condition].toLowerCase()} ${displayValue(plan.value)} ${current().unit}, ${goalPeriods[plan.period]}${plan.kind === "daily" ? `, ${goalScheduleText(plan)}` : ""}`;
      return `Назначенные будущие условия будут заменены. ${replaced.map((rule) =>
        `С ${displayDate(rule.start > target.period.start ? rule.start : target.period.start)}: ${describe(rule)}`).join("; ")}. Новые условия с ${displayDate(goal.start)}: ${describe(goal)}.`;
    }

    function clearGoalErrors() {
      for (const [error, input] of [[goalStartError, goalFields.start], [goalEndError, goalFields.end],
        [goalValueError, goalFields.value], [goalScheduleError, goalFields.schedule], [goalError, null]]) showError(error, "", input);
      for (const field of dayFields) field.removeAttribute("aria-invalid");
    }

    function goalBounds() {
      const start = parseDate(goalFields.start.value, true);
      if (!start) return null;
      if (goalFields.period.value !== "custom") return periodBounds(start, goalFields.period.value);
      const end = parseDate(goalFields.end.value, true);
      return end && end >= start ? { start, end } : null;
    }

    function seriesEditTarget(goal) {
      const index = seriesIndex(goal, today());
      const period = seriesPeriod(goal, index);
      const hasCurrent = period && period.start <= today() && period.end >= today();
      const target = hasCurrent && goalFields.scope.value === "current" ? index : index + 1;
      return { index: target, period: seriesPeriod(goal, target), hasCurrent,
        changesCurrent: hasCurrent && target === index };
    }

    function updateGoalForm() {
      const custom = goalFields.period.value === "custom";
      const daily = goalFields.kind.value === "daily";
      find(".goal-end").hidden = !custom;
      if (!custom) endCalendar.close();
      find(".goal-start-label").textContent = custom ? "Начало периода" : "Дата внутри периода";
      find(".goal-value-label").textContent = daily ? "Норма на день" : "План за период";
      find(".goal-schedule").hidden = !daily;
      find(".goal-weekdays").hidden = !daily || goalFields.schedule.value !== "weekdays";
      find(".goal-edit-warning").hidden = editingGoalId === null;
      find(".goal-unit").textContent = `Единица измерения: ${current().unit}`;
      const original = current().goals.find((goal) => goal.id === editingGoalId);
      const series = original?.mode === "repeat";
      find(".goal-scope").hidden = !series;
      goalFields.mode.disabled = Boolean(series && original.stoppedAt);
      const target = series ? seriesEditTarget(original) : null;
      goalFields.scope.options[0].disabled = Boolean(series && !target.hasCurrent);
      goalFields.scope.options[1].disabled = Boolean(series && !seriesPeriod(original, seriesIndex(original, today()) + 1));
      find(".goal-edit-warning").hidden = !original || (series && !target.changesCurrent);
      find(".goal-edit-warning").textContent = series ?
        "Изменение текущего периода пересчитает его результаты. Прошедшие периоды не изменятся" :
        "Изменение цели пересчитает результаты за весь её период.";
      const bounds = goalBounds();
      goalBoundsText.textContent = bounds ? `Период цели: ${displayDate(bounds.start)}–${displayDate(bounds.end)}` : "";
      find(".goal-application").textContent = series ?
        goalFields.mode.value === "once" && !original.stoppedAt ?
          "Повторение прекратится: текущий период сохранит полные границы и план, все последующие отменятся. История и факты сохранятся." :
          `${target.hasCurrent ? "" : "Текущего периода нет. "}Изменения относятся к ${target.changesCurrent ? "текущему и последующим" : "будущим"} периодам${bounds ? ` с ${displayDate(bounds.start)}` : ""}. Прошедшие планы сохранятся.` :
        original && goalFields.mode.value === "repeat" ?
          "Исходный период сохраняет границы и план и становится первым периодом серии. Повторение продолжится после него." : "";
      if (series && bounds && goalFields.mode.value === "repeat") {
        const candidate = { ...bounds, kind: goalFields.kind.value, condition: goalFields.condition.value,
          period: goalFields.period.value, mode: goalFields.mode.value, value: parseValue(goalFields.value.value) };
        if (candidate.kind === "daily") candidate.schedule = { mode: goalFields.schedule.value,
          days: goalFields.schedule.value === "weekdays" ?
            dayFields.filter((field) => field.checked).map((field) => Number(field.value)) : [] };
        if (candidate.value !== null) find(".goal-application").textContent += ` ${futureReplacementWarning(original, candidate, target)}`;
      }
      find(".goal-repeat-rule").textContent = goalFields.mode.value !== "repeat" ? "" :
        custom ? (bounds ? `Повтор каждые ${calendarDaysBetween(bounds.start, bounds.end) + 1} календарных дней без промежутков. План одинаков в каждом периоде.` :
          "Диапазон повторяется блоками одинаковой продолжительности без промежутков.") :
          "Календарный период повторяется с одинаковым планом. Остаток и превышение не переносятся.";
      for (const field of [goalFields.start, goalFields.end]) {
        field.closest(".goal-field").querySelector(".goal-calendar-toggle")
          .setAttribute("aria-label", `Календарь: ${field.labels[0].textContent}`);
      }
    }

    function closeGoalEditor(focus = true) {
      const returnGoalId = editingGoalId;
      goalForm.hidden = true;
      editingGoalId = null;
      startCalendar.close();
      endCalendar.close();
      goalForm.reset();
      clearGoalErrors();
      refresh();
      if (focus) {
        const row = [...goalList.children].find((node) => node.dataset.goalId === returnGoalId);
        (goalOpener.isConnected ? goalOpener : row?.querySelector(".edit-goal-button") ?? goalButton).focus();
      }
    }

    function refreshGoals(entry) {
      goalButton.hidden = entry.archived || !entry.unit.trim() || !goalForm.hidden;
      find(".goals-empty").hidden = entry.goals.length > 0;
      goalList.hidden = entry.goals.length === 0;
      if (!goalForm.hidden) updateGoalForm();
      for (const button of goalList.querySelectorAll("button")) {
        button.disabled = !goalForm.hidden;
      }
      for (const row of goalList.children) {
        const goal = entry.goals.find((other) => other.id === row.dataset.goalId);
        if (!goal) continue;
        row.querySelector(".goal-actions").hidden = entry.archived;
        row.querySelector(".stop-series-button").hidden = entry.archived || goal.mode !== "repeat" || Boolean(goal.stoppedAt);
        if (goal.mode === "repeat") refreshSeries(row, goal);
      }
      if (shownGoals === entry.goals && shownGoalUnit === entry.unit) return;
      const items = [...entry.goals].sort((a, b) => a.start.localeCompare(b.start)).map((goal) => {
        const row = document.querySelector("#goal-template").content.firstElementChild.cloneNode(true);
        row.dataset.goalId = goal.id;
        row.querySelector(".goal-summary").textContent = `${goalKinds[goal.kind]}: ${goalConditions[goal.condition].toLowerCase()} ${displayValue(goal.value)} ${entry.unit}${goal.kind === "daily" ? " в день" : ""}`;
        row.querySelector(".goal-dates").textContent = `${displayDate(goal.start)}–${displayDate(goal.end)}`;
        row.querySelector(".goal-details").textContent = `${goalPeriods[goal.period]} · ${goal.mode === "repeat" ? "Повторяющаяся серия" : "Разовая цель"}${goal.kind === "daily" ? ` · ${goalScheduleText(goal)}` : ""}`;
        row.querySelector(".goal-actions").hidden = entry.archived;
        row.querySelector(".delete-goal-button").textContent = goal.mode === "repeat" ? "Удалить серию и историю планов" : "Удалить цель";
        row.querySelector(".edit-goal-button").textContent = goal.mode === "repeat" ? "Изменить серию" : "Изменить цель";
        for (const button of row.querySelectorAll("button")) {
          button.disabled = !goalForm.hidden;
          button.setAttribute("aria-describedby", goalActionError.id);
        }
        row.querySelector(".goal-series").hidden = goal.mode !== "repeat";
        if (goal.mode === "repeat") {
          refreshSeries(row, goal);
          for (const [selector, direction] of [[".series-previous", -1], [".series-next", 1]]) {
            row.querySelector(selector).addEventListener("click", () => {
              seriesPositions.set(goal.id, seriesPositions.get(goal.id) + direction);
              refreshSeries(row, goal);
            });
          }
          row.querySelector(".stop-series-button").addEventListener("click", () => {
            const latest = current();
            if (latest.archived || !goalForm.hidden) return;
            const stopped = { ...goal, stoppedAt: today() };
            const span = goalSpan(stopped);
            const last = seriesPeriod(stopped, seriesLastIndex(stopped));
            const message = span ? `Последний действующий период: ${displayDate(last.start)}–${displayDate(last.end)}. Он сохранит полный план; все последующие периоды отменяются.` :
              "Серия ещё не началась: все её будущие периоды отменяются. Запись о прекращении сохранится.";
            if (!window.confirm(`Прекратить повторение цели привычки „${latest.name}“? ${message} История и фактические значения сохранятся.`)) return;
            try {
              updateHabit(latest.id, (other) => ({ ...other, goals: other.goals.map((entry) => entry.id === goal.id ? stopped : entry) }));
              showError(goalActionError);
              goalButton.focus();
            } catch {
              showError(goalActionError, "Не удалось прекратить повторение");
            }
          });
        }
        row.querySelector(".edit-goal-button").addEventListener("click", (event) => openGoalEditor(goal, event.currentTarget));
        row.querySelector(".delete-goal-button").addEventListener("click", () => {
          const latest = current();
          if (latest.archived || !goalForm.hidden) return;
          showError(goalActionError);
          if (!window.confirm(`Удалить ${goal.mode === "repeat" ? "серию и историю планов" : "цель"} привычки „${latest.name}“? ${goalKinds[goal.kind]}, ${goalConditions[goal.condition].toLowerCase()} ${displayValue(goal.value)} ${latest.unit}${goal.kind === "daily" ? " в день" : ""}. ${goalPeriods[goal.period]}: ${displayDate(goal.start)}–${displayDate(goal.end)}.${goal.kind === "daily" ? ` ${goalScheduleText(goal)}.` : ""} ${goal.mode === "repeat" ? "Все плановые значения серии, включая прошедшие периоды, будут удалены." : "Цель будет удалена."} Фактические значения сохранятся.`)) return;
          try {
            updateHabit(latest.id, (other) => ({ ...other, goals: other.goals.filter((entry) => entry.id !== goal.id) }));
            goalButton.focus();
          } catch {
            showError(goalActionError, "Не удалось удалить цель");
          }
        });
        return row;
      });
      goalList.replaceChildren(...items);
      shownGoals = entry.goals;
      shownGoalUnit = entry.unit;
    }

    function refreshSeries(row, goal) {
      const last = seriesLastIndex(goal);
      const index = Math.max(0, Math.min(last, seriesPositions.get(goal.id) ?? Math.max(0, seriesIndex(goal, today()))));
      seriesPositions.set(goal.id, index);
      const bounds = last < 0 ? null : seriesPeriod(goal, index);
      row.querySelector(".edit-goal-button").disabled = !goalForm.hidden || !seriesEditAvailable(goal);
      row.querySelector(".series-status").textContent = goal.stoppedAt ?
        `Повторение прекращено ${displayDate(goal.stoppedAt)}. ${last < 0 ? "Все будущие периоды отменены." : `Последний период заканчивается ${displayDate(goalSpan(goal).end)}.`}` :
        "Повторять до отмены. Условия каждого периода сохранены в истории; остаток и превышение не переносятся.";
      row.querySelector(".series-period").textContent = bounds ?
        `${bounds.end < today() ? "Прошедший" : bounds.start > today() ? "Будущий" : "Текущий"} период: ${displayDate(bounds.start)}–${displayDate(bounds.end)}. ${goalKinds[bounds.kind]}, ${goalConditions[bounds.condition].toLowerCase()}. ${bounds.kind === "daily" ? "Норма на день" : "План за период"}: ${displayValue(bounds.value)} ${current().unit}${bounds.kind === "daily" ? ` · ${goalScheduleText(bounds)}` : ""}` : "Действующих периодов нет";
      row.querySelector(".series-previous").disabled = !goalForm.hidden || index <= 0 || !bounds;
      row.querySelector(".series-next").disabled = !goalForm.hidden || index >= last || !bounds;
      row.querySelector(".series-limit").hidden = Boolean(goal.stoppedAt) || index < last;
      row.querySelector(".stop-series-button").hidden = current().archived || Boolean(goal.stoppedAt);
    }

    function closeEditor(focus = true) {
      editForm.hidden = true;
      settings.hidden = !current().archived;
      editButton.hidden = current().archived;
      nameField.value = "";
      unitField.value = "";
      showError(itemError, "", nameField);
      if (focus) editButton.focus();
    }

    function closeValueEditor(focus = true) {
      valueForm.hidden = true;
      valueField.value = "";
      showError(valueError, "", valueField);
      refresh();
      if (focus) valueButton.focus();
    }

    function valueDirty() {
      return !valueForm.hidden && valueField.value !== initialValue;
    }

    function dirty() {
      return valueDirty() || goalDirty() || (!editForm.hidden &&
        (nameField.value !== initialName || unitField.value !== initialUnit));
    }

    function refresh() {
      const entry = current();
      title.textContent = entry.name;
      unit.textContent = entry.unit ? `Единица измерения: ${entry.unit}` : "Единица измерения не назначена";
      editButton.hidden = entry.archived || !editForm.hidden;
      settings.hidden = !entry.archived && editForm.hidden;
      archiveButton.hidden = entry.archived;
      restoreButton.hidden = !entry.archived;
      deleteButton.textContent = entry.archived ? "Удалить окончательно" : "Удалить привычку";
      const goal = goalAtDate(entry.goals, selectedDate);
      find(".current-goal-heading").textContent = `Цель на ${displayDate(selectedDate)}`;
      find(".current-goal-summary").textContent = goal ? goalSummaryText(goal, entry.unit) : "На выбранную дату цель не задана";
      find(".execution-heading").textContent = `Факт за ${displayDate(selectedDate)}`;
      const value = entry.values[selectedDate];
      const hasValue = value !== undefined;
      summary.textContent = hasValue ? `${displayValue(value)}${entry.unit ? ` ${entry.unit}` : ""}` : "Значение не внесено";
      valueButton.textContent = hasValue ? "Изменить значение" : "Внести значение";
      valueButton.hidden = entry.archived || !entry.unit || !valueForm.hidden;
      deleteValueButton.hidden = entry.archived || !hasValue;
      find(".execution-hint").hidden = entry.archived || Boolean(entry.unit);
      find(".value-date").textContent = `За ${displayDate(selectedDate)}`;
      refreshGoals(entry);
    }

    function openGoalEditor(goal = null, opener = goalButton) {
      const entry = current();
      if (entry.archived || !entry.unit.trim() || !goalForm.hidden ||
          (goal?.mode === "repeat" && !seriesEditAvailable(goal))) return;
      goalForm.reset();
      editingGoalId = goal?.id ?? null;
      scopeDrafts.clear();
      scopeInitials.clear();
      goalOpener = opener;
      if (goal) {
        goalFields.mode.value = goal.mode;
        if (goal.mode === "repeat") {
          const index = seriesIndex(goal, today());
          const period = seriesPeriod(goal, index);
          if (!period || period.end < today()) goalFields.scope.value = "future";
        }
        const source = goal.mode === "repeat" ? seriesEditTarget(goal).period : goal;
        fillGoalFields(source);
        if (goal.mode === "repeat") scopeInitials.set(goalFields.scope.value, goalDraft());
      }
      clearGoalErrors();
      showError(goalActionError);
      previousScope = goalFields.scope.value;
      initialGoal = goalDraft();
      goalForm.hidden = false;
      refresh();
      goalFields.start.focus();
    }
    goalButton.addEventListener("click", () => openGoalEditor());
    goalForm.addEventListener("input", () => {
      updateGoalForm();
      startCalendar.sync();
      endCalendar.sync();
    });
    goalForm.addEventListener("change", (event) => {
      const original = current().goals.find((goal) => goal.id === editingGoalId);
      if (event.target === goalFields.scope && original?.mode === "repeat") {
        scopeDrafts.set(previousScope, readGoalDraft());
        const period = seriesEditTarget(original).period;
        if (period) {
          const saved = scopeDrafts.get(goalFields.scope.value);
          if (saved) restoreGoalDraft(saved);
          else {
            fillGoalFields(period);
            scopeInitials.set(goalFields.scope.value, goalDraft());
          }
          clearGoalErrors();
          startCalendar.sync();
          endCalendar.sync();
        }
        previousScope = goalFields.scope.value;
      }
      updateGoalForm();
    });
    goalForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const entry = current();
      if (goalForm.hidden || entry.archived || !entry.unit.trim()) return;
      clearGoalErrors();
      const original = entry.goals.find((goal) => goal.id === editingGoalId);
      if (original?.mode === "repeat" && !original.stoppedAt && goalFields.mode.value === "once") {
        const stopped = { ...original, stoppedAt: today() };
        const last = seriesPeriod(stopped, seriesLastIndex(stopped));
        if (!window.confirm(`Прекратить повторение? ${last ? `Последний действующий период: ${displayDate(last.start)}–${displayDate(last.end)}. Полные границы и план сохранятся.` : "Серия ещё не началась: все будущие периоды отменяются."} Все последующие периоды и назначенные изменения отменяются. История и фактические значения сохранятся.`)) return;
        try {
          updateHabit(entry.id, (other) => ({ ...other, goals: other.goals.map((goal) => goal.id === original.id ? stopped : goal) }));
          closeGoalEditor();
        } catch { showError(goalError, "Не удалось сохранить цель"); }
        return;
      }
      const start = parseDate(goalFields.start.value, true);
      if (!start) {
        showError(goalStartError, "Укажите существующую дату", goalFields.start, true);
        goalFields.start.focus();
        return;
      }
      if (goalFields.period.value === "custom") {
        const end = parseDate(goalFields.end.value, true);
        const message = !end ? "Укажите существующую дату" : end < start ? "Конец периода не может быть раньше начала" : "";
        if (message) {
          showError(goalEndError, message, goalFields.end, true);
          goalFields.end.focus();
          return;
        }
      }
      const bounds = goalBounds();
      if (!bounds) {
        showError(goalStartError, "Укажите существующую дату: весь период должен находиться в пределах 0001–9999 годов", goalFields.start, true);
        goalFields.start.focus();
        return;
      }
      const value = parseValue(goalFields.value.value);
      if (value === null || (value === 0 && goalFields.condition.value === "atLeast")) {
        showError(goalValueError, goalFields.condition.value === "atLeast" ? "Введите число больше нуля" : "Введите число не меньше нуля", goalFields.value, true);
        goalFields.value.focus();
        return;
      }
      const days = dayFields.filter((field) => field.checked).map((field) => Number(field.value));
      if (goalFields.kind.value === "daily" && goalFields.schedule.value === "weekdays" && days.length === 0) {
        showError(goalScheduleError, "Выберите хотя бы один день недели", goalFields.schedule, true);
        for (const field of dayFields) field.setAttribute("aria-invalid", "true");
        dayFields[0].focus();
        return;
      }
      let id = editingGoalId;
      if (id === null) {
        do { id = crypto.randomUUID(); } while (entry.goals.some((goal) => goal.id === id));
      }
      let goal = { id, kind: goalFields.kind.value, condition: goalFields.condition.value,
        period: goalFields.period.value, mode: goalFields.mode.value, ...bounds, value };
      if (goal.kind === "daily") goal.schedule = { mode: goalFields.schedule.value,
        days: goalFields.schedule.value === "weekdays" ? days : [] };
      let replacementWarning = "";
      if (original?.mode === "once" && goal.mode === "repeat") {
        if (["kind", "condition", "period", "start", "end", "value"].some((key) => goal[key] !== original[key]) ||
            JSON.stringify(goal.schedule ?? { mode: "everyDay", days: [] }) !== JSON.stringify(original.schedule ?? { mode: "everyDay", days: [] })) {
          showError(goalError, "При включении повторения исходный период должен сохранить границы, план и расписание");
          return;
        }
      }
      if (original?.mode === "repeat") {
        const target = seriesEditTarget(original);
        if (!target.period || (target.changesCurrent && !(goal.start <= today() && goal.end >= today())) ||
            (!target.changesCurrent && goal.start <= today())) {
          showError(goalError, target.changesCurrent ? "Текущий период должен включать сегодня" : "Нет доступного будущего периода для изменения");
          return;
        }
        // Без правок будущей области сохраняем также все более поздние назначения.
        if (unchangedFuture(target, goal)) {
          closeGoalEditor();
          return;
        }
        replacementWarning = futureReplacementWarning(original, goal, target);
        const prefix = seriesPrefix(original, target.index);
        if (prefix.length && goal.start <= prefix.at(-1).stoppedAt) {
          showError(goalError, "Период пересекается с сохраняемой историей серии");
          return;
        }
        const rule = { ...goal, id: `part-${prefix.length}` };
        if (original.stoppedAt) rule.stoppedAt = original.stoppedAt;
        const revisions = [...prefix, rule];
        const { stoppedAt, ...first } = revisions[0];
        goal = { ...first, id: original.id, revisions };
        if (original.stoppedAt) goal.stoppedAt = original.stoppedAt;
      }
      if (entry.goals.some((other) => other.id !== editingGoalId && goalsOverlap(other, goal))) {
        showError(goalError, "Период пересекается с другой целью");
        goalFields.start.focus();
        return;
      }
      try {
        const goals = validateGoals(editingGoalId === null ? [...entry.goals, goal] :
          entry.goals.map((other) => other.id === editingGoalId ? goal : other), entry.unit);
        if (replacementWarning && !window.confirm(replacementWarning)) return;
        updateHabit(entry.id, (other) => ({ ...other, goals }));
        closeGoalEditor();
      } catch {
        showError(goalError, "Не удалось сохранить цель");
      }
    });
    find(".cancel-goal-button").addEventListener("click", () => closeGoalEditor());
    goalForm.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !event.defaultPrevented) { event.preventDefault(); closeGoalEditor(); }
    });

    editButton.addEventListener("click", () => {
      const entry = current();
      initialName = nameField.value = entry.name;
      initialUnit = unitField.value = entry.unit;
      editButton.hidden = true;
      settings.hidden = false;
      editForm.hidden = false;
      showError(itemError, "", nameField);
      nameField.focus();
    });

    editForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const name = nameField.value.trim();
      const nextUnit = unitField.value.trim();
      if (!name) {
        showError(itemError, "Введите название привычки", nameField, true);
        nameField.focus();
        return;
      }
      const entry = current();
      const replace = nextUnit !== entry.unit && (Object.keys(entry.values).length > 0 || entry.goals.length > 0);
      const discardGoal = goalDirty() && (replace || !nextUnit);
      const repeating = entry.goals.some((goal) => goal.mode === "repeat" && !goal.stoppedAt);
      if (replace && !window.confirm(`Изменить единицу „${entry.unit || "не назначена"}“ на „${nextUnit || "не назначена"}“? Прежняя привычка „${entry.name}“, все её цели и вся история сохранятся в архиве.${repeating ? " Повторение прекратится: текущий период сохранит полные границы и план, будущие периоды отменятся. Восстановление не возобновит повторение." : ""} Будет создана новая привычка „${name}“ с новым ID, без целей и результатов.${valueDirty() ? " Несохранённое значение будет отменено." : ""}${discardGoal ? " Несохранённая цель будет отменена." : ""}`)) return;
      if (!replace && discardGoal && !window.confirm("Убрать единицу измерения и отменить несохранённую цель?")) return;
      try {
        if (replace) {
          const replacement = createHabit(name, nextUnit, data);
          // Замена занимает прежнее место, архив сохраняет свойства и историю.
          const habits = data.habits.flatMap((other) => other.id === entry.id ?
            [replacement, { ...entry, archived: true, goals: stopSeries(entry.goals) }] : [other]);
          save({ ...data, habits, usedIds: [...data.usedIds, replacement.id] });
          closeEditor(false);
          closeValueEditor(false);
          closeGoalEditor(false);
          views.get(replacement.id).item.querySelector(".edit-button").focus();
        } else {
          updateHabit(entry.id, (other) => ({ ...other, name, unit: nextUnit }));
          closeEditor();
          if (!nextUnit) {
            closeValueEditor(false);
            closeGoalEditor(false);
          }
        }
      } catch {
        showError(itemError, "Не удалось сохранить привычку", nameField);
      }
    });

    find(".cancel-button").addEventListener("click", () => closeEditor());
    editForm.addEventListener("keydown", (event) => {
      if (event.key === "Escape") { event.preventDefault(); closeEditor(); }
    });

    valueButton.addEventListener("click", () => {
      const entry = current();
      if (entry.archived || !entry.unit) return;
      const value = entry.values[selectedDate];
      initialValue = valueField.value = value === undefined ? "" : displayValue(value);
      valueForm.hidden = false;
      showError(valueError, "", valueField);
      refresh();
      valueField.focus();
    });

    valueForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const entry = current();
      if (entry.archived || !entry.unit) return;
      const value = parseValue(valueField.value);
      if (value === null) {
        showError(valueError, "Введите число не меньше нуля", valueField, true);
        valueField.focus();
        return;
      }
      try {
        updateHabit(entry.id, (other) => ({ ...other, values: { ...other.values, [selectedDate]: value } }));
        closeValueEditor();
      } catch {
        showError(valueError, "Не удалось сохранить значение", valueField);
      }
    });
    find(".cancel-value-button").addEventListener("click", () => closeValueEditor());
    valueForm.addEventListener("keydown", (event) => {
      if (event.key === "Escape") { event.preventDefault(); closeValueEditor(); }
    });

    deleteValueButton.addEventListener("click", () => {
      const entry = current();
      const value = entry.values[selectedDate];
      if (!window.confirm(`Удалить значение привычки „${entry.name}“ за ${displayDate(selectedDate)}: ${displayValue(value)} ${entry.unit}?`)) return;
      try {
        updateHabit(entry.id, (other) => {
          const values = { ...other.values };
          delete values[selectedDate];
          return { ...other, values };
        });
        closeValueEditor();
      } catch {
        showError(valueError, "Не удалось удалить значение");
      }
    });

    archiveButton.addEventListener("click", () => {
      const repeating = current().goals.some((goal) => goal.mode === "repeat" && !goal.stoppedAt);
      if ((dirty() || repeating) && !window.confirm(`Переместить привычку в архив?${repeating ? " Повторение целей прекратится: текущий период сохранит полные границы и план, все будущие периоды отменятся. История и факты сохранятся. Восстановление не возобновит повторение." : ""}${dirty() ? " Несохранённые изменения будут отменены." : ""}`)) return;
      try {
        updateHabit(habit.id, (entry) => ({ ...entry, archived: true, goals: stopSeries(entry.goals) }));
        closeEditor(false);
        closeValueEditor(false);
        closeGoalEditor(false);
        restoreButton.focus();
      } catch {
        showError(itemError, "Не удалось архивировать привычку");
      }
    });

    restoreButton.addEventListener("click", () => {
      try {
        const entry = current();
        save({ ...data, habits: [...data.habits.filter((other) => other.id !== entry.id), { ...entry, archived: false }] });
        showError(itemError);
        editButton.focus();
      } catch {
        showError(itemError, "Не удалось восстановить привычку");
      }
    });

    deleteButton.addEventListener("click", () => {
      const entry = current();
      if (!window.confirm(`Удалить привычку „${entry.name}“? Привычка, все её цели, серии и вся история выполнения будут удалены без возможности восстановления.`)) return;
      const siblings = data.habits.filter((other) => other.archived === entry.archived);
      const position = siblings.findIndex((other) => other.id === entry.id);
      try {
        // Выданные ID остаются после удаления, исключая повторное использование.
        save({ ...data, habits: data.habits.filter((other) => other.id !== entry.id) });
        const next = siblings[position + 1] ?? siblings[position - 1];
        if (next) {
          const nextItem = views.get(next.id).item;
          (entry.archived ? nextItem.querySelector(".delete-button") :
            nextItem.querySelector('.edit-form:not([hidden]) [name="name"]') ?? nextItem.querySelector(".edit-button")).focus();
        } else (addPanel.hidden ? addButton : nameInput).focus();
      } catch {
        showError(itemError, "Не удалось удалить привычку");
      }
    });

    return { item, refresh, valueDirty, closeValueEditor };
  }

  function render() {
    const ids = new Set(data.habits.map((habit) => habit.id));
    for (const [id, view] of views) {
      if (!ids.has(id)) { view.item.remove(); views.delete(id); }
    }
    for (const habit of data.habits) {
      if (!views.has(habit.id)) views.set(habit.id, createView(habit));
      views.get(habit.id).refresh();
    }
    for (const [target, archived, empty] of [
      [list, false, document.querySelector("#empty-message")],
      [archiveList, true, document.querySelector("#archive-empty")],
    ]) {
      const habits = data.habits.filter((habit) => habit.archived === archived);
      // Сохраняем существующие узлы вместе с вводом и фокусом других форм.
      habits.forEach((habit, index) => {
        const node = views.get(habit.id).item;
        if (target.children[index] !== node) target.insertBefore(node, target.children[index] ?? null);
      });
      target.hidden = habits.length === 0;
      empty.hidden = habits.length > 0;
    }
    selectedDateText.textContent = `Результаты за ${displayDate(selectedDate)}`;
  }

  function load() {
    const loaded = storage.load();
    data = loaded;
    showError(loadError);
    render();
  }

  try { load(); }
  catch {
    showError(loadError, "Не удалось загрузить значения");
    showError(formError, "Не удалось сохранить привычку");
    addButton.disabled = true;
  }

  addButton.addEventListener("click", () => {
    addPanel.hidden = false;
    addButton.setAttribute("aria-expanded", "true");
    nameInput.focus();
  });

  function closeAddForm() {
    addPanel.hidden = true;
    addButton.setAttribute("aria-expanded", "false");
    form.reset();
    showError(formError, "", nameInput);
    addButton.focus();
  }
  document.querySelector("#cancel-add-button").addEventListener("click", closeAddForm);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = nameInput.value.trim();
    if (!name) {
      showError(formError, "Введите название привычки", nameInput, true);
      nameInput.focus();
      return;
    }
    try {
      if (!data) load();
      const habit = createHabit(name, unitInput.value.trim(), data);
      save({ ...data, habits: [...data.habits, habit], usedIds: [...data.usedIds, habit.id] });
    } catch {
      showError(formError, "Не удалось сохранить привычку", nameInput);
      return;
    }
    form.reset();
    showError(formError, "", nameInput);
    nameInput.focus();
  });

  // Оба способа выбора используют одну проверку и одно подтверждение потери ввода.
  function applyDate(date) {
    if (!date || !validDate(date) || date > today()) {
      showError(dateError, "Укажите существующую дату не позднее сегодняшней", dateInput, true);
      return false;
    }
    showError(dateError, "", dateInput);
    if (date !== selectedDate) {
      if ([...views.values()].some((view) => view.valueDirty()) &&
          !window.confirm("Сменить дату и отменить несохранённые значения?")) {
        dateInput.value = displayDate(selectedDate);
        renderCalendar();
        return false;
      }
      selectedDate = date;
      for (const view of views.values()) view.closeValueEditor(false);
      if (data) render();
    }
    dateInput.value = displayDate(selectedDate);
    calendarMonthDate = `${selectedDate.slice(0, 7)}-01`;
    renderCalendar();
    return true;
  }

  dateForm.addEventListener("submit", (event) => {
    event.preventDefault();
    applyDate(parseDate(dateInput.value));
  });

  // Календарь меняет только месяц просмотра до выбора конкретного дня.
  function renderCalendar() {
    const [year, month] = calendarMonthDate.split("-").map(Number);
    const firstDay = new Date(0);
    firstDay.setFullYear(year, month - 1, 1);
    calendarMonth.textContent = firstDay.toLocaleDateString("ru-RU", { month: "long", year: "numeric" })
      .replace(/\d+/, String(year).padStart(4, "0"));
    calendarNext.disabled = calendarMonthDate.slice(0, 7) >= today().slice(0, 7);
    calendarPrevious.disabled = year === 1 && month === 1;
    const offset = (firstDay.getDay() + 6) % 7;
    const lastDay = new Date(0);
    lastDay.setFullYear(year, month, 0);
    calendarDays.replaceChildren();
    for (let index = 0; index < offset; index++) {
      const spacer = document.createElement("span");
      spacer.setAttribute("aria-hidden", "true");
      calendarDays.append(spacer);
    }
    for (let day = 1; day <= lastDay.getDate(); day++) {
      const date = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = day;
      button.dataset.date = date;
      button.setAttribute("aria-label", displayDate(date));
      button.setAttribute("aria-pressed", String(date === selectedDate));
      if (date === today()) button.setAttribute("aria-current", "date");
      button.disabled = date > today();
      calendarDays.append(button);
    }
  }

  function closeCalendar() {
    calendarPanel.hidden = true;
    calendarToggle.setAttribute("aria-expanded", "false");
    calendarToggle.focus();
  }

  calendarToggle.addEventListener("click", () => {
    if (!calendarPanel.hidden) { closeCalendar(); return; }
    calendarMonthDate = `${selectedDate.slice(0, 7)}-01`;
    renderCalendar();
    calendarPanel.hidden = false;
    calendarToggle.setAttribute("aria-expanded", "true");
    calendarDays.querySelector('[aria-pressed="true"]').focus();
  });

  function moveCalendarMonth(direction) {
    const [year, month] = calendarMonthDate.split("-").map(Number);
    const next = new Date(0);
    next.setFullYear(year, month - 1 + direction, 1);
    calendarMonthDate = `${String(next.getFullYear()).padStart(4, "0")}-${String(next.getMonth() + 1).padStart(2, "0")}-01`;
    renderCalendar();
    if (calendarNext.disabled && direction > 0) calendarPrevious.focus();
  }
  calendarPrevious.addEventListener("click", () => moveCalendarMonth(-1));
  calendarNext.addEventListener("click", () => moveCalendarMonth(1));
  calendarDays.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-date]");
    if (!button || button.disabled) return;
    applyDate(button.dataset.date);
    closeCalendar();
  });
  calendarPanel.addEventListener("keydown", (event) => {
    if (event.key === "Escape") { event.preventDefault(); closeCalendar(); }
  });
})();
