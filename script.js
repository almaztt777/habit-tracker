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

  function parseDate(text) {
    const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(text.trim());
    if (!match) return null;
    const date = `${match[3]}-${match[2]}-${match[1]}`;
    return validDate(date) && date <= today() ? date : null;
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
        return { id: habit.id, name: habit.name, unit: habit.unit ?? "", archived: habit.archived ?? false, values };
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
    return { id, name, unit, archived: false, values: {} };
  }

  const form = document.querySelector("#habit-form");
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

  function createView(habit) {
    const item = template.content.firstElementChild.cloneNode(true);
    const find = (selector) => item.querySelector(selector);
    const title = find(".habit-name");
    const unit = find(".habit-unit");
    const editButton = find(".edit-button");
    const editForm = find(".edit-form");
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
    const prefix = `habit-${++nextFieldId}`;
    let initialName = "";
    let initialUnit = "";
    let initialValue = "";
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

    function closeEditor(focus = true) {
      editForm.hidden = true;
      title.hidden = false;
      unit.hidden = false;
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
      return valueDirty() || (!editForm.hidden &&
        (nameField.value !== initialName || unitField.value !== initialUnit));
    }

    function refresh() {
      const entry = current();
      title.textContent = entry.name;
      unit.textContent = entry.unit ? `Единица измерения: ${entry.unit}` : "Единица измерения не назначена";
      editButton.hidden = entry.archived || !editForm.hidden;
      archiveButton.hidden = entry.archived;
      restoreButton.hidden = !entry.archived;
      const value = entry.values[selectedDate];
      const hasValue = value !== undefined;
      summary.textContent = hasValue ? `${displayValue(value)}${entry.unit ? ` ${entry.unit}` : ""}` : "Значение не внесено";
      valueButton.textContent = hasValue ? "Изменить значение" : "Внести значение";
      valueButton.hidden = entry.archived || !entry.unit || !valueForm.hidden;
      deleteValueButton.hidden = entry.archived || !hasValue;
      find(".execution-hint").hidden = entry.archived || Boolean(entry.unit);
      find(".value-date").textContent = `За ${displayDate(selectedDate)}`;
    }

    editButton.addEventListener("click", () => {
      const entry = current();
      initialName = nameField.value = entry.name;
      initialUnit = unitField.value = entry.unit;
      title.hidden = unit.hidden = editButton.hidden = true;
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
      const replace = nextUnit !== entry.unit && Object.keys(entry.values).length > 0;
      if (replace && !window.confirm(`Изменить единицу „${entry.unit || "не назначена"}“ на „${nextUnit || "не назначена"}“? Прежняя привычка „${entry.name}“ и вся её история сохранятся в архиве. Будет создана новая привычка „${name}“ с новым ID, без результатов.${valueDirty() ? " Несохранённое значение будет отменено." : ""}`)) return;
      try {
        if (replace) {
          const replacement = createHabit(name, nextUnit, data);
          // Замена занимает прежнее место, архив сохраняет свойства и историю.
          const habits = data.habits.flatMap((other) => other.id === entry.id ?
            [replacement, { ...entry, archived: true }] : [other]);
          save({ ...data, habits, usedIds: [...data.usedIds, replacement.id] });
          closeEditor(false);
          closeValueEditor(false);
          views.get(replacement.id).item.querySelector(".edit-button").focus();
        } else {
          updateHabit(entry.id, (other) => ({ ...other, name, unit: nextUnit }));
          closeEditor();
          if (!nextUnit) closeValueEditor(false);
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
      if (dirty() && !window.confirm("Переместить привычку в архив и отменить её несохранённые изменения?")) return;
      try {
        updateHabit(habit.id, (entry) => ({ ...entry, archived: true }));
        closeEditor(false);
        closeValueEditor(false);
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
      if (!window.confirm(`Удалить привычку „${entry.name}“? Привычка и вся история выполнения будут удалены без возможности восстановления.`)) return;
      const siblings = data.habits.filter((other) => other.archived === entry.archived);
      const position = siblings.findIndex((other) => other.id === entry.id);
      try {
        // Выданные ID остаются после удаления, исключая повторное использование.
        save({ ...data, habits: data.habits.filter((other) => other.id !== entry.id) });
        const next = siblings[position + 1] ?? siblings[position - 1];
        if (next) views.get(next.id).item.querySelector(".delete-button").focus();
        else nameInput.focus();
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
  }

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
