import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import type { Id } from "../convex/_generated/dataModel";
import type { TicketSummary } from "../shared/ticket-contracts";
import { customerQueue, customerQueueCounts, customerQueuePageArgs, customerSearchScope } from "../src/features/tickets/customer-queue";

function row(id: string, status: TicketSummary["status"], createdAt: number, title = id): TicketSummary {
  return { _id: id as Id<"tickets">, projectId: "project" as Id<"projects">, projectKey: "POS", ticketNumber: createdAt,
    title, excerpt: "Printer context", status, lifecycle: "active", version: 0, mediaCount: 0, annotationCount: 0,
    createdAt, updatedAt: createdAt, tagIds: [], tags: [], urgencyScore: undefined, archivedAt: undefined };
}

test("customer Active groups New, Acknowledged and In progress in descending Ticket order", () => {
  const rows = [row("newest", "new", 50), row("waiting", "waiting", 1), row("working", "in_progress", 5), row("done", "done", 100)];
  assert.deepEqual(customerQueue(rows, "active").map(item => item._id), ["newest", "working"]);
  assert.deepEqual(customerQueueCounts(rows), { all: 4, active: 2, waiting: 1, done: 1 });
  assert.equal(rows[0]._id, "newest", "ordering must not mutate subscription data");
});

test("customer feed prioritizes replies needed and then recent thread activity", () => {
  const waiting = row("waiting", "waiting", 2);
  const question = { ...row("question", "waiting", 1), latestReply: {
    role: "staff" as const, at: 10, excerpt: "Which register?", awaitingCustomer: true,
  } };
  const latest = { ...row("latest", "in_progress", 3), latestReply: {
    role: "customer" as const, at: 15, excerpt: "Register 2", awaitingCustomer: false,
  } };
  assert.deepEqual(customerQueue([waiting, question, latest, row("new", "new", 4)], "all").map(item => item._id),
    ["question", "waiting", "latest", "new"]);
});

test("customer queue status filters and counts operate on loaded rows", () => {
  const rows = [row("waiting", "waiting", 7), row("done", "done", 8)];
  assert.deepEqual(customerQueue(rows, "waiting").map(item => item._id), ["waiting"]);
  assert.deepEqual(customerQueue(rows, "done").map(item => item._id), ["done"]);
  assert.deepEqual(customerQueue(rows, "all").map(item => item._id), ["waiting", "done"]);
  assert.equal(customerQueueCounts([]).all, 0);
});

test("customer search sends the current status scope to the server", () => {
  assert.deepEqual(customerSearchScope("active"), { status: undefined, activeOnly: true });
  assert.deepEqual(customerSearchScope("waiting"), { status: "waiting", activeOnly: undefined });
  assert.deepEqual(customerSearchScope("done"), { status: "done", activeOnly: undefined });
  assert.deepEqual(customerSearchScope("all"), { status: undefined, activeOnly: undefined });
});

test("customer queue page arguments subscribe directly per group with zero readiness gating", () => {
  const projectId = "project" as Id<"projects">;
  assert.equal(customerQueuePageArgs(undefined, "active", true), "skip");
  assert.equal(customerQueuePageArgs(projectId, "active", false), "skip");
  assert.deepEqual(customerQueuePageArgs(projectId, "all", true), { projectId, lifecycle: "active" });
  assert.deepEqual(customerQueuePageArgs(projectId, "active", true), { projectId, lifecycle: "active", customerGroup: "active" });
  assert.deepEqual(customerQueuePageArgs(projectId, "waiting", true), { projectId, lifecycle: "active", customerGroup: "waiting" });
  assert.deepEqual(customerQueuePageArgs(projectId, "done", true), { projectId, lifecycle: "active", customerGroup: "done" });
  for (const filter of ["all", "active", "waiting", "done"] as const) {
    const args = customerQueuePageArgs(projectId, filter, true);
    assert.ok(args !== "skip" && !("legacyCustomerGroup" in args));
  }
});

test("customer queue adapter subscribes directly to pageTickets without readiness calls", () => {
  const source = readFileSync(resolve(import.meta.dirname, "../src/features/tickets/adapter.ts"), "utf8");
  const start = source.indexOf("export function useCustomerTickets");
  const end = source.indexOf("\nexport function ", start + 1);
  assert.ok(start >= 0 && end > start, "useCustomerTickets function block must exist");
  const body = source.slice(start, end);
  assert.equal(body.includes("customerQueueIndexReady"), false, "useCustomerTickets must not invoke customerQueueIndexReady");
  assert.equal(body.includes("legacyCustomerGroup"), false, "useCustomerTickets must not gate on legacyCustomerGroup");
  assert.equal((body.match(/usePaginatedQuery\(/g) ?? []).length, 1, "useCustomerTickets must mount one pageTickets subscription");
  assert.equal((body.match(/useQuery\(/g) ?? []).length, 0, "useCustomerTickets must not mount extra useQuery calls");
});
