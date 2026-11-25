const { DatabaseSync } = require("node:sqlite");
const path = require("path");

const PRIORITIES = ["low", "medium", "high"];
const STATUSES = ["pending", "in_progress", "done"];

const db = new DatabaseSync(path.join(__dirname, "tasks.db"));

db.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
        id INTEGER PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT,
        priority TEXT CHECK(priority IN ('low', 'medium', 'high')),
        status TEXT CHECK(status IN ('pending', 'in_progress', 'done')),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
`);

function getTasks(filters) {
    const conditions = [];
    const params = [];

    if (filters.status) {
        conditions.push("status = ?");
        params.push(filters.status);
    }
    if (filters.priority) {
        conditions.push("priority = ?");
        params.push(filters.priority);
    }

    const where = conditions.length > 0 ? "WHERE " + conditions.join(" AND ") : "";
    const order = filters.sort === "asc" ? "ASC" : "DESC";

    // Условия WHERE добавляются только для переданных фильтров.
    // Значения подставляются через параметры "?", а не склейкой строк, — это защита от SQL-инъекций.
    // id — второй ключ сортировки: created_at хранит время с точностью до секунды,
    // и без него задачи, созданные в одну секунду, шли бы в случайном порядке.
    const sql = `SELECT * FROM tasks ${where} ORDER BY created_at ${order}, id ${order}`;
    return db.prepare(sql).all(...params);
}

function getProgress() {
    // COUNT(*) — общее число задач.
    // status = 'done' даёт 1 или 0 для каждой строки, поэтому SUM считает выполненные задачи.
    // COALESCE заменяет NULL на 0: SUM по пустой таблице возвращает NULL.
    return db
        .prepare("SELECT COUNT(*) AS total, COALESCE(SUM(status = 'done'), 0) AS done FROM tasks")
        .get();
}

function getTaskById(id) {
    return db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);
}

function createTask(task) {
    const result = db
        .prepare("INSERT INTO tasks (title, description, priority, status) VALUES (?, ?, ?, ?)")
        .run(task.title, task.description, task.priority, task.status);
    return getTaskById(result.lastInsertRowid);
}

function updateTask(id, task) {
    db.prepare("UPDATE tasks SET title = ?, description = ?, priority = ?, status = ? WHERE id = ?")
        .run(task.title, task.description, task.priority, task.status, id);
    return getTaskById(id);
}

function deleteTask(id) {
    const result = db.prepare("DELETE FROM tasks WHERE id = ?").run(id);
    return result.changes > 0;
}

module.exports = {
    PRIORITIES,
    STATUSES,
    getTasks,
    getProgress,
    getTaskById,
    createTask,
    updateTask,
    deleteTask
};
