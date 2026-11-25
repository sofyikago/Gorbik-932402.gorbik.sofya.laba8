const express = require("express");
const path = require("path");
const db = require("./db");

const app = express();
const PORT = 3000;
const SORT_ORDERS = ["asc", "desc"];

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

function validateTask(body) {
    if (!body || typeof body.title !== "string" || body.title.trim() === "") {
        return "Название задачи не может быть пустым";
    }
    if (body.description != null && typeof body.description !== "string") {
        return "Описание должно быть текстом";
    }
    if (!db.PRIORITIES.includes(body.priority)) {
        return "Приоритет должен быть одним из: low, medium, high";
    }
    if (!db.STATUSES.includes(body.status)) {
        return "Статус должен быть одним из: pending, in_progress, done";
    }
    return null;
}

function toTaskData(body) {
    const description = body.description ? body.description.trim() : "";
    return {
        title: body.title.trim(),
        description: description === "" ? null : description,
        priority: body.priority,
        status: body.status
    };
}

app.get("/api/tasks", function (req, res) {
    const { status, priority, sort } = req.query;

    if (status && !db.STATUSES.includes(status)) {
        res.status(400).json({ error: "Неизвестный статус для фильтра" });
        return;
    }
    if (priority && !db.PRIORITIES.includes(priority)) {
        res.status(400).json({ error: "Неизвестный приоритет для фильтра" });
        return;
    }
    if (sort && !SORT_ORDERS.includes(sort)) {
        res.status(400).json({ error: "Сортировка должна быть asc или desc" });
        return;
    }

    res.json(db.getTasks({ status, priority, sort }));
});

app.get("/api/progress", function (req, res) {
    res.json(db.getProgress());
});

app.post("/api/tasks", function (req, res) {
    const error = validateTask(req.body);
    if (error) {
        res.status(400).json({ error });
        return;
    }
    res.status(201).json(db.createTask(toTaskData(req.body)));
});

app.put("/api/tasks/:id", function (req, res) {
    if (!db.getTaskById(req.params.id)) {
        res.status(404).json({ error: "Задача не найдена" });
        return;
    }
    const error = validateTask(req.body);
    if (error) {
        res.status(400).json({ error });
        return;
    }
    res.json(db.updateTask(req.params.id, toTaskData(req.body)));
});

app.delete("/api/tasks/:id", function (req, res) {
    if (!db.deleteTask(req.params.id)) {
        res.status(404).json({ error: "Задача не найдена" });
        return;
    }
    res.status(204).end();
});

app.use("/api", function (req, res) {
    res.status(404).json({ error: "Маршрут не найден" });
});

app.use(function (err, req, res, next) {
    if (err.type === "entity.parse.failed") {
        res.status(400).json({ error: "Некорректный JSON в запросе" });
        return;
    }
    console.error(err);
    res.status(500).json({ error: "Внутренняя ошибка сервера" });
});

app.listen(PORT, function () {
    console.log("Server started on http://localhost:" + PORT);
});
