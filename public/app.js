"use strict";

const PRIORITY_LABELS = { low: "Низкий", medium: "Средний", high: "Высокий" };
const STATUS_LABELS = { pending: "Ожидает", in_progress: "В работе", done: "Выполнена" };

const HTTP_ERROR_MESSAGES = {
    400: "Проверьте введённые данные",
    404: "Задача не найдена",
    500: "Ошибка на сервере, попробуйте позже"
};

const elements = {
    list: document.getElementById("task-list"),
    template: document.getElementById("task-template"),
    emptyMessage: document.getElementById("empty-message"),
    errorMessage: document.getElementById("error-message"),
    progressBar: document.getElementById("progress-bar"),
    progressText: document.getElementById("progress-text"),
    filters: document.getElementById("filters"),
    filterStatus: document.getElementById("filter-status"),
    filterPriority: document.getElementById("filter-priority"),
    sortOrder: document.getElementById("sort-order"),
    addButton: document.getElementById("add-button"),
    dialog: document.getElementById("task-dialog"),
    dialogTitle: document.getElementById("dialog-title"),
    form: document.getElementById("task-form"),
    formError: document.getElementById("form-error"),
    cancelButton: document.getElementById("cancel-button")
};

const fields = elements.form.elements;

let tasks = [];
let editingId = null;

async function api(url, options = {}) {
    let response;
    try {
        response = await fetch(url, {
            headers: { "Content-Type": "application/json" },
            ...options
        });
    } catch {
        throw new Error("Сервер недоступен. Проверьте, что он запущен.");
    }

    if (response.status === 204) {
        return null;
    }

    const data = await response.json().catch(() => null);
    if (!response.ok) {
        throw new Error(data?.error || HTTP_ERROR_MESSAGES[response.status] || "Неизвестная ошибка");
    }
    return data;
}

function showMessage(element, message) {
    element.textContent = message;
    element.hidden = message === "";
}

function fillSelect(select, labels) {
    for (const [value, label] of Object.entries(labels)) {
        select.append(new Option(label, value));
    }
}

function formatDate(value) {
    return new Date(value.replace(" ", "T") + "Z").toLocaleString("ru-RU", {
        dateStyle: "short",
        timeStyle: "short"
    });
}

function createTaskElement(task) {
    const item = elements.template.content.cloneNode(true);
    const card = item.querySelector(".task-card");
    const date = item.querySelector(".task-date");

    card.dataset.id = task.id;
    card.dataset.priority = task.priority;
    card.dataset.status = task.status;

    item.querySelector(".task-title").textContent = task.title;
    item.querySelector(".task-priority").textContent = PRIORITY_LABELS[task.priority];
    item.querySelector(".task-status").textContent = STATUS_LABELS[task.status];
    date.textContent = formatDate(task.created_at);
    date.dateTime = task.created_at.replace(" ", "T") + "Z";

    const description = item.querySelector(".task-description");
    description.textContent = task.description || "";
    description.hidden = !task.description;

    item.querySelector('[data-action="edit"]').setAttribute("aria-label", "Изменить задачу «" + task.title + "»");
    item.querySelector('[data-action="delete"]').setAttribute("aria-label", "Удалить задачу «" + task.title + "»");

    return item;
}

function renderTasks() {
    elements.list.replaceChildren(...tasks.map(createTaskElement));
    elements.emptyMessage.hidden = tasks.length > 0;
}

function renderProgress(progress) {
    elements.progressBar.max = Math.max(progress.total, 1);
    elements.progressBar.value = progress.done;

    if (progress.total === 0) {
        elements.progressText.textContent = "Задач пока нет";
        return;
    }
    const percent = Math.round((progress.done / progress.total) * 100);
    elements.progressText.textContent =
        "Выполнено " + progress.done + " из " + progress.total + " (" + percent + "%)";
}

async function loadTasks() {
    const params = new URLSearchParams();
    if (elements.filterStatus.value) params.set("status", elements.filterStatus.value);
    if (elements.filterPriority.value) params.set("priority", elements.filterPriority.value);
    params.set("sort", elements.sortOrder.value);

    try {
        const [taskList, progress] = await Promise.all([
            api("/api/tasks?" + params),
            api("/api/progress")
        ]);
        tasks = taskList;
        renderTasks();
        renderProgress(progress);
        showMessage(elements.errorMessage, "");
    } catch (error) {
        showMessage(elements.errorMessage, error.message);
    }
}

function openDialog(task) {
    elements.form.reset();
    showMessage(elements.formError, "");
    editingId = task ? task.id : null;
    elements.dialogTitle.textContent = task ? "Редактировать задачу" : "Новая задача";

    fields.title.value = task ? task.title : "";
    fields.description.value = task ? task.description || "" : "";
    fields.priority.value = task ? task.priority : "medium";
    fields.status.value = task ? task.status : "pending";

    elements.dialog.showModal();
    fields.title.focus();
}

function closeDialog() {
    elements.dialog.close();
    elements.addButton.focus();
}

function readForm() {
    return {
        title: fields.title.value.trim(),
        description: fields.description.value.trim(),
        priority: fields.priority.value,
        status: fields.status.value
    };
}

function validateForm(data) {
    if (data.title === "") {
        return "Введите название задачи";
    }
    if (!(data.priority in PRIORITY_LABELS)) {
        return "Выберите приоритет";
    }
    if (!(data.status in STATUS_LABELS)) {
        return "Выберите статус";
    }
    return "";
}

async function saveTask(event) {
    event.preventDefault();
    const data = readForm();

    const error = validateForm(data);
    if (error) {
        showMessage(elements.formError, error);
        fields.title.focus();
        return;
    }

    const url = editingId ? "/api/tasks/" + editingId : "/api/tasks";
    const method = editingId ? "PUT" : "POST";

    try {
        await api(url, { method, body: JSON.stringify(data) });
        closeDialog();
        await loadTasks();
    } catch (requestError) {
        showMessage(elements.formError, requestError.message);
    }
}

async function deleteTask(task) {
    if (!confirm("Удалить задачу «" + task.title + "»?")) {
        return;
    }
    try {
        await api("/api/tasks/" + task.id, { method: "DELETE" });
        await loadTasks();
    } catch (error) {
        showMessage(elements.errorMessage, error.message);
    }
}

function handleListClick(event) {
    const button = event.target.closest("button[data-action]");
    if (!button) {
        return;
    }
    const id = Number(button.closest(".task-card").dataset.id);
    const task = tasks.find((item) => item.id === id);

    if (button.dataset.action === "edit") {
        openDialog(task);
    } else {
        deleteTask(task);
    }
}

function init() {
    fillSelect(elements.filterStatus, STATUS_LABELS);
    fillSelect(elements.filterPriority, PRIORITY_LABELS);
    fillSelect(fields.status, STATUS_LABELS);
    fillSelect(fields.priority, PRIORITY_LABELS);

    elements.addButton.addEventListener("click", () => openDialog(null));
    elements.cancelButton.addEventListener("click", closeDialog);
    elements.form.addEventListener("submit", saveTask);
    elements.filters.addEventListener("change", loadTasks);
    elements.list.addEventListener("click", handleListClick);

    loadTasks();
}

init();
