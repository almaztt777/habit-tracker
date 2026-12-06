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

  function renderHabits(habits) {
    const items = habits.map((habit) => {
      const item = document.createElement("li");
      item.textContent = habit.name;
      return item;
    });
    list.replaceChildren(...items);
    list.hidden = habits.length === 0;
    emptyMessage.hidden = habits.length > 0;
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
      habitStorage.save(nextHabits);
    } catch {
      showError("Не удалось сохранить привычку");
      return;
    }

    // Интерфейс и состояние меняются только после успешной записи.
    habits = nextHabits;
    renderHabits(habits);
    nameInput.value = "";
    showError("");
    nameInput.focus();
  });
})();
