import { afterAll, beforeEach, expect, test } from "vitest";
import { db } from "../db/client";
import { categories, entries, habits } from "../db/schema";
import { today, formatDate } from "../db/date";
import { createServer } from "../server";

const app = createServer();
const post = async (url: string, payload: object) => app.inject({ method: "POST", url, payload });
const get = async (url: string) => (await app.inject({ url })).json();
const clear = () => {
  db.delete(entries).run();
  db.delete(habits).run();
  db.delete(categories).run();
};
beforeEach(clear);
afterAll(() => app.close());
async function setup() {
  const categoryId = (await post("/categories", { name: "Teste", color: "#123456" })).json().id;
  const id = (
    await post("/habits", {
      name: "Água",
      categoryId,
      period: "morning",
      icon: "water",
      reminder: "08:15",
      goal: 2,
      unit: "L",
    })
  ).json().id;
  return { id, categoryId, url: "/habits/" + id + "/commit" };
}
test("partial totals do not inflate completed days, repeats are idempotent", async () => {
  const { url } = await setup();
  await post(url, { amount: 0.5 });
  expect((await get("/overview")).habits[0]).toMatchObject({
    doneToday: false,
    weekCount: 0,
    completedDays: 0,
    streak: 0,
  });
  await post(url, { amount: 1.5 });
  await post(url, { amount: 1 });
  expect((await get("/overview")).habits[0].todayEntry.amount).toBe(1.5);
  await post(url, { amount: 2 });
  await post(url, { amount: 2 });
  expect((await get("/overview")).habits[0]).toMatchObject({
    totalCommits: 1,
    streak: 1,
    doneToday: true,
    completedDays: 1,
  });
});
test("invalid settings and duplicate positions fail validation", async () => {
  const { categoryId, id } = await setup();
  for (const bad of [
    { goal: 10 },
    { unit: "kg" },
    { period: "X" },
    { reminder: "25:00" },
    { goal: -1, unit: "ml" },
  ]) {
    expect((await post("/habits", { name: "A", categoryId, ...bad })).statusCode).toBe(400);
  }
  expect((await post("/order", [id, id])).statusCode).toBe(400);
});
test("vacations preserve streaks and block recording until resumed", async () => {
  const { id, url } = await setup();
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  await post(url, { date: formatDate(yesterday) });
  await post("/vacation", { ids: [id], end: today() });
  expect((await post(url, {})).statusCode).toBe(409);
  expect((await get("/overview")).habits[0].streak).toBe(1);
  await post("/vacation", { ids: [id], end: null });
  expect((await post(url, {})).statusCode).toBe(201);
  expect((await get("/overview")).habits[0].streak).toBe(2);
});
test("order and quantities survive preview and restore without overwriting a live database", async () => {
  const { id, categoryId, url } = await setup();
  const other = (await post("/habits", { name: "B", categoryId })).json().id;
  await post("/order", [other, id]);
  await post(url, { amount: 1.2 });
  const backup = await get("/backup");
  expect((await post("/restore", { backup, confirm: true })).statusCode).toBe(409);
  clear();
  expect((await post("/restore", { backup, confirm: false })).json()).toMatchObject({ entries: 1, habits: 2 });
  expect((await get("/overview")).categories).toEqual([]);
  expect((await post("/restore", { backup, confirm: true })).statusCode).toBe(200);
  expect((await get("/overview")).habits).toMatchObject([
    { id: other },
    { id, reminder: "08:15", icon: "water", period: "morning", todayEntry: { amount: 1.2, unit: "L" } },
  ]);
});
