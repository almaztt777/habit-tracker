"use strict";

(() => {
  // Хранение: одна запись позволяет сохранить весь список одной операцией.
  const habitStorage = {
    key: "habit-tracker.habits",

    load() {
      const stored = localStorage.getItem(this.key);
      if (stored === null) return [];

      const habits = JSON.parse(stored);
      const ids = new Set();
      if (!Array.isArray(habits) || habits.some((habit) => {
        if (!habit || typeof habit.id !== "string" || !habit.id ||
            typeof habit.name !== "string" || !habit.name.trim() || ids.has(habit.id)) {
          return true;
        }
        ids.add(habit.id);
        return false;
      })) {
        throw new Error("Некорректные данные привычек");
      }
      return habits;
    },

    save(habits) {
      localStorage.setItem(this.key, JSON.stringify(habits));
    },
  };

  // Данные привычки не зависят от её представления на странице.
  function createHabit(name, habits) {
    let id;
    do {
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      id = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    } while (habits.some((habit) => habit.id === id));
    return { id, name };
  }

  const form = document.querySelector("#habit-form");
  const nameInput = document.querySelector("#habit-name");
  const errorMessage = document.querySelector("#form-error");
  const list = document.querySelector("#habit-list");
  const emptyMessage = document.querySelector("#empty-message");
  const habitTemplate = document.querySelector("#habit-template");
  const habitViews = new Map();
  let nextFieldId = 0;

  function createHabitView(habit) {
    const item = habitTemplate.content.firstElementChild.cloneNode(true);
    const title = item.querySelector(".habit-name");
    const editButton = item.querySelector(".edit-button");
    const editForm = item.querySelector(".edit-form");
    const input = editForm.querySelector("input");
    const deleteButton = item.querySelector(".delete-button");
    const error = item.querySelector(".error");
    const fieldId = `edit-habit-${++nextFieldId}`;
    input.id = fieldId;
    editForm.querySelector("label").htmlFor = fieldId;
    error.id = `${fieldId}-error`;
    input.setAttribute("aria-describedby", error.id);
    deleteButton.setAttribute("aria-describedby", error.id);

    function showItemError(message = "", invalidName = false) {
      error.textContent = message;
      error.hidden = !message;
      if (invalidName) input.setAttribute("aria-invalid", "true");
      else input.removeAttribute("aria-invalid");
    }

    function closeEditor() {
      editForm.hidden = true;
      title.hidden = false;
      editButton.hidden = false;
      input.value = "";
      showItemError();
      editButton.focus();
    }

    editButton.addEventListener("click", () => {
      input.value = habits.find((entry) => entry.id === habit.id).name;
      title.hidden = true;
      editButton.hidden = true;
      editForm.hidden = false;
      showItemError();
      input.focus();
    });

    editForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const name = input.value.trim();
      if (!name) {
        showItemError("Введите название привычки", true);
        input.focus();
        return;
      }
      const nextHabits = habits.map((entry) =>
        entry.id === habit.id ? { ...entry, name } : entry);
      try {
        saveHabits(nextHabits);
      } catch {
        showItemError("Не удалось сохранить привычку");
        return;
      }
      closeEditor();
    });

    editForm.querySelector(".cancel-button").addEventListener("click", closeEditor);
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeEditor();
      }
    });

    deleteButton.addEventListener("click", () => {
      const current = habits.find((entry) => entry.id === habit.id);
      if (!window.confirm(`Удалить привычку „${current.name}“?`)) return;
      const position = habits.indexOf(current);
      const nextHabits = habits.filter((entry) => entry.id !== habit.id);
      try {
        saveHabits(nextHabits);
      } catch {
        showItemError("Не удалось удалить привычку");
        return;
      }
      const nextHabit = habits[position] ?? habits[position - 1];
      if (nextHabit) habitViews.get(nextHabit.id).item.querySelector(".delete-button").focus();
      else nameInput.focus();
    });

    return { item, title };
  }

  function renderHabits(habits) {
    // Существующие узлы сохраняются вместе с вводом и фокусом других записей.
    const currentIds = new Set(habits.map((habit) => habit.id));
    for (const [id, view] of habitViews) {
      if (!currentIds.has(id)) {
        view.item.remove();
        habitViews.delete(id);
      }
    }
    for (const habit of habits) {
      let view = habitViews.get(habit.id);
      if (!view) {
        view = createHabitView(habit);
        habitViews.set(habit.id, view);
        list.append(view.item);
      }
      view.title.textContent = habit.name;
    }
    list.hidden = habits.length === 0;
    emptyMessage.hidden = habits.length > 0;
  }

  function saveHabits(nextHabits) {
    habitStorage.save(nextHabits);
    // Интерфейс и состояние меняются только после успешной записи.
    habits = nextHabits;
    renderHabits(habits);
  }

  function showError(message, invalidName = false) {
    errorMessage.textContent = message;
    errorMessage.hidden = !message;
    if (invalidName) {
      nameInput.setAttribute("aria-invalid", "true");
    } else {
      nameInput.removeAttribute("aria-invalid");
    }
  }

  let habits = null;
  try {
    habits = habitStorage.load();
    renderHabits(habits);
  } catch {
    // При недоступном или повреждённом хранилище не перезаписываем данные.
    // При отправке формы чтение будет повторено перед попыткой сохранения.
    showError("Не удалось сохранить привычку");
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = nameInput.value.trim();
    if (!name) {
      showError("Введите название привычки", true);
      nameInput.focus();
      return;
    }

    let nextHabits;
    try {
      const currentHabits = habits ?? habitStorage.load();
      nextHabits = [...currentHabits, createHabit(name, currentHabits)];
      saveHabits(nextHabits);
    } catch {
      showError("Не удалось сохранить привычку");
      return;
    }

    nameInput.value = "";
    showError("");
    nameInput.focus();
  });
})();
