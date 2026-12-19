import { afterEach, expect, it } from "bun:test";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import {
  refreshEventTeams, teamAccessDenied, teamOptions, type TeamScope,
} from "../components/event-team-query";

const client = new QueryClient();
const scope: TeamScope = ["church", "user", "session"];
const original = globalThis.fetch;
const response = (currentUserId = "user") =>
  Response.json({ data: { currentUserId, departments: [], assignments: [] } });

afterEach(() => {
  globalThis.fetch = original;
  client.clear();
});

it("shares pending and fresh team requests but isolates church, account, session and event", async () => {
  const paths: string[] = [];
  globalThis.fetch = (async (path: string, init: RequestInit) => {
    paths.push(path);
    expect(init.cache).toBe("no-store");
    return response();
  }) as unknown as typeof fetch;
  const options = teamOptions(scope, "a/b");
  await Promise.all([client.prefetchQuery(options), client.fetchQuery(options)]);
  await client.fetchQuery(options);
  expect(paths).toEqual(["/api/v1/events/a%2Fb/teams"]);
  for (const other of [["other", "user", "session"], ["church", "other", "session"],
    ["church", "user", "other"]] as const) {
    expect(client.getQueryData(teamOptions(other, "a/b").queryKey)).toBeUndefined();
  }
  await client.fetchQuery(teamOptions(scope, "second"));
  await refreshEventTeams(client, "a/b");
  expect(client.getQueryData(options.queryKey)).toBeUndefined();
  await client.fetchQuery(teamOptions(scope, "second"));
  await client.fetchQuery(options);
  expect(paths).toHaveLength(3);
});

it("discards in-flight reads when an assignment is saved", async () => {
  let finish!: (value: Response) => void;
  globalThis.fetch = (() => new Promise<Response>((resolve) => { finish = resolve; })) as unknown as typeof fetch;
  const options = teamOptions(scope, "one");
  const flight = client.prefetchQuery(options);
  await refreshEventTeams(client, "one");
  finish(response());
  await flight;
  expect(client.getQueryData(options.queryKey)).toBeUndefined();
});

it("rejects a changed account or revoked access instead of caching the response", async () => {
  for (const result of [response("other"), Response.json({ error: { code: "FORBIDDEN" } }, { status: 403 })]) {
    globalThis.fetch = (async () => result) as unknown as typeof fetch;
    const options = teamOptions(scope, "one");
    await client.prefetchQuery(options);
    expect(teamAccessDenied(client.getQueryState(options.queryKey)?.error)).toBe(true);
    expect(client.getQueryData(options.queryKey)).toBeUndefined();
  }
});

it("refreshes a mounted roster after a mutation", async () => {
  let count = 0;
  globalThis.fetch = (async () => {
    count++;
    return response();
  }) as unknown as typeof fetch;
  const options = teamOptions(scope, "active");
  await client.prefetchQuery(options);
  const observer = new QueryObserver(client, options);
  const unsubscribe = observer.subscribe(() => {});
  try {
    expect(count).toBe(1);
    await refreshEventTeams(client, "active");
    expect(count).toBe(2);
    expect(observer.getCurrentResult().isSuccess).toBe(true);
  } finally {
    unsubscribe();
  }
});
