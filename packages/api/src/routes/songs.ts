import {
  createSong,
  deleteSong,
  getArrangements,
  getOfflineSongs,
  getSong,
  getSongUsage,
  getStageSong,
  importOnlineSong,
  listCollections,
  listSongs,
  listSongsSchema,
  listSongUsage,
  reorderSongs,
  saveFormation,
  saveSectionNotes,
  searchOnline,
  songSchema,
  transposeSong,
  updateSong,
  type AppDeps,
} from "@openministry/core";
import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { dualSecurity, errorResponses, jsonContent } from "../http/openapi";
import { requireIdentity, requireTenant } from "../middleware/auth";
import { enforceRateLimit } from "../middleware/rate-limit";
import { data } from "./schemas";
import type { ApiEnv, ApiOptions } from "../types";

const auth = (options: ApiOptions) => [requireIdentity(options), requireTenant];
const idParam = z.object({ id: z.string().min(1) });

export function registerSongRoutes(
  app: OpenAPIHono<ApiEnv>,
  deps: AppDeps,
  options: ApiOptions,
): void {
  app.openapi(
    createRoute({
      method: "get",
      path: "/songs",
      tags: ["Songs"],
      summary: "Paginated song catalog with liturgical filters",
      security: dualSecurity,
      middleware: auth(options),
      request: { query: listSongsSchema },
      responses: { 200: { description: "Songs", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => {
      const page = await listSongs(deps, c.get("identity").actor, c.req.query());
      return c.json({ data: page.items, meta: page.meta });
    },
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/songs",
      tags: ["Songs"],
      summary: "Create a song (admin or leader of a music department)",
      security: dualSecurity,
      middleware: auth(options),
      request: { body: { content: jsonContent(songSchema), required: true } },
      responses: { 201: { description: "Created", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await createSong(deps, c.get("identity").actor, await c.req.json()) }, 201),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/songs/collections",
      tags: ["Songs"],
      summary: "Distinct collections in the church",
      security: dualSecurity,
      middleware: auth(options),
      responses: { 200: { description: "Collections", content: jsonContent(data(z.array(z.string()))) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await listCollections(deps, c.get("identity").actor) }),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/songs/offline",
      tags: ["Songs"],
      summary: "Offline-friendly payload with cache version",
      security: dualSecurity,
      middleware: auth(options),
      request: { query: z.object({ limit: z.coerce.number().int().min(1).max(100).optional() }) },
      responses: { 200: { description: "Songs", content: jsonContent(data(z.array(z.unknown()))) }, ...errorResponses },
    }),
    async (c) =>
      c.json({ data: await getOfflineSongs(deps, c.get("identity").actor, c.req.query("limit") ? Number(c.req.query("limit")) : undefined) }),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/songs/search-online",
      tags: ["Songs"],
      summary: "Search lyrics/chords online through LyricsSearchPort",
      security: dualSecurity,
      middleware: auth(options),
      request: { query: z.object({ query: z.string().min(2).max(120) }) },
      responses: { 200: { description: "Results", content: jsonContent(data(z.array(z.unknown()))) }, ...errorResponses },
    }),
    async (c) => {
      const actor = c.get("identity").actor;
      await enforceRateLimit(deps, actor, "songs:online-search", 10, 60);
      return c.json({ data: await searchOnline(deps, actor, c.req.query()) });
    },
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/songs/import-online",
      tags: ["Songs"],
      summary: "Import an online result into the church catalog",
      security: dualSecurity,
      middleware: auth(options),
      request: { body: { content: jsonContent(z.object({ externalId: z.string().min(1) })), required: true } },
      responses: { 201: { description: "Imported", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => {
      const actor = c.get("identity").actor;
      await enforceRateLimit(deps, actor, "songs:online-import", 5, 60);
      return c.json({ data: await importOnlineSong(deps, actor, await c.req.json()) }, 201);
    },
  );

  app.openapi(
    createRoute({
      method: "put",
      path: "/songs/order",
      tags: ["Songs"],
      summary: "Reorder songs",
      security: dualSecurity,
      middleware: auth(options),
      request: { body: { content: jsonContent(z.object({ orderedIds: z.array(z.string()).min(1) })), required: true } },
      responses: { 200: { description: "Reordered", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await reorderSongs(deps, c.get("identity").actor, await c.req.json()) }),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/songs/usage",
      tags: ["Songs"],
      summary: "Song service usage summaries in the church",
      security: dualSecurity,
      middleware: auth(options),
      responses: { 200: { description: "Usage map", content: jsonContent(data(z.record(z.string(), z.unknown()))) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await listSongUsage(deps, c.get("identity").actor) }),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/songs/{id}",
      tags: ["Songs"],
      summary: "Song details",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam },
      responses: { 200: { description: "Song", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await getSong(deps, c.get("identity").actor, c.req.param("id")) }),
  );

  app.openapi(
    createRoute({
      method: "patch",
      path: "/songs/{id}",
      tags: ["Songs"],
      summary: "Update a song",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam, body: { content: jsonContent(songSchema), required: true } },
      responses: { 200: { description: "Updated", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) =>
      c.json({ data: await updateSong(deps, c.get("identity").actor, c.req.param("id"), await c.req.json()) }),
  );

  app.openapi(
    createRoute({
      method: "delete",
      path: "/songs/{id}",
      tags: ["Songs"],
      summary: "Delete a song",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam },
      responses: { 200: { description: "Deleted", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await deleteSong(deps, c.get("identity").actor, c.req.param("id")) }),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/songs/{id}/transpose",
      tags: ["Songs"],
      summary: "Transpose chords to a tone or semitone offset",
      security: dualSecurity,
      middleware: auth(options),
      request: {
        params: idParam,
        body: { content: jsonContent(z.object({ tone: z.string().optional(), semitones: z.number().int().optional() })), required: true },
      },
      responses: { 200: { description: "Transposed", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) =>
      c.json({ data: await transposeSong(deps, c.get("identity").actor, c.req.param("id"), await c.req.json()) }),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/songs/{id}/usage",
      tags: ["Songs"],
      summary: "Song usage summary and recent service plan items",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam },
      responses: { 200: { description: "Song usage", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await getSongUsage(deps, c.get("identity").actor, c.req.param("id")) }),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/songs/{id}/stage",
      tags: ["Songs"],
      summary: "Lightweight, offline-friendly stage payload",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam },
      responses: { 200: { description: "Stage song", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await getStageSong(deps, c.get("identity").actor, c.req.param("id")) }),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/songs/{id}/arrangements",
      tags: ["Songs"],
      summary: "Accessible department notes and formation",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam },
      responses: { 200: { description: "Arrangements", content: jsonContent(data(z.array(z.unknown()))) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await getArrangements(deps, c.get("identity").actor, c.req.param("id")) }),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/songs/{id}/notes",
      tags: ["Songs"],
      summary: "Save section notes (department leader/admin)",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam, body: { content: jsonContent(z.unknown()), required: true } },
      responses: { 200: { description: "Saved", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) =>
      c.json({
        data: await saveSectionNotes(deps, c.get("identity").actor, c.req.param("id"), await c.req.json()),
      }),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/songs/{id}/formation",
      tags: ["Songs"],
      summary: "Save department formation (department leader/admin)",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam, body: { content: jsonContent(z.unknown()), required: true } },
      responses: { 200: { description: "Saved", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) =>
      c.json({
        data: await saveFormation(deps, c.get("identity").actor, c.req.param("id"), await c.req.json()),
      }),
  );
}
