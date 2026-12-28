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

  function displayValue(value, rounded = false) {
    return value.toLocaleString("ru-RU", rounded ? { useGrouping: false, maximumFractionDigits: 2 } :
      { useGrouping: false, maximumSignificantDigits: 21 });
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

  function periodStartError(start, period) {
    if (validDate(start) && period === "week" && calendarDate(start).getDay() !== 1) {
      return "Выберите понедельник — начало недели";
    }
    return periodBounds(start, period) ? "" : "Весь период должен находиться в пределах 0001–9999 годов";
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
          throw new Error("Некорректная история повторяющейся цели");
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

  // Модель прежняя; проверка общая для чтения, миграции и условной записи.
  function validateData(raw, legacy = false) {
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
    return { version: 1, habits, usedIds };
  }

  class StorageConflict extends Error {
    constructor() {
      super("Данные изменились в другой вкладке. Сохранение остановлено, чтобы не потерять изменения. Ваш ввод сохранён в этой вкладке.");
    }
  }

  const storage = {
    scope: new URL(".", location.href).href,
    key: "habit-tracker.data",
    legacyKey: "habit-tracker.habits",
    db: null,
    opening: null,
    open() {
      if (this.db) return Promise.resolve(this.db);
      if (!this.opening) {
        this.opening = new Promise((resolve, reject) => {
          const request = indexedDB.open(`habit-tracker:${this.scope}`, 1);
          let blocked = false;
          request.onupgradeneeded = () => request.result.createObjectStore("state");
          request.onblocked = () => {
            blocked = true;
            reject(new Error("Открытие хранилища заблокировано. Закройте другие версии приложения и повторите загрузку."));
          };
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            const db = request.result;
            if (blocked) { db.close(); return; }
            db.onversionchange = () => { db.close(); if (this.db === db) this.db = null; };
            db.onclose = () => { if (this.db === db) this.db = null; };
            resolve(db);
          };
        }).then((db) => { this.db = db; this.opening = null; return db; },
          (error) => { this.opening = null; throw error; });
      }
      return this.opening;
    },
    validateRecord(record) {
      if (!record || typeof record.revision !== "string" || !record.revision) {
        throw new Error("Некорректная ревизия данных");
      }
      return { revision: record.revision, data: validateData(record.data) };
    },
    async transaction(mode, action) {
      const db = await this.open();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction("state", mode);
        const store = transaction.objectStore("state");
        let result;
        let failure;
        transaction.oncomplete = () => resolve(result);
        transaction.onabort = () => reject(failure ?? transaction.error ?? new Error("Операция отменена"));
        const request = store.get("data");
        request.onsuccess = () => {
          try {
            const record = request.result === undefined ? null : this.validateRecord(request.result);
            result = action(record, store);
          } catch (error) {
            failure = error;
            transaction.abort();
          }
        };
      });
    },
    read() { return this.transaction("readonly", (record) => record); },
    readLegacy() {
      const stored = localStorage.getItem(this.key);
      const legacy = stored === null;
      const legacyStored = legacy ? localStorage.getItem(this.legacyKey) : null;
      const exists = stored !== null || legacyStored !== null;
      return {
        exists,
        fingerprint: JSON.stringify([stored, legacyStored]),
        data: validateData(JSON.parse(legacy ? legacyStored ?? "[]" : stored), legacy),
      };
    },
    initialize(data) {
      const candidate = { revision: crypto.randomUUID(), data: validateData(data) };
      return this.transaction("readwrite", (record, store) => {
        if (record) return { record, created: false };
        store.put(candidate, "data");
        return { record: candidate, created: true };
      });
    },
    async load() {
      const record = await this.read();
      if (record) return { record };
      const source = this.readLegacy();
      if (source.exists) return { source };
      return this.initialize(source.data);
    },
    save(data, revision) {
      const candidate = { revision: crypto.randomUUID(), data: validateData(data) };
      return this.transaction("readwrite", (record, store) => {
        if (!record || record.revision !== revision) throw new StorageConflict();
        store.put(candidate, "data");
        return candidate;
      });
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
  const archiveToggle = document.querySelector("#archive-toggle");
  const archivePanel = document.querySelector("#archive-panel");
  const template = document.querySelector("#habit-template");
  const views = new Map();
  let data = null;
  let revision = null;
  let phase = "loading";
  let migrationSource = null;
  let loadPending = false;
  const migrationPanel = document.querySelector("#migration-panel");
  const migrationSummary = document.querySelector("#migration-summary");
  const migrationError = document.querySelector("#migration-error");
  const retryLoadButton = document.querySelector("#retry-load");
  const migrationButtons = [...migrationPanel.querySelectorAll("button")];
  let selectedDate = today();
  let calendarMonthDate = `${selectedDate.slice(0, 7)}-01`;
  let nextFieldId = 0;
  dateInput.value = displayDate(selectedDate);

  function setArchiveOpen(open) {
    archivePanel.hidden = !open;
    archiveToggle.setAttribute("aria-expanded", String(open));
  }

  archiveToggle.addEventListener("click", () => setArchiveOpen(archivePanel.hidden));

  function showError(element, message = "", input = null, invalid = false) {
    element.textContent = message;
    element.hidden = !message;
    if (input) {
      if (invalid) input.setAttribute("aria-invalid", "true");
      else input.removeAttribute("aria-invalid");
    }
  }

  function canWrite() { return phase === "ready"; }

  const syncNotices = [document.querySelector(".sync-notice")];
  for (const dialog of document.querySelectorAll("dialog")) {
    const notice = syncNotices[0].cloneNode(true);
    dialog.querySelector(".dialog-header").after(notice);
    syncNotices.push(notice);
  }
  let refreshing = false;
  let checking = false;
  let checkPending = false;
  let changesChannel = null;
  const retainedEntries = document.querySelector("#retained-entries");
  const retainedDrafts = new Map();
  const analysisNames = new Map();

  function showSyncNotice(message = "") {
    for (const notice of syncNotices) {
      notice.hidden = phase !== "stale";
      notice.querySelector(".sync-message").textContent = phase === "stale" ? new StorageConflict().message : "";
      notice.querySelector("button").disabled = refreshing;
      showError(notice.querySelector(".sync-error"), message);
    }
  }

  function markStale() {
    phase = "stale";
    showSyncNotice();
  }

  // Уведомления — только повод перечитать ревизию. Старое сообщение не снимает
  // известный конфликт, а потерянное не отменяет проверку внутри записи.
  async function checkExternalChanges() {
    checkPending = true;
    if (checking || refreshing || !["ready", "stale"].includes(phase)) return;
    checking = true;
    try {
      while (checkPending && ["ready", "stale"].includes(phase) && !refreshing) {
        checkPending = false;
        const checkedRevision = revision;
        const record = await storage.read();
        if (!["ready", "stale"].includes(phase) || revision !== checkedRevision || refreshing) {
          checkPending = true;
          break;
        }
        if (!record || record.revision !== revision) markStale();
      }
    } catch {
      if (["ready", "stale"].includes(phase)) {
        markStale();
        showSyncNotice("Не удалось проверить актуальность данных. Повторите загрузку.");
      }
    } finally {
      checking = false;
      if (checkPending && !refreshing && ["ready", "stale"].includes(phase)) queueMicrotask(checkExternalChanges);
    }
  }
  try {
    changesChannel = new BroadcastChannel(`habit-tracker.changes:${storage.scope}`);
    changesChannel.addEventListener("message", (event) => {
      if (event.data?.scope === storage.scope) void checkExternalChanges();
    });
  } catch { /* Проверка при записи и возврате к вкладке не зависит от канала. */ }
  window.addEventListener("focus", () => { if (data) void checkExternalChanges(); });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && data) void checkExternalChanges();
  });

  function prepareRetainedDraft(snapshot, reason) {
    const key = JSON.stringify(snapshot);
    if (retainedDrafts.has(key)) return null;
    const entry = document.createElement("section");
    entry.className = "retained-entry mt-4 border-0 border-t border-solid border-outline-variant pt-4 [&_h3]:m-0 [&_h3]:mb-4 [&_h3]:text-title [&_h3]:wrap-anywhere";
    addText(entry, `${snapshot.name} · ${snapshot.unit || "Единица не назначена"}`, "", "h3");
    addText(entry, reason, "hint");
    for (const [caption, value] of snapshot.fields) {
      const label = document.createElement("label");
      label.className = "block mb-2 text-label";
      label.textContent = caption;
      const field = document.createElement("textarea");
      field.className = "mb-4 block min-h-12 w-full min-w-0 resize-y rounded-control border border-solid border-outline bg-surface-container-high px-4 py-2 font-sans text-body text-on-surface focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2";
      field.id = `retained-${++nextFieldId}`;
      label.htmlFor = field.id;
      field.readOnly = true;
      field.rows = 2;
      field.value = value;
      entry.append(label, field);
    }
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "secondary min-h-12 px-4 py-2 text-body min-w-11 max-w-full shrink-0 whitespace-normal wrap-anywhere rounded-control border-0 font-sans font-semibold cursor-pointer focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2 disabled:bg-surface-container-high disabled:text-on-surface-variant disabled:opacity-100 disabled:cursor-default bg-secondary-container text-on-secondary-container hover:enabled:bg-primary-container hover:enabled:text-on-primary-container active:enabled:bg-surface-container-high active:enabled:text-on-surface";
    remove.textContent = "Убрать черновик";
    remove.addEventListener("click", () => {
      if (!window.confirm("Убрать этот несохранённый ввод? Восстановить его будет нельзя.")) return;
      const next = entry.nextElementSibling ?? entry.previousElementSibling;
      retainedDrafts.delete(key);
      entry.remove();
      document.querySelector("#retained-drafts").hidden = !retainedDrafts.size;
      (next?.querySelector("button") ?? document.querySelector("#add-habit-button")).focus();
    });
    entry.append(remove);
    return { key, entry };
  }

  async function refreshData() {
    if (phase !== "stale" || refreshing) return;
    refreshing = true;
    showSyncNotice();
    const focused = document.activeElement;
    try {
      const record = await storage.read();
      if (!record) throw new Error("Нет сохранённого набора");
      // Равные записи сохраняют и ссылку: кэши представлений не должны заново
      // строить календарь/поиск периода и уничтожать неприменённый ввод.
      record.data.habits = record.data.habits.map((habit) => {
        const previous = data.habits.find((entry) => entry.id === habit.id);
        return JSON.stringify(previous) === JSON.stringify(habit) ? previous : habit;
      });
      const replacements = [];
      const snapshots = [];
      for (const oldHabit of data.habits) {
        const next = record.data.habits.find((entry) => entry.id === oldHabit.id);
        if (JSON.stringify(next) === JSON.stringify(oldHabit)) continue;
        const view = views.get(oldHabit.id);
        const snapshot = view.snapshot();
        if (snapshot.fields.length) {
          const prepared = prepareRetainedDraft(snapshot, !next ? "Привычка больше не существует." :
            next.archived !== oldHabit.archived ? "Изменился архивный статус привычки." : "Данные привычки изменились.");
          if (prepared) snapshots.push(prepared);
        }
        replacements.push({ id: oldHabit.id, view, next: next ? createView(next) : null });
      }
      // Все чтения, проверка и подготовка копируемого ввода завершены до удаления узлов.
      for (const { key, entry } of snapshots) {
        retainedDrafts.set(key, entry);
        retainedEntries.append(entry);
      }
      document.querySelector("#retained-drafts").hidden = !retainedDrafts.size;
      let closedDialog = false;
      for (const { id, view, next } of replacements) {
        closedDialog = view.dispose() || closedDialog;
        view.item.remove();
        if (next) views.set(id, next); else views.delete(id);
      }
      for (const habit of data.habits) analysisNames.set(habit.id, habit.name);
      data = record.data;
      revision = record.revision;
      phase = "ready";
      showError(loadError);
      render();
      const choice = analysisDialog.open && focused?.name === "habits" ?
        [...analysisChoices.querySelectorAll("input")].find((input) => input.value === focused.value) : null;
      if (choice) choice.focus({ preventScroll: true });
      else if (closedDialog || !focused?.isConnected) {
        (analysisDialog.open ? document.querySelector("#close-analysis") :
          goalsDialog.open ? document.querySelector("#close-goals-dialog") :
            snapshots.length ? document.querySelector("#retained-heading") : addButton).focus();
      } else if (!focused.closest(".sync-notice")) focused.focus({ preventScroll: true });
      else (analysisDialog.open ? document.querySelector("#close-analysis") :
        goalsDialog.open ? document.querySelector("#close-goals-dialog") :
          snapshots.length ? document.querySelector("#retained-heading") : addButton).focus();
    } catch {
      phase = "stale";
      showSyncNotice("Не удалось загрузить актуальные данные");
      return;
    } finally {
      refreshing = false;
      for (const notice of syncNotices) notice.querySelector("button").disabled = false;
    }
    showSyncNotice();
    void checkExternalChanges();
  }
  for (const notice of syncNotices) notice.querySelector("button").addEventListener("click", refreshData);

  function saveMessage(error, fallback) {
    return error instanceof StorageConflict ? error.message : fallback;
  }

  // На время транзакции сохраняем исходные состояния полей и кнопок.
  // Escape и повторная отправка не должны закрыть/очистить отправленный ввод.
  for (const type of ["click", "submit", "keydown", "input", "change"]) {
    document.addEventListener(type, (event) => {
      if (phase !== "saving") return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
  }

  async function save(nextData) {
    if (phase === "stale") throw new StorageConflict();
    if (!canWrite()) throw new Error("Сохранение пока недоступно");
    phase = "saving";
    const focused = document.activeElement;
    const controls = [...document.querySelectorAll("button, input, select, textarea")]
      .map((element) => [element, element.disabled]);
    for (const [element] of controls) element.disabled = true;
    try {
      const record = await storage.save(nextData, revision);
      data = record.data;
      revision = record.revision;
      phase = "ready";
      try { changesChannel?.postMessage({ scope: storage.scope, revision }); } catch { /* Signal only. */ }
    } catch (error) {
      phase = error instanceof StorageConflict ? "stale" : "ready";
      if (phase === "stale") showSyncNotice();
      throw error;
    } finally {
      for (const [element, disabled] of controls) element.disabled = disabled;
      if (focused?.isConnected) focused.focus({ preventScroll: true });
      if (checkPending) void checkExternalChanges();
    }
    render();
  }

  async function updateHabit(id, transform) {
    await save({ ...data, habits: data.habits.map((habit) => habit.id === id ? transform(habit) : habit) });
  }

  function createGoalCalendar(container, input, id, onSelect, isWeek = () => false) {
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
      days.classList.toggle("week-picker", isWeek());
      panel.querySelector(".calendar-weekdays").hidden = isWeek();
      if (isWeek()) {
        const cursor = calendarDate(monthDate);
        cursor.setDate(cursor.getDate() - (cursor.getDay() + 6) % 7);
        while (cursor <= last) {
          const key = dateKey(cursor);
          const bounds = periodBounds(key, "week");
          const button = document.createElement("button");
          button.type = "button";
          button.className = "calendar-day max-w-full whitespace-normal wrap-anywhere cursor-pointer min-h-11 min-w-11 rounded-medium border-0 bg-surface-container p-2 font-sans text-body text-on-surface hover:enabled:bg-secondary-container active:enabled:bg-primary-container focus-visible:outline-2 focus-visible:outline-primary focus-visible:-outline-offset-2 aria-[current=date]:ring-1 aria-[current=date]:ring-inset aria-[current=date]:ring-primary aria-pressed:bg-primary aria-pressed:text-on-primary aria-pressed:hover:enabled:bg-primary-hover aria-pressed:active:enabled:bg-primary-pressed disabled:bg-surface-container-high disabled:text-on-surface-variant disabled:aria-pressed:bg-surface-container-high disabled:aria-pressed:text-on-surface-variant disabled:opacity-100 disabled:cursor-default";
          button.disabled = !bounds;
          button.dataset.date = key;
          button.textContent = bounds ? `${displayDate(bounds.start)}–${displayDate(bounds.end)}` :
            "Полная неделя выходит за пределы 0001–9999 годов";
          button.setAttribute("aria-pressed", String(Boolean(bounds && bounds.start === selected)));
          days.append(button);
          cursor.setDate(cursor.getDate() + 7);
        }
        return;
      }
      for (let index = 0; index < (first.getDay() + 6) % 7; index++) {
        const spacer = document.createElement("span");
        spacer.setAttribute("aria-hidden", "true");
        spacer.className = "hidden @[308px]/goal:block";
        days.append(spacer);
      }
      for (let day = 1; day <= last.getDate(); day++) {
        const date = `${monthDate.slice(0, 8)}${String(day).padStart(2, "0")}`;
        const button = document.createElement("button");
        button.type = "button";
        button.className = "calendar-day max-w-full whitespace-normal wrap-anywhere cursor-pointer min-h-11 min-w-11 rounded-medium border-0 bg-surface-container p-0 font-sans text-body text-on-surface hover:enabled:bg-secondary-container active:enabled:bg-primary-container focus-visible:outline-2 focus-visible:outline-primary focus-visible:-outline-offset-2 aria-[current=date]:ring-1 aria-[current=date]:ring-inset aria-[current=date]:ring-primary aria-pressed:bg-primary aria-pressed:text-on-primary aria-pressed:hover:enabled:bg-primary-hover aria-pressed:active:enabled:bg-primary-pressed disabled:bg-surface-container-high disabled:text-on-surface-variant disabled:aria-pressed:bg-surface-container-high disabled:aria-pressed:text-on-surface-variant disabled:opacity-100 disabled:cursor-default";
        const weekday = document.createElement("span");
        weekday.className = "block text-label font-normal @[308px]/goal:hidden";
        weekday.setAttribute("aria-hidden", "true");
        weekday.textContent = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"][(first.getDay() + day - 1 + 6) % 7];
        const dayNumber = document.createElement("span");
        dayNumber.className = "block";
        dayNumber.textContent = day;
        button.append(weekday, dayNumber);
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

  const goalsDialog = document.querySelector("#goals-dialog");
  let dialogOwner = null;
  document.querySelector("#close-goals-dialog").addEventListener("click", () => dialogOwner?.close());
  goalsDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    dialogOwner?.escape();
  });
  function closeVisibleGoalCalendar(root) {
    const panel = root.querySelector(".calendar-panel:not([hidden])");
    if (!panel) return false;
    root.querySelector(`[aria-controls="${panel.id}"]`)?.click();
    return true;
  }
  goalsDialog.addEventListener("keydown", (event) => {
    if (event.key === "Tab") {
      const fields = [...goalsDialog.querySelectorAll('button, input, select, [tabindex]:not([tabindex="-1"])')]
        .filter((field) => !field.disabled && field.getClientRects().length);
      const first = fields[0];
      const last = fields.at(-1);
      if ((!event.shiftKey && document.activeElement === last) ||
          (event.shiftKey && document.activeElement === first)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }
    if (event.key === "Escape" && !event.defaultPrevented) {
      event.preventDefault();
      if (!closeVisibleGoalCalendar(goalsDialog)) dialogOwner?.escape();
    }
  });

  // Чистые расчёты общие для карточки, отчёта и дневных подробностей.
  const calculationError = "Значения слишком велики для расчёта";
  function finite(value) {
    if (!Number.isFinite(value)) throw new Error(calculationError);
    return value;
  }
  function numberText(value) { return displayValue(finite(value), true); }
  function signedText(value) { return `${value > 0 ? "+" : ""}${numberText(value)}`; }
  function ratioText(value, denominator) {
    return denominator > 0 ? `${numberText(finite(value / denominator * 100))}%` : null;
  }
  function addRatio(root, value, denominator, label, detail = "") {
    const ratio = ratioText(value, denominator);
    if (ratio === null) return;
    const text = `${label}: ${detail}${ratio}`;
    addText(root, text);
    const progress = document.createElement("progress");
    progress.className = "result-progress mt-2 mb-4 block h-3 w-full appearance-none overflow-hidden rounded-control border-0 bg-outline-variant text-primary accent-primary [&::-webkit-progress-bar]:rounded-control [&::-webkit-progress-bar]:bg-outline-variant [&::-webkit-progress-value]:rounded-control [&::-webkit-progress-value]:bg-primary [&::-moz-progress-bar]:rounded-control [&::-moz-progress-bar]:bg-primary";
    progress.max = 100;
    progress.value = Math.max(0, Math.min(100, finite(value / denominator * 100)));
    progress.setAttribute("aria-label", text);
    progress.setAttribute("aria-valuetext", text);
    root.append(progress);
  }
  function atLeast(value, target) {
    return value >= target || target - value <= Number.EPSILON * 8 * Math.max(Math.abs(value), Math.abs(target));
  }
  function inNorm(goal, value) {
    return goal.condition === "atLeast" ? atLeast(value, goal.value) : atLeast(goal.value, value);
  }
  function scheduled(goal, date) {
    return goal.schedule?.mode !== "weekdays" || goal.schedule.days.includes((calendarDate(date).getDay() + 6) % 7 + 1);
  }
  function plannedDays(goal, start, end) {
    if (end < start) return 0;
    const length = calendarDaysBetween(start, end) + 1;
    if (goal.schedule?.mode !== "weekdays") return length;
    const first = (calendarDate(start).getDay() + 6) % 7;
    return Math.floor(length / 7) * goal.schedule.days.length +
      Array.from({ length: length % 7 }, (_, index) => (first + index) % 7 + 1)
        .filter((day) => goal.schedule.days.includes(day)).length;
  }
  function factEntries(habit, start, end) {
    return Object.entries(habit.values).filter(([date]) => date >= start && date <= end && date <= today());
  }
  function facts(habit, start, end) {
    const entries = factEntries(habit, start, end);
    return { entries, sum: entries.reduce((sum, [, value]) => finite(sum + value), 0), count: entries.length };
  }
  function totalResult(habit, goal) {
    const end = goal.end < today() ? goal.end : today();
    const result = facts(habit, goal.start, end);
    const elapsed = goal.start > end ? 0 : calendarDaysBetween(goal.start, end) + 1;
    const future = calendarDaysBetween(goal.start, goal.end) + 1 - elapsed;
    const missing = elapsed - result.count;
    let status;
    if (!elapsed) status = "Период ещё не начался";
    else if (goal.condition === "atLeast") {
      status = atLeast(result.sum, goal.value) ? "Цель достигнута" : missing ? "Недостаточно данных для итога" :
        future || goal.end >= today() ? "Период не завершён" : "Цель не достигнута";
    } else {
      status = !atLeast(goal.value, result.sum) ? "Лимит превышен" :
        !future && goal.end < today() && !missing ? "В пределах лимита" : "Пока в пределах лимита по внесённым данным";
    }
    return { ...result, elapsed, future, missing, status };
  }
  function dailyResult(habit, goal, start, end) {
    const y = plannedDays(goal, start, end);
    const entries = factEntries(habit, start, end).filter(([date]) => scheduled(goal, date));
    const k = entries.filter(([, value]) => inNorm(goal, value)).length;
    const x = entries.length;
    const m = x - k;
    return { y, x, k, m, status: !y ? "В выбранном периоде нет запланированных дней" : m ? `Есть нарушения: ${m}` :
      x === y ? "Все запланированные дни выбранного диапазона в норме" : "По заполненным дням нарушений нет; итог неполный" };
  }
  function addText(root, text, className = "", tag = "p") {
    const node = document.createElement(tag);
    node.textContent = text;
    if (className) node.className = className === "secondary" ? "secondary min-h-12 px-4 py-2 text-body min-w-11 max-w-full shrink-0 whitespace-normal wrap-anywhere rounded-control border-0 font-sans font-semibold cursor-pointer focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2 disabled:bg-surface-container-high disabled:text-on-surface-variant disabled:opacity-100 disabled:cursor-default bg-secondary-container text-on-secondary-container hover:enabled:bg-primary-container hover:enabled:text-on-primary-container active:enabled:bg-surface-container-high active:enabled:text-on-surface" : className === "error" ? "error m-0 mt-4 text-label font-normal text-error wrap-anywhere" : className === "summary-label" ? "summary-label text-label font-normal text-on-surface-variant" : className === "hint" ? "hint my-4 text-label font-normal text-on-surface-variant wrap-anywhere" : className;
    root.append(node);
    return node;
  }
  function dailyLines(root, habit, goal, date) {
    if (!scheduled(goal, date)) { addText(root, "Не запланировано"); return; }
    const value = habit.values[date];
    if (value === undefined) { addText(root, "Значение не внесено"); return; }
    addText(root, `Отклонение: ${signedText(finite(value - goal.value))} ${habit.unit}`);
    addRatio(root, value, goal.value, goal.condition === "atLeast" ? `Выполнение нормы за ${displayDate(date)}` : "Использовано дневного лимита",
      `${numberText(value)} из ${numberText(goal.value)} ${habit.unit} — `);
    addText(root, inNorm(goal, value) ? goal.condition === "atLeast" ? "В норме" : "В пределах лимита" :
      goal.condition === "atLeast" ? "Норма не выполнена" : "Лимит превышен");
  }
  function renderIndicator(root, habit, goal) {
    root.replaceChildren();
    if (!goal) return;
    try {
      if (goal.kind === "daily") {
        // Карточка компактна: дневной процент и статус, отклонение — в анализе.
        const content = document.createElement("div");
        dailyLines(content, habit, goal, selectedDate);
        for (const node of [...content.children]) if (!node.textContent.startsWith("Отклонение:")) root.append(node);
      } else {
        const result = totalResult(habit, goal);
        addRatio(root, result.sum, goal.value, goal.condition === "atLeast" ? "Выполнение плана" : "Использовано лимита");
        addText(root, `За полный период ${displayDate(goal.start)}–${displayDate(goal.end)}: ${result.status}`);
      }
    } catch { root.replaceChildren(); addText(root, calculationError, "error"); }
  }

  const analysisDialog = document.querySelector("#analysis-dialog");
  const analysisForm = document.querySelector("#analysis-form");
  const analysisChoices = document.querySelector("#analysis-choices");
  const analysisResults = document.querySelector("#analysis-results");
  const analysisError = document.querySelector("#analysis-error");
  const analysisBounds = document.querySelector("#analysis-bounds");
  let analysisOpener = null;
  let appliedAnalysis = { mode: "actual", period: "custom", start: `${today().slice(0, 7)}-01`, end: today(),
    month: String(Number(today().slice(5, 7))), quarter: String(Math.floor((Number(today().slice(5, 7)) - 1) / 3) * 3 + 1), year: today().slice(0, 4), ids: [] };
  // Переиспользуем поля прямого выбора периода редактора, границы и календарь.
  const periodHost = document.querySelector("#analysis-period");
  const goalMarkup = template.content;
  for (const selector of ['select[name="period"]', ".goal-start", ".goal-end", ".goal-month-choice", ".goal-quarter-choice", ".goal-year-choice"]) {
    const source = goalMarkup.querySelector(selector);
    const node = (selector.startsWith("select") ? source.closest(".goal-field") : source).cloneNode(true);
    node.querySelectorAll(".error").forEach((error) => error.remove());
    const input = node.querySelector("input, select");
    input.id = `analysis-${input.name}`;
    input.setAttribute("aria-describedby", "analysis-error analysis-bounds");
    const label = node.querySelector("label");
    label.htmlFor = input.id;
    periodHost.append(node);
  }
  const analysisFields = analysisForm.elements;
  const monthNames = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
  monthNames.forEach((name, index) => analysisFields.month.add(new Option(name, String(index + 1))));
  const analysisStartCalendar = createGoalCalendar(periodHost.querySelector(".goal-start"), analysisFields.start,
    "analysis-start-calendar", updateAnalysisPeriod, () => analysisFields.period.value === "week");
  const analysisEndCalendar = createGoalCalendar(periodHost.querySelector(".goal-end"), analysisFields.end,
    "analysis-end-calendar", updateAnalysisPeriod);
  function analysisDraft() {
    return Object.fromEntries(["mode", "period", "start", "end", "month", "quarter", "year"].map((name) => [name, analysisFields[name].value]));
  }
  function analysisRange() {
    const period = analysisFields.period.value;
    let start;
    if (["month", "quarter", "year"].includes(period)) {
      const year = analysisFields.year.value.trim();
      const month = period === "month" ? analysisFields.month.value : period === "quarter" ? analysisFields.quarter.value : "1";
      start = `${year}-${month.padStart(2, "0")}-01`;
      if (!validDate(start)) return null;
    } else start = parseDate(analysisFields.start.value, true);
    if (!start) return null;
    if (period !== "custom" && periodStartError(start, period)) return null;
    const full = period === "custom" ? { start, end: parseDate(analysisFields.end.value, true) } : periodBounds(start, period);
    if (!full?.end || full.start > full.end) return null;
    const end = analysisFields.mode.value === "actual" && period !== "custom" && full.start <= today() && full.end > today() ? today() : full.end;
    return { start: full.start, end, fullEnd: full.end };
  }
  function updateAnalysisPeriod() {
    const period = analysisFields.period.value;
    const custom = period === "custom";
    for (const [selector, visible] of [[".goal-start", !["month", "quarter", "year"].includes(period)],
      [".goal-end", custom], [".goal-month-choice", period === "month"], [".goal-quarter-choice", period === "quarter"],
      [".goal-year-choice", ["month", "quarter", "year"].includes(period)]]) periodHost.querySelector(selector).hidden = !visible;
    periodHost.querySelector(".goal-start-label").textContent = custom ? "С" : period === "week" ? "Начало недели, понедельник" : "Дата";
    periodHost.querySelector(".goal-end-label").textContent = "По";
    if (periodHost.querySelector(".goal-start").hidden) analysisStartCalendar.close();
    if (!custom) analysisEndCalendar.close();
    const range = analysisRange();
    analysisBounds.textContent = range ? `Полные границы: ${displayDate(range.start)}–${displayDate(range.fullEnd)}. Применяемые: ${displayDate(range.start)}–${displayDate(range.end)}${range.end !== range.fullEnd ? ` (${goalPeriods[period]} по сегодня)` : ""}` : "Укажите существующие границы периода";
  }
  analysisForm.addEventListener("input", () => { updateAnalysisPeriod(); analysisStartCalendar.sync(); analysisEndCalendar.sync(); });
  analysisForm.addEventListener("change", updateAnalysisPeriod);
  function choiceIds() { return [...analysisChoices.querySelectorAll("input:checked")].map((input) => input.value); }
  function setChoices(ids) {
    analysisChoices.replaceChildren();
    for (const id of ids.filter((id) => !data.habits.some((habit) => habit.id === id))) {
      const label = document.createElement("label");
      const input = document.createElement("input");
      label.className = "grid grid-cols-[24px_minmax(0,1fr)] min-h-11 min-w-0 items-center gap-4 m-0 cursor-pointer text-body wrap-anywhere";
      input.className = "m-0 h-6 min-h-6 w-6 min-w-6 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2";
      input.type = "checkbox"; input.name = "habits"; input.value = id; input.checked = true;
      label.append(input, document.createTextNode(`${analysisNames.get(id) ?? "Выбранная привычка"} · Больше не существует`));
      analysisChoices.append(label);
    }
    if (!data?.habits.length) { addText(analysisChoices, "Нет привычек для анализа"); return; }
    for (const archived of [false, true]) {
      addText(analysisChoices, archived ? "Архивные" : "Активные", "summary-label");
      const habits = data.habits.filter((habit) => habit.archived === archived);
      if (!habits.length && !archived) addText(analysisChoices, "Нет активных привычек");
      for (const habit of habits) {
        const label = document.createElement("label");
        const input = document.createElement("input");
        label.className = "grid grid-cols-[24px_minmax(0,1fr)] min-h-11 min-w-0 items-center gap-4 m-0 cursor-pointer text-body wrap-anywhere";
        input.className = "m-0 h-6 min-h-6 w-6 min-w-6 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2";
        input.type = "checkbox"; input.name = "habits"; input.value = habit.id; input.checked = ids.includes(habit.id);
        input.setAttribute("aria-describedby", "analysis-error");
        label.append(input, document.createTextNode(`${habit.name} · ${habit.unit || "Единица не назначена"}`));
        analysisChoices.append(label);
      }
    }
  }
  for (const [selector, includeArchive] of [["#analysis-active", false], ["#analysis-all", true]]) {
    document.querySelector(selector).addEventListener("click", () => {
      const ids = data?.habits.filter((habit) => includeArchive || !habit.archived).map((habit) => habit.id) ?? [];
      for (const input of analysisChoices.querySelectorAll("input")) input.checked = ids.includes(input.value);
    });
  }
  function openAnalysis(opener, ids) {
    if (!data) return;
    analysisOpener = opener;
    for (const [key, value] of Object.entries(appliedAnalysis)) if (key !== "ids" && analysisFields[key])
      analysisFields[key].value = ["start", "end"].includes(key) ? displayDate(value) : value;
    // Для календарного периода сохранённые поля прямого выбора остаются исходными.
    setChoices(ids);
    appliedAnalysis = { ...appliedAnalysis, ids };
    showError(analysisError);
    updateAnalysisPeriod();
    renderAnalysis();
    analysisDialog.showModal();
    document.querySelector("#close-analysis").focus();
  }
  document.querySelector("#analysis-button").addEventListener("click", (event) =>
    openAnalysis(event.currentTarget, data?.habits.filter((habit) => !habit.archived).map((habit) => habit.id) ?? []));
  function closeAnalysis() {
    analysisStartCalendar.close(); analysisEndCalendar.close();
    analysisDialog.close();
    (analysisOpener?.isConnected ? analysisOpener : document.querySelector("#analysis-button")).focus();
  }
  document.querySelector("#close-analysis").addEventListener("click", closeAnalysis);
  analysisDialog.addEventListener("cancel", (event) => { event.preventDefault(); closeAnalysis(); });
  analysisDialog.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      if (!closeVisibleGoalCalendar(analysisDialog)) closeAnalysis();
    }
    if (event.key === "Tab") {
      const fields = [...analysisDialog.querySelectorAll("button, input, select, summary")].filter((field) => !field.disabled && field.getClientRects().length);
      if ((!event.shiftKey && document.activeElement === fields.at(-1)) || (event.shiftKey && document.activeElement === fields[0])) {
        event.preventDefault(); (event.shiftKey ? fields.at(-1) : fields[0]).focus();
      }
    }
  });
  analysisForm.addEventListener("submit", (event) => {
    event.preventDefault();
    for (const input of periodHost.querySelectorAll("input, select")) input.removeAttribute("aria-invalid");
    const range = analysisRange();
    const ids = choiceIds();
    if (!ids.length) {
      showError(analysisError, "Выберите хотя бы одну привычку");
      (analysisChoices.querySelector("input") ?? document.querySelector("#analysis-all")).focus(); return;
    }
    if (!range) {
      const start = parseDate(analysisFields.start.value, true);
      const startError = start && analysisFields.period.value === "week" ? periodStartError(start, "week") : "";
      const input = periodHost.querySelector(".goal-start").hidden ? analysisFields.year :
        !start || startError ? analysisFields.start : analysisFields.end;
      showError(analysisError, startError || "Укажите существующие даты; конец периода не может быть раньше начала", input, true);
      input.focus(); return;
    }
    if (analysisFields.mode.value === "actual" && range.end > today()) {
      showError(analysisError, "Для режима „План / факт“ конец периода не может быть позже сегодня", analysisFields.period, true);
      analysisFields.period.focus(); return;
    }
    appliedAnalysis = { ...analysisDraft(), ...range, ids };
    showError(analysisError);
    renderAnalysis();
  });
  function* intersectingGoals(habit, start, end) {
    for (const source of habit.goals) {
      if (source.mode === "once") { if (source.start <= end && source.end >= start) yield { ...source, repeating: false }; }
      else {
        let index = Math.max(0, seriesIndex(source, start));
        let goal;
        while ((goal = seriesPeriod(source, index++)) && goal.start <= end) {
          if (goal.end >= start) yield { ...goal, repeating: true, stoppedAt: source.stoppedAt };
        }
      }
    }
  }
  function addTotalResult(root, habit, goal) {
    const result = totalResult(habit, goal);
    addText(root, `Результат полного периода ${displayDate(goal.start)}–${displayDate(goal.end)}: факт ${numberText(result.sum)} из ${numberText(goal.value)} ${habit.unit}`);
    addText(root, result.status);
    addText(root, `Заполнено ${result.count} из ${result.elapsed} дней по сегодня; без записи: ${result.missing}; будущих дней: ${result.future}`);
    if (goal.condition === "atMost" && (result.future || goal.end >= today())) addText(root, "Период не завершён", "hint");
    if (goal.condition === "atMost" && result.missing) addText(root, "Недостаточно данных для итога", "hint");
  }
  function addDays(root, habit, goal, start, end, previousDetails) {
    const details = document.createElement("details");
    details.dataset.key = goal ? `${habit.id}:${goal.id}:${goal.start}` : `${habit.id}:no-plan:${start}:${end}`;
    const previous = previousDetails.get(details.dataset.key);
    details.open = previous !== undefined;
    addText(details, "По дням", "", "summary"); root.append(details);
    const body = document.createElement("div"); details.append(body);
    let cursor = start;
    function page(limit = 31) {
      let count = 0;
      while (cursor <= end && count++ < limit) {
        const date = cursor;
        const next = calendarDate(date); next.setDate(next.getDate() + 1); cursor = dateKey(next);
        const row = document.createElement("div"); row.className = "analysis-day border-0 border-b border-solid border-outline-variant py-4"; body.append(row);
        try {
          addText(row, displayDate(date));
          const value = habit.values[date];
          if (value !== undefined) addText(row, `Факт: ${numberText(value)} ${habit.unit}`);
          else if (goal?.kind !== "daily") addText(row, "Значение не внесено");
          if (!goal) {
            addText(row, "На эту дату план не задан");
          } else if (goal.kind === "daily") {
            addText(row, `Норма: ${goalConditions[goal.condition]} ${numberText(goal.value)} ${habit.unit}`);
            dailyLines(row, habit, goal, date);
          } else {
            const guide = finite(goal.value / (calendarDaysBetween(goal.start, goal.end) + 1));
            addText(row, `Расчётный ориентир: ${numberText(guide)} ${habit.unit}. Равномерный ориентир для сравнения. Ежедневная норма не установлена`);
            if (value !== undefined) {
              addText(row, `Отклонение от ориентира: ${signedText(finite(value - guide))} ${habit.unit}`);
              addRatio(row, value, guide, "Факт к ориентиру");
            }
          }
        } catch { addText(row, calculationError, "error"); }
      }
      if (cursor <= end) {
        const button = addText(body, "Следующие дни", "secondary", "button"); button.type = "button";
        button.addEventListener("click", () => {
          const position = body.children.length - 1;
          button.remove(); page();
          const first = body.children[position];
          first.tabIndex = -1; first.focus();
        });
      }
    }
    details.addEventListener("toggle", () => { if (details.open && !body.children.length) page(previous || 31); });
  }
  function renderPeriod(root, habit, goal, state, previousDetails) {
    const section = document.createElement("section"); section.className = "analysis-period-result mt-6 border-0 border-t border-solid border-outline-variant pt-4"; root.append(section);
    const start = goal.start > state.start ? goal.start : state.start;
    const end = goal.end < state.end ? goal.end : state.end;
    addText(section, `${goalKinds[goal.kind]} · ${goalConditions[goal.condition]} ${displayValue(goal.value)} ${habit.unit}${goal.kind === "daily" ? " в день" : ""}`, "", "h4");
    addText(section, `Полный период цели: ${displayDate(goal.start)}–${displayDate(goal.end)}. Рассматриваемая часть: ${displayDate(start)}–${displayDate(end)}`);
    addText(section, goal.repeating ? `Повторяющаяся цель: ${goalPeriods[goal.period]}; ${goal.period === "custom" ? `каждые ${calendarDaysBetween(goal.start, goal.end) + 1} календарных дней без промежутков` : "календарные периоды"}. Остаток и превышение не переносятся.${goal.stoppedAt ? ` Повторение прекращено ${displayDate(goal.stoppedAt)}.` : ""}` : "Разовая цель");
    if (goal.kind === "daily") addText(section, goalScheduleText(goal));
    try {
      if (state.mode === "plan") {
        if (goal.kind === "daily") {
          const y = plannedDays(goal, start, end);
          addText(section, y ? `Запланированных дней: ${y}` : "В выбранном периоде нет запланированных дней");
        }
        return;
      }
      if (goal.kind === "total") {
        const part = facts(habit, start, end);
        const complete = start === goal.start && end === goal.end;
        // Сначала деление: конечный ориентир не теряется из-за промежуточного переполнения.
        const target = complete ? goal.value : finite(goal.value * ((calendarDaysBetween(start, end) + 1) / (calendarDaysBetween(goal.start, goal.end) + 1)));
        addText(section, `${complete ? "План" : "Расчётный ориентир"}: ${numberText(target)} ${habit.unit}. Факт${complete ? "" : " части"}: ${numberText(part.sum)} ${habit.unit}`);
        addText(section, `${complete ? "Отклонение" : "Отклонение от ориентира"}: ${signedText(finite(part.sum - target))} ${habit.unit}`);
        addText(section, `Заполнено ${part.count} из ${calendarDaysBetween(start, end) + 1} календарных дней`);
        addRatio(section, part.sum, target, !complete ? "Факт к ориентиру" : goal.condition === "atLeast" ? "Выполнение плана" : "Использовано лимита");
        if (!complete) addText(section, "Равномерный ориентир для сравнения. Ежедневная норма не установлена", "hint");
        addTotalResult(section, habit, goal);
      } else {
        const result = dailyResult(habit, goal, start, end);
        if (result.y) {
          addText(section, `Заполнено ${result.x} из ${result.y} запланированных дней`);
          addText(section, `Дней в норме: ${result.k} из ${result.y}. Дней с нарушением: ${result.m}`);
          addRatio(section, result.k, result.y, `Доля дней в норме за ${displayDate(start)}–${displayDate(end)}`);
          if (result.x < result.y) addText(section, "По внесённым данным", "hint");
        }
        addText(section, result.status);
      }
      addDays(section, habit, goal, start, end, previousDetails);
    } catch { addText(section, calculationError, "error"); }
  }
  function renderAnalysis() {
    // Сохраняем открытие и объём подробностей при успешном изменении данных.
    const previousDetails = new Map([...analysisResults.querySelectorAll("details[open]")]
      .map((node) => [node.dataset.key, node.querySelectorAll(".analysis-day").length]));
    const previousPeriods = new Map([...analysisResults.querySelectorAll(".analysis-entry")]
      .map((node) => [node.dataset.habitId, node.querySelectorAll(".analysis-period-result").length]));
    analysisResults.replaceChildren();
    const state = appliedAnalysis;
    addText(analysisResults, `Показаны результаты: ${state.mode === "plan" ? "План" : "План / факт"}, ${displayDate(state.start)}–${displayDate(state.end)}`, "summary-label");
    if (state.fullEnd && state.fullEnd !== state.end) addText(analysisResults, `${goalPeriods[state.period]} по сегодня. Полные границы: ${displayDate(state.start)}–${displayDate(state.fullEnd)}`, "hint");
    if (!state.ids.length) { addText(analysisResults, data?.habits.length ? "Нет активных привычек" : "Нет привычек для анализа"); return; }
    for (const id of state.ids) {
      const habit = data.habits.find((entry) => entry.id === id);
      if (!habit) { addText(analysisResults, `${analysisNames.get(id) ?? "Выбранная привычка"} · Больше не существует`, "hint"); continue; }
      const section = document.createElement("section"); section.className = "analysis-entry mt-6 border-0 border-t border-solid border-outline-variant pt-4"; analysisResults.append(section);
      section.dataset.habitId = habit.id;
      addText(section, `${habit.name} · ${habit.unit || "Единица не назначена"}${habit.archived ? " · Архив" : ""}`, "", "h3");
      if (state.mode === "actual") {
        try { const result = facts(habit, state.start, state.end); addText(section, result.count ? `Факт за период: ${numberText(result.sum)}${habit.unit ? ` ${habit.unit}` : ""}` : "Значения не внесены"); }
        catch { addText(section, calculationError, "error"); }
      }
      const iterator = intersectingGoals(habit, state.start, state.end);
      let next = iterator.next();
      if (next.done) {
        addText(section, "На выбранный период план не задан");
        if (state.mode === "actual") addDays(section, habit, null, state.start, state.end, previousDetails);
        continue;
      }
      function page(limit = 30) {
        let count = 0;
        while (!next.done && count++ < limit) {
          const goal = next.value;
          renderPeriod(section, habit, goal, state, previousDetails);
          next = iterator.next();
        }
        if (!next.done) {
          const button = addText(section, "Следующие периоды", "secondary", "button"); button.type = "button";
          button.addEventListener("click", () => {
            const position = section.children.length - 1;
            button.remove(); page();
            const first = section.children[position];
            first.tabIndex = -1; first.focus();
          });
        }
      }
      page(Math.max(30, previousPeriods.get(habit.id) || 0));
      if (state.mode === "actual") {
        // Границы правил покрывают все повторы без перебора их периодов и дней.
        const spans = habit.goals.flatMap(goalSpans)
          .filter((span) => span.start <= state.end && span.end >= state.start)
          .sort((a, b) => a.start.localeCompare(b.start));
        let start = state.start;
        function addUncovered(end) {
          if (start > end) return;
          const gap = document.createElement("section"); section.append(gap);
          addText(gap, `План не задан: ${displayDate(start)}–${displayDate(end)}`, "", "h4");
          addDays(gap, habit, null, start, end, previousDetails);
        }
        for (const span of spans) {
          if (start < span.start) {
            const before = calendarDate(span.start); before.setDate(before.getDate() - 1);
            addUncovered(dateKey(before));
          }
          // За концом выбранного диапазона следующая дата уже не нужна.
          if (span.end >= state.end) { start = null; break; }
          const after = calendarDate(span.end); after.setDate(after.getDate() + 1);
          start = dateKey(after);
        }
        if (start) addUncovered(state.end);
      }
    }
  }
  function refreshAnalysis() {
    if (!analysisDialog.open) return;
    const checked = choiceIds();
    const focusedChoice = document.activeElement?.name === "habits" ? document.activeElement.value : null;
    setChoices(checked);
    renderAnalysis();
    if (focusedChoice) [...analysisChoices.querySelectorAll("input")].find((input) => input.value === focusedChoice)?.focus();
  }

  function createView(habit) {
    const item = template.content.firstElementChild.cloneNode(true);
    const goalsRoot = item.querySelector(".goals");
    const find = (selector) => item.querySelector(selector) ?? goalsRoot.querySelector(selector);
    const goalsBrowser = find(".goals-browser");
    const allGoalsButton = find(".all-goals-button");
    find(".analysis-button").addEventListener("click", (event) => openAnalysis(event.currentTarget, [habit.id]));
    const editCurrentGoalButton = find(".edit-current-goal-button");
    const dialogAddGoal = find(".dialog-add-goal");
    let editorInDialog = false;
    let dialogOpen = false;
    let dialogScroll = 0;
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
    let shownGoalArchived = null;
    const seriesPositions = new Map();
    let previousScope = "current";
    const scopeDrafts = new Map();
    const scopeInitials = new Map();
    const draftFields = ["kind", "condition", "period", "mode", "start", "end", "value", "schedule", "month", "quarter", "year"];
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
    const startCalendar = createGoalCalendar(find(".goal-start"), goalFields.start, `${prefix}-goal-start-calendar`, updateGoalForm,
      () => goalFields.period.value === "week");
    const monthNames = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
    monthNames.forEach((name, index) => goalFields.month.add(new Option(name, String(index + 1))));
    for (const name of ["month", "quarter", "year"]) labelField(goalFields[name], find(`.goal-${name}-label`), `goal-${name}`, goalStartError);
    let selectedPeriod = goalFields.period.value;
    const periodDrafts = new Map();
    const periodInitials = new Map();
    const scopePeriodDrafts = new Map();
    function periodDraft() {
      return Object.fromEntries(["start", "end", "month", "quarter", "year"].map((key) => [key, goalFields[key].value]));
    }
    function syncPeriodFields() {
      const date = parseDate(goalFields.start.value, true);
      if (date) {
        goalFields.year.value = date.slice(0, 4);
        goalFields.month.value = String(Number(date.slice(5, 7)));
        goalFields.quarter.value = String(Math.floor((Number(date.slice(5, 7)) - 1) / 3) * 3 + 1);
      }
      selectedPeriod = goalFields.period.value;
    }
    function focusPeriod() {
      (goalFields.period.value === "month" ? goalFields.month : goalFields.period.value === "quarter" ?
        goalFields.quarter : goalFields.period.value === "year" ? goalFields.year : goalFields.start).focus();
    }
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
      syncPeriodFields();
    }

    function goalDraft() {
      return JSON.stringify(readGoalDraft());
    }

    function goalDirty() {
      if (goalForm.hidden) return false;
      const variantsDirty = (drafts, initials) => [...drafts].some(([period, draft]) =>
        JSON.stringify(draft) !== initials.get(period));
      if (variantsDirty(periodDrafts, periodInitials) || [...scopePeriodDrafts].some(([scope, state]) =>
        scope !== goalFields.scope.value && variantsDirty(state.drafts, state.initials))) return true;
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
      for (const field of [...dayFields, goalFields.month, goalFields.quarter, goalFields.year]) field.removeAttribute("aria-invalid");
    }

    function goalStart() {
      const period = goalFields.period.value;
      if (["month", "quarter", "year"].includes(period)) {
        const year = goalFields.year.value.trim();
        if (!/^\d{4}$/.test(year)) return null;
        const month = period === "month" ? goalFields.month.value : period === "quarter" ? goalFields.quarter.value : "1";
        const date = `${year}-${month.padStart(2, "0")}-01`;
        return validDate(date) ? date : null;
      }
      return parseDate(goalFields.start.value, true);
    }

    function goalBounds() {
      const start = goalStart();
      if (!start) return null;
      if (goalFields.period.value !== "custom" && periodStartError(start, goalFields.period.value)) return null;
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
      const period = goalFields.period.value;
      find(".goal-start").hidden = ["month", "quarter", "year"].includes(period);
      if (find(".goal-start").hidden) startCalendar.close();
      find(".goal-month-choice").hidden = period !== "month";
      find(".goal-quarter-choice").hidden = period !== "quarter";
      find(".goal-year-choice").hidden = !["month", "quarter", "year"].includes(period);
      find(".goal-start-label").textContent = custom ? "С" : period === "week" ? "Начало недели, понедельник" : "Дата";
      find(".goal-end-label").textContent = "По";
      find(".goal-form-heading").textContent = editingGoalId ? "Изменить цель" : "Новая цель";
      find(".goal-form-habit").textContent = `${current().name} · ${current().unit}`;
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
      const nextPeriod = series ? seriesPeriod(original, seriesIndex(original, today()) + 1) : null;
      goalFields.scope.options[0].hidden = goalFields.scope.options[0].disabled = Boolean(series && !target.hasCurrent);
      goalFields.scope.options[1].hidden = goalFields.scope.options[1].disabled = Boolean(series && !nextPeriod);
      if (series) {
        const currentPeriod = seriesPeriod(original, seriesIndex(original, today()));
        goalFields.scope.options[0].textContent = `${original.stoppedAt || !nextPeriod ? "Только текущий период" : "Текущий и последующие периоды"}${currentPeriod ? ` — с ${displayDate(currentPeriod.start)}` : ""}`;
        goalFields.scope.options[1].textContent = `${target.hasCurrent ? "Только последующие периоды" : "Будущие периоды"}${nextPeriod ? ` — с ${displayDate(nextPeriod.start)}` : ""}`;
      }
      find(".goal-edit-warning").hidden = !original || (series && !target.changesCurrent);
      find(".goal-edit-warning").textContent = series ?
        "Изменение текущего периода пересчитает его результаты. Прошедшие периоды не изменятся" :
        "Изменение цели пересчитает результаты за весь её период.";
      const bounds = goalBounds();
      goalBoundsText.textContent = bounds ? `Период цели: ${displayDate(bounds.start)}–${displayDate(bounds.end)}` : "";
      find(".goal-application").textContent = series ?
        goalFields.mode.value === "once" && !original.stoppedAt ?
          "Повторение прекратится: текущий период сохранит полные границы и план, все последующие отменятся. История и факты сохранятся." :
          `${target.hasCurrent ? "" : "Текущего периода нет. "}Изменения относятся ${target.changesCurrent && (original.stoppedAt || !nextPeriod) ? "только к текущему периоду" : target.changesCurrent ? "к текущему и последующим периодам" : "к будущим периодам"}${bounds ? ` с ${displayDate(bounds.start)}` : ""}. Прошедшие планы сохранятся.` :
        original && goalFields.mode.value === "repeat" ?
          "Исходный период сохраняет границы и план и становится первым периодом повторяющейся цели. Повторение продолжится после него." : "";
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
      if (goalFields.mode.value === "repeat") {
        const next = bounds ? rawPeriod({ ...bounds, period: goalFields.period.value }, 1) : null;
        if (original?.stoppedAt) find(".goal-repeat-rule").textContent =
          `Повторение прекращено ${displayDate(original.stoppedAt)}. Изменение сохранённого периода не возобновляет повторение.`;
        else if (bounds) find(".goal-repeat-rule").textContent += next ?
          ` Следующий период: ${displayDate(next.start)}–${displayDate(next.end)}.` :
          " Следующего полного периода нет: он выходит за пределы 9999 года.";
      }
      for (const field of [goalFields.start, goalFields.end]) {
        field.closest(".goal-field").querySelector(".goal-calendar-toggle")
          .setAttribute("aria-label", `Календарь: ${field.labels[0].textContent}`);
      }
    }

    function closeGoalEditor(focus = true) {
      const returnGoalId = editingGoalId;
      goalForm.hidden = true;
      goalsBrowser.hidden = false;
      goalsRoot.hidden = !dialogOpen;
      editingGoalId = null;
      startCalendar.close();
      endCalendar.close();
      goalForm.reset();
      clearGoalErrors();
      refresh();
      if (editorInDialog) goalsDialog.scrollTop = dialogScroll;
      if (focus) {
        const row = [...goalList.querySelectorAll("li[data-goal-id]")].find((node) => node.dataset.goalId === returnGoalId &&
          (goalOpener.closest("li[data-index]")?.dataset.index === node.dataset.index));
        (goalOpener.isConnected && goalOpener.getClientRects().length ? goalOpener :
          row?.querySelector(".edit-goal-button:not([hidden])") ?? (dialogOpen ? dialogAddGoal : goalButton)).focus();
      }
    }

    function closeGoalsDialog() {
      if (!goalForm.hidden && goalDirty() && !window.confirm("Закрыть окно и отменить несохранённые изменения цели?")) return;
      if (!goalForm.hidden) closeGoalEditor(false);
      goalsDialog.close();
      dialogOpen = false;
      dialogOwner = null;
      item.append(goalsRoot);
      goalsRoot.hidden = true;
      allGoalsButton.focus();
    }

    allGoalsButton.addEventListener("click", () => {
      if (!goalForm.hidden) { focusPeriod(); return; }
      dialogOpen = true;
      goalsRoot.hidden = false;
      goalsBrowser.hidden = false;
      document.querySelector("#goals-dialog-title").textContent = `Цели привычки „${current().name}“`;
      document.querySelector("#goals-dialog-body").append(goalsRoot);
      dialogOwner = { close: closeGoalsDialog, escape: () => {
        if (!goalForm.hidden) closeGoalEditor();
        else closeGoalsDialog();
      } };
      shownGoals = null;
      refreshGoals(current());
      goalsDialog.showModal();
      document.querySelector("#close-goals-dialog").focus();
    });
    dialogAddGoal.addEventListener("click", () => openGoalEditor(null, dialogAddGoal));
    editCurrentGoalButton.addEventListener("click", () => {
      const goal = current().goals.find((entry) => goalAtDate([entry], selectedDate));
      if (goal) openGoalEditor(goal, editCurrentGoalButton);
    });

    function refreshGoals(entry) {
      goalButton.hidden = entry.archived || !entry.unit.trim();
      dialogAddGoal.hidden = entry.archived || !entry.unit.trim();
      find(".goals-unit").textContent = entry.unit ? `Единица измерения: ${entry.unit}` : "Единица измерения не назначена";
      find(".goals-empty").hidden = entry.goals.length > 0;
      goalList.hidden = entry.goals.length === 0;
      if (!goalForm.hidden) updateGoalForm();
      if (shownGoals === entry.goals && shownGoalUnit === entry.unit && shownGoalArchived === entry.archived) return;
      goalList.replaceChildren();
      const groups = new Map();
      for (const name of ["Текущие", "Будущие", "Завершённые"]) {
        const group = document.createElement("li");
        const heading = document.createElement("h3");
        heading.textContent = name;
        const empty = document.createElement("p");
        empty.className = "empty-message my-4 rounded-card border border-dashed border-outline-variant p-4 text-center text-body text-on-surface-variant wrap-anywhere";
        empty.textContent = "Нет целей";
        const rows = document.createElement("ul");
        rows.className = "goal-list m-0 mb-4 list-none p-0 [&>li+li]:mt-4 [&>li+li]:border-0 [&>li+li]:border-t [&>li+li]:border-solid [&>li+li]:border-outline-variant [&>li+li]:pt-4 [&_p]:my-2 [&_p]:wrap-anywhere [&>li>h3]:mt-6";
        group.append(heading, empty, rows);
        groups.set(name, { group, empty, rows, entries: [] });
      }
      const category = (period) => period.end < today() ? "Завершённые" : period.start > today() ? "Будущие" : "Текущие";
      for (const goal of [...entry.goals].sort((a, b) => a.start.localeCompare(b.start))) {
        if (goal.mode === "once") {
          groups.get(category(goal)).entries.push({ goal, period: goal, index: null });
          continue;
        }
        const jump = document.querySelector("#goal-jump-template").content.firstElementChild.cloneNode(true);
        const field = jump.elements.date;
        const error = jump.querySelector(".jump-error");
        const jumpId = `${prefix}-jump-${goal.id}`;
        field.id = jumpId;
        error.id = `${jumpId}-error`;
        jump.querySelector("label").htmlFor = field.id;
        field.setAttribute("aria-describedby", error.id);
        jump.querySelector(".jump-heading").textContent = `Повторяющаяся цель с ${displayDate(goal.start)}`;
        const jumpCalendar = createGoalCalendar(jump, field, `${jumpId}-calendar`, () => {});
        field.addEventListener("input", () => jumpCalendar.sync());
        jump.addEventListener("submit", (event) => {
          event.preventDefault();
          const date = parseDate(field.value, true);
          if (!date) { showError(error, "Укажите существующую дату", field, true); return; }
          const index = seriesIndex(goal, date);
          const period = seriesPeriod(goal, index);
          if (!period || date < period.start || date > period.end) {
            const span = goalSpan(goal);
            const reason = date < goal.start ? "дата раньше начала повторения" : goal.stoppedAt && (!span || date > span.end) ?
              "повторение прекращено, последующие периоды отменены" : "дата между правилами или вне доступных полных периодов";
            showError(error, `На эту дату периода нет: ${reason}`, field, true);
            return;
          }
          jumpCalendar.close();
          seriesPositions.set(goal.id, index);
          shownGoals = null;
          refreshGoals(current());
          const row = [...goalList.querySelectorAll("li[data-goal-id]")].find((node) => node.dataset.goalId === goal.id && Number(node.dataset.index) === index);
          row?.focus();
        });
        const jumpItem = document.createElement("li");
        jumpItem.append(jump);
        goalList.append(jumpItem);
        const last = seriesLastIndex(goal);
        if (last < 0) {
          const row = makeGoalRow(goal, null, null);
          groups.get("Завершённые").entries.push({ goal, period: goal, row });
          continue;
        }
        const currentIndex = seriesIndex(goal, today());
        const choices = new Map();
        for (const index of [currentIndex - 1, currentIndex, currentIndex + 1, 0]) {
          const period = seriesPeriod(goal, index);
          if (!period) continue;
          const name = category(period);
          if (!choices.has(name)) choices.set(name, index);
          else if (name === "Завершённые" && period.end > seriesPeriod(goal, choices.get(name)).end) choices.set(name, index);
        }
        const selected = seriesPositions.get(goal.id);
        const selectedPeriod = seriesPeriod(goal, selected);
        if (selectedPeriod) choices.set(category(selectedPeriod), selected);
        for (const index of choices.values()) {
          const period = seriesPeriod(goal, index);
          groups.get(category(period)).entries.push({ goal, period, index });
        }
      }
      for (const { group, empty, rows, entries } of groups.values()) {
        entries.sort((a, b) => a.period.start.localeCompare(b.period.start));
        for (const entry of entries) rows.append(entry.row ?? makeGoalRow(entry.goal, entry.period, entry.index));
        empty.hidden = entries.length > 0;
        group.append(rows);
        goalList.append(group);
      }
      shownGoals = entry.goals;
      shownGoalUnit = entry.unit;
      shownGoalArchived = entry.archived;
    }

    function makeGoalRow(goal, period, index) {
      const entry = current();
      const row = document.querySelector("#goal-template").content.firstElementChild.cloneNode(true);
      row.dataset.goalId = goal.id;
      row.dataset.index = index ?? "";
      row.tabIndex = -1;
      row.querySelector(".goal-summary").textContent = period ? goalSummaryText(period, entry.unit) : "Все будущие периоды отменены";
      row.querySelector(".goal-dates").textContent = period ? `${displayDate(period.start)}–${displayDate(period.end)}` : `Начало было назначено на ${displayDate(goal.start)}`;
      row.querySelector(".goal-details").textContent = period ? `${goalKinds[period.kind]} · ${goalPeriods[period.period]}${period.kind === "daily" ? ` · ${goalScheduleText(period)}` : ""}` : "";
      const repeated = goal.mode === "repeat";
      const past = period && period.end < today();
      row.querySelector(".goal-series").hidden = !repeated;
      row.querySelector(".series-status").textContent = goal.stoppedAt ? `Повторение прекращено ${displayDate(goal.stoppedAt)}` : "Повторяется";
      const last = repeated ? seriesLastIndex(goal) : -1;
      row.querySelector(".series-limit").hidden = !repeated || Boolean(goal.stoppedAt) || index !== last;
      const edit = row.querySelector(".edit-goal-button");
      edit.hidden = entry.archived || (repeated && (past || !period || !seriesEditAvailable(goal)));
      edit.addEventListener("click", () => openGoalEditor(goal, edit, Boolean(repeated && period.start > today())));
      const remove = row.querySelector(".delete-goal-button");
      remove.hidden = entry.archived;
      remove.textContent = repeated ? "Удалить повторяющуюся цель и историю планов" : "Удалить цель";
      remove.addEventListener("click", async () => {
        if (!canWrite()) return;
        const plan = period ?? goal;
        if (!window.confirm(`Удалить ${repeated ? "повторяющуюся цель и историю планов, включая все прошедшие периоды" : "цель"} привычки „${current().name}“? ${goalKinds[plan.kind]}, ${goalConditions[plan.condition].toLowerCase()} ${displayValue(plan.value)} ${current().unit}${plan.kind === "daily" ? ` в день. ${goalScheduleText(plan)}` : ""}. ${goalPeriods[plan.period]}: ${displayDate(plan.start)}–${displayDate(plan.end)}. ${repeated ? "Все планы будут удалены." : "Цель будет удалена."} Фактические значения сохранятся.`)) return;
        try {
          await updateHabit(habit.id, (other) => ({ ...other, goals: other.goals.filter((other) => other.id !== goal.id) }));
          showError(goalActionError);
          (dialogAddGoal.hidden ? document.querySelector("#close-goals-dialog") : dialogAddGoal).focus();
        } catch (error) { showError(goalActionError, saveMessage(error, "Не удалось удалить цель")); }
      });
      for (const [selector, direction] of [[".series-previous", -1], [".series-next", 1]]) {
        const button = row.querySelector(selector);
        button.disabled = !period || index + direction < 0 || index + direction > last;
        button.addEventListener("click", () => {
          seriesPositions.set(goal.id, index + direction);
          shownGoals = null;
          refreshGoals(current());
          const next = [...goalList.querySelectorAll("li[data-goal-id]")].find((node) => node.dataset.goalId === goal.id && Number(node.dataset.index) === index + direction);
          next?.focus();
        });
      }
      const stop = row.querySelector(".stop-series-button");
      stop.hidden = entry.archived || !repeated || Boolean(goal.stoppedAt);
      stop.addEventListener("click", async () => {
        if (!canWrite()) return;
        const stopped = { ...goal, stoppedAt: today() };
        const last = seriesPeriod(stopped, seriesLastIndex(stopped));
        if (!window.confirm(`Прекратить повторение цели привычки „${current().name}“? ${last ? `Последний сохраняемый период: ${displayDate(last.start)}–${displayDate(last.end)}. ${goalSummaryText(last, current().unit)}${last.kind === "daily" ? `. ${goalScheduleText(last)}` : ""}. Полные границы и план сохранятся.` : "Все будущие периоды отменены; запись о прекращении сохранится."} Все последующие периоды и назначенные изменения отменяются. История и фактические значения сохранятся.`)) return;
        try {
          await updateHabit(habit.id, (other) => ({ ...other, goals: other.goals.map((other) => other.id === goal.id ? stopped : other) }));
          showError(goalActionError);
          document.querySelector("#close-goals-dialog").focus();
        } catch (error) { showError(goalActionError, saveMessage(error, "Не удалось прекратить повторение")); }
      });
      for (const button of row.querySelectorAll("button")) button.setAttribute("aria-describedby", goalActionError.id);
      return row;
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
      const sourceGoal = entry.goals.find((other) => goalAtDate([other], selectedDate));
      editCurrentGoalButton.hidden = entry.archived || !sourceGoal ||
        (sourceGoal.mode === "repeat" && (goal.end < today() || !seriesEditAvailable(sourceGoal)));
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
      find(".archive-hint").hidden = !entry.archived;
      find(".value-habit").textContent = `Привычка „${entry.name}“`;
      find(".value-date").textContent = `За ${displayDate(selectedDate)}`;
      valueForm.querySelector("label").textContent = `Фактическое значение${entry.unit ? ` (${entry.unit})` : ""}`;
      renderIndicator(find(".habit-indicator"), entry, goal);
      refreshGoals(entry);
    }

    function openGoalEditor(goal = null, opener = goalButton, future = false) {
      const entry = current();
      if (!goalForm.hidden) { focusPeriod(); return; }
      if (entry.archived || !entry.unit.trim() ||
          (goal?.mode === "repeat" && !seriesEditAvailable(goal))) return;
      editorInDialog = dialogOpen;
      dialogScroll = goalsDialog.scrollTop;
      goalForm.reset();
      periodDrafts.clear();
      periodInitials.clear();
      scopePeriodDrafts.clear();
      selectedPeriod = goalFields.period.value;
      editingGoalId = goal?.id ?? null;
      scopeDrafts.clear();
      scopeInitials.clear();
      goalOpener = opener;
      if (goal) {
        goalFields.mode.value = goal.mode;
        if (goal.mode === "repeat") {
          const index = seriesIndex(goal, today());
          const period = seriesPeriod(goal, index);
          if (future || !period || period.end < today()) goalFields.scope.value = "future";
        }
        const source = goal.mode === "repeat" ? seriesEditTarget(goal).period : goal;
        fillGoalFields(source);
        if (goal.mode === "repeat") scopeInitials.set(goalFields.scope.value, goalDraft());
      }
      clearGoalErrors();
      showError(goalActionError);
      previousScope = goalFields.scope.value;
      initialGoal = goalDraft();
      periodInitials.set(selectedPeriod, JSON.stringify(periodDraft()));
      goalForm.hidden = false;
      goalsRoot.hidden = false;
      goalsBrowser.hidden = true;
      refresh();
      focusPeriod();
    }
    goalButton.addEventListener("click", () => openGoalEditor());
    goalForm.addEventListener("input", () => {
      updateGoalForm();
      startCalendar.sync();
      endCalendar.sync();
    });
    goalForm.addEventListener("change", (event) => {
      const original = current().goals.find((goal) => goal.id === editingGoalId);
      if (event.target === goalFields.period) {
        periodDrafts.set(selectedPeriod, periodDraft());
        const saved = periodDrafts.get(goalFields.period.value);
        if (saved) for (const [key, value] of Object.entries(saved)) goalFields[key].value = value;
        selectedPeriod = goalFields.period.value;
        if (!periodInitials.has(selectedPeriod)) periodInitials.set(selectedPeriod, JSON.stringify(periodDraft()));
        startCalendar.close();
        endCalendar.close();
      }
      if (event.target === goalFields.scope && original?.mode === "repeat") {
        scopeDrafts.set(previousScope, readGoalDraft());
        scopePeriodDrafts.set(previousScope, { drafts: new Map(periodDrafts), initials: new Map(periodInitials) });
        periodDrafts.clear();
        periodInitials.clear();
        const variantState = scopePeriodDrafts.get(goalFields.scope.value);
        for (const [key, draft] of variantState?.drafts ?? []) periodDrafts.set(key, draft);
        for (const [key, initial] of variantState?.initials ?? []) periodInitials.set(key, initial);
        const period = seriesEditTarget(original).period;
        if (period) {
          const saved = scopeDrafts.get(goalFields.scope.value);
          if (saved) restoreGoalDraft(saved);
          else {
            fillGoalFields(period);
            scopeInitials.set(goalFields.scope.value, goalDraft());
          }
          selectedPeriod = goalFields.period.value;
          if (!periodInitials.has(selectedPeriod)) periodInitials.set(selectedPeriod, JSON.stringify(periodDraft()));
          clearGoalErrors();
          startCalendar.sync();
          endCalendar.sync();
        }
        previousScope = goalFields.scope.value;
      }
      updateGoalForm();
    });
    goalForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!canWrite()) return;
      const entry = current();
      if (goalForm.hidden || entry.archived || !entry.unit.trim()) return;
      clearGoalErrors();
      const original = entry.goals.find((goal) => goal.id === editingGoalId);
      if (original?.mode === "repeat" && !original.stoppedAt && goalFields.mode.value === "once") {
        const stopped = { ...original, stoppedAt: today() };
        const last = seriesPeriod(stopped, seriesLastIndex(stopped));
        if (!window.confirm(`Прекратить повторение? ${last ? `Последний действующий период: ${displayDate(last.start)}–${displayDate(last.end)}. ${goalSummaryText(last, entry.unit)}${last.kind === "daily" ? `. ${goalScheduleText(last)}` : ""}. Полные границы и план сохранятся.` : "Повторяющаяся цель ещё не началась: все будущие периоды отменяются."} Все последующие периоды и назначенные изменения отменяются. История и фактические значения сохранятся.`)) return;
        try {
          await updateHabit(entry.id, (other) => ({ ...other, goals: other.goals.map((goal) => goal.id === original.id ? stopped : goal) }));
          closeGoalEditor();
        } catch (error) { showError(goalError, saveMessage(error, "Не удалось сохранить цель")); }
        return;
      }
      const start = goalStart();
      if (!start) {
        const input = find(".goal-start").hidden ? goalFields.year : goalFields.start;
        showError(goalStartError, "Укажите существующую дату и четырёхзначный год 0001–9999", input, true);
        input.focus();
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
        showError(goalStartError, periodStartError(start, goalFields.period.value), goalFields.start, true);
        focusPeriod();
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
          showError(goalError, "Период пересекается с сохраняемой историей повторяющейся цели");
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
        focusPeriod();
        return;
      }
      try {
        const goals = validateGoals(editingGoalId === null ? [...entry.goals, goal] :
          entry.goals.map((other) => other.id === editingGoalId ? goal : other), entry.unit);
        if (replacementWarning && !window.confirm(replacementWarning)) return;
        await updateHabit(entry.id, (other) => ({ ...other, goals }));
        closeGoalEditor();
      } catch (error) {
        showError(goalError, saveMessage(error, "Не удалось сохранить цель"));
      }
    });
    find(".cancel-goal-button").addEventListener("click", () => closeGoalEditor());
    goalForm.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !event.defaultPrevented) { event.preventDefault(); event.stopPropagation(); if (!closeVisibleGoalCalendar(goalForm)) closeGoalEditor(); }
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

    editForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!canWrite()) return;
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
      const discardValue = valueDirty() && !nextUnit;
      const repeating = entry.goals.some((goal) => goal.mode === "repeat" && !goal.stoppedAt);
      if (replace && !window.confirm(`Изменить единицу „${entry.unit || "не назначена"}“ на „${nextUnit || "не назначена"}“? Прежняя привычка „${entry.name}“, все её цели и вся история сохранятся в архиве.${repeating ? " Повторение прекратится: текущий период сохранит полные границы и план, будущие периоды отменятся. Восстановление не возобновит повторение." : ""} Будет создана новая привычка „${name}“ с новым ID, без целей и результатов.${valueDirty() ? " Несохранённое значение будет отменено." : ""}${discardGoal ? " Несохранённая цель будет отменена." : ""}`)) return;
      if (!replace && (discardValue || discardGoal) && !window.confirm(`Убрать единицу измерения?${discardValue ? " Несохранённое значение будет отменено." : ""}${discardGoal ? " Несохранённая цель будет отменена." : ""}`)) return;
      try {
        if (replace) {
          const replacement = createHabit(name, nextUnit, data);
          // Замена занимает прежнее место, архив сохраняет свойства и историю.
          const habits = data.habits.flatMap((other) => other.id === entry.id ?
            [replacement, { ...entry, archived: true, goals: stopSeries(entry.goals) }] : [other]);
          await save({ ...data, habits, usedIds: [...data.usedIds, replacement.id] });
          closeEditor(false);
          closeValueEditor(false);
          closeGoalEditor(false);
          views.get(replacement.id).item.querySelector(".edit-button").focus();
        } else {
          await updateHabit(entry.id, (other) => ({ ...other, name, unit: nextUnit }));
          closeEditor();
          if (!nextUnit) {
            closeValueEditor(false);
            closeGoalEditor(false);
          }
        }
      } catch (error) {
        showError(itemError, saveMessage(error, "Не удалось сохранить привычку"), nameField);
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

    valueForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!canWrite()) return;
      const entry = current();
      if (entry.archived || !entry.unit) return;
      const value = parseValue(valueField.value);
      if (value === null) {
        showError(valueError, "Введите число не меньше нуля", valueField, true);
        valueField.focus();
        return;
      }
      try {
        await updateHabit(entry.id, (other) => ({ ...other, values: { ...other.values, [selectedDate]: value } }));
        closeValueEditor();
      } catch (error) {
        showError(valueError, saveMessage(error, "Не удалось сохранить значение"), valueField);
      }
    });
    find(".cancel-value-button").addEventListener("click", () => closeValueEditor());
    valueForm.addEventListener("keydown", (event) => {
      if (event.key === "Escape") { event.preventDefault(); closeValueEditor(); }
    });

    deleteValueButton.addEventListener("click", async () => {

      if (!canWrite()) return;
      const entry = current();
      const value = entry.values[selectedDate];
      if (!window.confirm(`Удалить значение привычки „${entry.name}“ за ${displayDate(selectedDate)}: ${displayValue(value)} ${entry.unit}? Удалится только результат этого дня. Другие даты и планы сохранятся.${valueDirty() ? " Несохранённое значение будет отменено." : ""}`)) return;
      try {
        await updateHabit(entry.id, (other) => {
          const values = { ...other.values };
          delete values[selectedDate];
          return { ...other, values };
        });
        closeValueEditor();
      } catch (error) {
        showError(valueError, saveMessage(error, "Не удалось удалить значение"));
      }
    });

    archiveButton.addEventListener("click", async () => {

      if (!canWrite()) return;
      const repeating = current().goals.some((goal) => goal.mode === "repeat" && !goal.stoppedAt);
      if ((dirty() || repeating) && !window.confirm(`Переместить привычку в архив?${repeating ? " Повторение целей прекратится: текущий период сохранит полные границы и план, все будущие периоды отменятся. История и факты сохранятся. Восстановление не возобновит повторение." : ""}${dirty() ? " Несохранённые изменения будут отменены." : ""}`)) return;
      try {
        await updateHabit(habit.id, (entry) => ({ ...entry, archived: true, goals: stopSeries(entry.goals) }));
        closeEditor(false);
        closeValueEditor(false);
        closeGoalEditor(false);
        setArchiveOpen(true);
        restoreButton.focus();
      } catch (error) {
        showError(itemError, saveMessage(error, "Не удалось архивировать привычку"));
      }
    });

    restoreButton.addEventListener("click", async () => {

      if (!canWrite()) return;
      try {
        const entry = current();
        await save({ ...data, habits: [...data.habits.filter((other) => other.id !== entry.id), { ...entry, archived: false }] });
        showError(itemError);
        editButton.focus();
      } catch (error) {
        showError(itemError, saveMessage(error, "Не удалось восстановить привычку"));
      }
    });

    deleteButton.addEventListener("click", async () => {

      if (!canWrite()) return;
      const entry = current();
      if (!window.confirm(`Удалить привычку „${entry.name}“? Привычка, все её цели, повторяющиеся цели и вся история выполнения будут удалены без возможности восстановления.`)) return;
      const siblings = data.habits.filter((other) => other.archived === entry.archived);
      const position = siblings.findIndex((other) => other.id === entry.id);
      try {
        // Выданные ID остаются после удаления, исключая повторное использование.
        await save({ ...data, habits: data.habits.filter((other) => other.id !== entry.id) });
        const next = siblings[position + 1] ?? siblings[position - 1];
        if (next) {
          const nextItem = views.get(next.id).item;
          (entry.archived ? nextItem.querySelector(".delete-button") :
            nextItem.querySelector('.edit-form:not([hidden]) [name="name"]') ?? nextItem.querySelector(".edit-button")).focus();
        } else (entry.archived ? archiveToggle : addPanel.hidden ? addButton : nameInput).focus();
      } catch (error) {
        showError(itemError, saveMessage(error, "Не удалось удалить привычку"));
      }
    });

    function snapshot() {
      const entry = current();
      const fields = [];
      if (!editForm.hidden) fields.push(["Настройки — название", nameField.value], ["Настройки — единица", unitField.value]);
      if (!valueForm.hidden) fields.push([`Факт за ${displayDate(selectedDate)} (${entry.unit})`, valueField.value]);
      if (dialogOpen) for (const jump of goalsRoot.querySelectorAll(".goal-jump")) {
        if (jump.elements.date.value) fields.push([`${jump.querySelector(".jump-heading").textContent} — переход к дате`, jump.elements.date.value]);
      }
      if (!goalForm.hidden) {
        const original = entry.goals.find((goal) => goal.id === editingGoalId);
        if (original) fields.push(["Редактируемая цель", goalSummaryText(original, entry.unit)]);
        const captions = { kind: "Вид цели", condition: "Условие", period: "Период", mode: "Повторение",
          start: "С / дата", end: "По", value: "Значение", schedule: "Расписание", month: "Месяц", quarter: "Квартал", year: "Год" };
        function keepGoal(draft, scope) {
          const context = scope === "current" ? "Текущий период" : scope === "future" ? "Будущие периоды" : "Цель";
          for (const [name, value] of Object.entries(draft.fields)) {
            const field = goalFields[name];
            const text = field.tagName === "SELECT" ? [...field.options].find((option) => option.value === value)?.textContent ?? value : value;
            fields.push([`${context} — ${captions[name]}`, text]);
          }
          fields.push([`${context} — дни недели`, draft.days.map((checked, index) => checked ? ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"][index] : "").filter(Boolean).join(", ")]);
        }
        const activeScope = scopeInitials.size ? goalFields.scope.value : "once";
        keepGoal(readGoalDraft(), activeScope);
        for (const [scope, draft] of scopeDrafts) if (scope !== activeScope) keepGoal(draft, scope);
        function keepPeriods(drafts, scope) {
          for (const [period, draft] of drafts) {
            // Вариант активного периода уже представлен точным текущим вводом.
            if (scope === activeScope && period === selectedPeriod) continue;
            for (const [name, value] of Object.entries(draft)) fields.push([
              `${scope === "future" ? "Будущие периоды" : scope === "current" ? "Текущий период" : "Цель"} — ${goalPeriods[period]} — ${captions[name]}`, value]);
          }
        }
        keepPeriods(periodDrafts, activeScope);
        for (const [scope, state] of scopePeriodDrafts) if (scope !== activeScope) keepPeriods(state.drafts, scope);
      }
      return { id: entry.id, name: entry.name, unit: entry.unit, fields };
    }
    function dispose() {
      if (!dialogOpen) return false;
      goalsDialog.close();
      dialogOwner = null;
      goalsRoot.remove();
      return true;
    }
    return { item, refresh, valueDirty, closeValueEditor, snapshot, dispose };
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
    refreshAnalysis();
  }

  function applyLoaded(record, message = "") {
    data = record.data;
    revision = record.revision;
    phase = "ready";
    migrationSource = null;
    migrationPanel.hidden = true;
    retryLoadButton.hidden = true;
    addButton.disabled = false;
    document.querySelector("#analysis-button").disabled = false;
    showError(loadError, message);
    render();
    if (checkPending) void checkExternalChanges();
  }

  function showMigration(source, message = "") {
    migrationSource = source;
    phase = "migration";
    migrationPanel.hidden = false;
    const active = source.data.habits.filter((habit) => !habit.archived).length;
    migrationSummary.textContent = `Активных привычек: ${active}. В архиве: ${source.data.habits.length - active}.`;
    showError(migrationError, message);
  }

  async function load() {
    if (loadPending || data) return;
    loadPending = true;
    phase = "loading";
    addButton.disabled = true;
    document.querySelector("#analysis-button").disabled = true;
    retryLoadButton.disabled = true;
    for (const button of migrationButtons) button.disabled = true;
    try {
      const loaded = await storage.load();
      if (loaded.source) {
        showError(loadError);
        retryLoadButton.hidden = true;
        showMigration(loaded.source);
      } else applyLoaded(loaded.record);
    } catch (error) {
      phase = "load-error";
      showError(loadError, error.message.startsWith("Открытие хранилища заблокировано") ? error.message : "Не удалось загрузить значения");
      retryLoadButton.hidden = false;
    } finally {
      loadPending = false;
      retryLoadButton.disabled = false;
      for (const button of migrationButtons) button.disabled = false;
    }
  }

  async function chooseMigration(importSource) {
    if (phase !== "migration" || loadPending) return;
    loadPending = true;
    retryLoadButton.disabled = true;
    phase = "loading";
    for (const button of migrationButtons) button.disabled = true;
    try {
      const existing = await storage.read();
      if (existing) {
        applyLoaded(existing, "Данные этой копии уже подготовлены в другой вкладке");
        return;
      }
      const source = storage.readLegacy();
      if (source.fingerprint !== migrationSource.fingerprint) {
        if (source.exists) showMigration(source, "Прежние данные изменились. Проверьте сведения и выберите действие заново.");
        else throw new Error("Источник больше недоступен");
        return;
      }
      const loaded = await storage.initialize(importSource ? source.data : { version: 1, habits: [], usedIds: [] });
      applyLoaded(loaded.record, loaded.created ? "" : "Данные этой копии уже подготовлены в другой вкладке");
    } catch {
      phase = "migration";
      showError(migrationError, "Не удалось подготовить данные. Исходные данные сохранены; повторите попытку или загрузку.");
      retryLoadButton.hidden = false;
    } finally {
      loadPending = false;
      retryLoadButton.disabled = false;
      for (const button of migrationButtons) button.disabled = false;
    }
  }

  retryLoadButton.addEventListener("click", () => { void load(); });
  document.querySelector("#import-data").addEventListener("click", () => { void chooseMigration(true); });
  document.querySelector("#start-empty").addEventListener("click", () => { void chooseMigration(false); });
  void load();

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

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!canWrite()) return;
    const name = nameInput.value.trim();
    if (!name) {
      showError(formError, "Введите название привычки", nameInput, true);
      nameInput.focus();
      return;
    }
    try {
      const habit = createHabit(name, unitInput.value.trim(), data);
      await save({ ...data, habits: [...data.habits, habit], usedIds: [...data.usedIds, habit.id] });
    } catch (error) {
      showError(formError, saveMessage(error, "Не удалось сохранить привычку"), nameInput);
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
        calendarMonthDate = `${selectedDate.slice(0, 7)}-01`;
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
      spacer.className = "hidden @[308px]/execution:block";
      calendarDays.append(spacer);
    }
    for (let day = 1; day <= lastDay.getDate(); day++) {
      const date = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "calendar-day max-w-full whitespace-normal wrap-anywhere cursor-pointer min-h-11 min-w-11 rounded-medium border-0 bg-surface-container p-0 font-sans text-body text-on-surface hover:enabled:bg-secondary-container active:enabled:bg-primary-container focus-visible:outline-2 focus-visible:outline-primary focus-visible:-outline-offset-2 aria-[current=date]:ring-1 aria-[current=date]:ring-inset aria-[current=date]:ring-primary aria-pressed:bg-primary aria-pressed:text-on-primary aria-pressed:hover:enabled:bg-primary-hover aria-pressed:active:enabled:bg-primary-pressed disabled:bg-surface-container-high disabled:text-on-surface-variant disabled:aria-pressed:bg-surface-container-high disabled:aria-pressed:text-on-surface-variant disabled:opacity-100 disabled:cursor-default";
      const weekday = document.createElement("span");
      weekday.className = "block text-label font-normal @[308px]/execution:hidden";
      weekday.setAttribute("aria-hidden", "true");
      weekday.textContent = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"][(offset + day - 1) % 7];
      const dayNumber = document.createElement("span");
      dayNumber.className = "block";
      dayNumber.textContent = day;
      button.append(weekday, dayNumber);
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
