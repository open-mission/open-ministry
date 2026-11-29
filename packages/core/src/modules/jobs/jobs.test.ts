import { describe, expect, it } from "bun:test";
import { createActorContext } from "../../shared/actor";
import { FixedClock } from "../../shared/clock";
import { assertCanAccessJob, isJobOwner } from "./policy";
import { createInMemoryJobRepository } from "./repository";
import { getJob } from "./use-cases/get";
import { listJobs } from "./use-cases/list";
import { removeJob } from "./use-cases/remove";

const now = new Date("2026-12-10T10:00:00.000Z");
const admin = createActorContext({
  userId: "admin-1",
  email: "admin@church.test",
  organizationId: "org-1",
  role: "admin",
  requestId: "r1",
  authType: "session",
});
const owner = createActorContext({ ...admin, userId: "user-2", role: "member" });
const stranger = createActorContext({ ...admin, userId: "user-3", role: "member" });

function setup() {
  const deps = {
    jobs: createInMemoryJobRepository(new FixedClock(now), {
      jobs: [
        {
          id: "job-own",
          organizationId: "org-1",
          type: "export_schedule_pdf",
          status: "completed",
          progress: 100,
          fileUrl: "https://abc123.ufs.sh/f/ok.pdf",
          createdById: "user-2",
          createdAt: now,
        },
        {
          id: "job-foreign",
          organizationId: "org-2",
          type: "export_schedule_pdf",
          status: "completed",
          progress: 100,
          fileUrl: "https://utfs.io/f/foreign.pdf",
          createdById: "user-2",
          createdAt: now,
        },
        {
          id: "job-unsafe",
          organizationId: "org-1",
          type: "bulk_notification",
          status: "failed",
          progress: 10,
          fileUrl: "http://evil.com/steal.pdf",
          createdById: "user-2",
          createdAt: now,
        },
      ],
    }),
  };
  return deps;
}

describe("jobs authorization and tenant isolation", () => {
  it("lists only jobs from the active organization", async () => {
    const deps = setup();
    const page = await listJobs(deps, admin, { limit: 50 });
    expect(page.items.map((job) => job.id).sort()).toEqual(["job-own", "job-unsafe"]);
    expect(page.meta.total).toBe(2);
    await expect(getJob(deps, admin, "job-foreign")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("restricts members to their own jobs while admins see all", async () => {
    const deps = setup();
    expect(isJobOwner(owner, (await deps.jobs.get("org-1", "job-own"))!)).toBe(true);
    expect((await listJobs(deps, owner, {})).items).toHaveLength(2);
    expect((await listJobs(deps, stranger, {})).items).toHaveLength(0);
    await expect(getJob(deps, stranger, "job-own")).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(removeJob(deps, stranger, "job-own")).rejects.toThrow("job owner");
    await expect(getJob(deps, admin, "job-own")).resolves.toMatchObject({ id: "job-own" });
    expect(() =>
      assertCanAccessJob(owner, {
        id: "job-x",
        organizationId: "org-2",
        type: "x",
        status: "pending",
        progress: 0,
        fileUrl: null,
        createdById: "user-2",
        createdAt: now,
      }),
    ).toThrow("Organization mismatch");
  });

  it("never exposes an unsafe download URL", async () => {
    const deps = setup();
    const job = await getJob(deps, owner, "job-unsafe");
    expect(job.fileUrl).toBeNull();
    expect((await getJob(deps, owner, "job-own")).fileUrl).toBe(
      "https://abc123.ufs.sh/f/ok.pdf",
    );
  });

  it("blocks impersonation and requires an active organization", async () => {
    const deps = setup();
    await expect(
      getJob(deps, createActorContext({ ...admin, impersonatorId: "op-1" }), "job-own"),
    ).rejects.toThrow("impersonation");
    await expect(
      listJobs(deps, createActorContext({ ...admin, organizationId: null })),
    ).rejects.toMatchObject({ code: "TENANT_REQUIRED" });
  });

  it("lets the owner remove their job and returns 404 afterwards", async () => {
    const deps = setup();
    expect(await removeJob(deps, owner, "job-own")).toEqual({ id: "job-own" });
    expect(await deps.jobs.get("org-1", "job-own")).toBeNull();
    await expect(getJob(deps, owner, "job-own")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});
