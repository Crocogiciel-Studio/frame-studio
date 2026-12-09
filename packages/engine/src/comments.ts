import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { projectPaths } from "./project.js";

/** A zone of the frame, in fractions of its width and height. */
export const Zone = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  w: z.number().min(0).max(1),
  h: z.number().min(0).max(1),
});
export type Zone = z.infer<typeof Zone>;

/** A remark pinned on a version: at a time, optionally on a zone, typed or spoken. */
export const Comment = z.object({
  id: z.string(),
  time: z.number().min(0),
  zone: Zone.optional(),
  text: z.string(),
  /** The voice note, relative to the version folder, when it was spoken. */
  audio: z.string().optional(),
  createdAt: z.string(),
  /** `sent` once handed to the agent as part of a batch. */
  status: z.enum(["pending", "sent"]).default("pending"),
});
export type Comment = z.infer<typeof Comment>;

export function commentsPath(slug: string, version: string, root?: string): string {
  if (!/^v\d+$/.test(version)) throw new Error(`version invalide : ${version}`);
  return join(projectPaths(slug, root).versions, version, "comments.json");
}

export function readComments(slug: string, version: string, root?: string): Comment[] {
  const path = commentsPath(slug, version, root);
  return existsSync(path) ? z.array(Comment).parse(JSON.parse(readFileSync(path, "utf8"))) : [];
}

function write(slug: string, version: string, comments: Comment[], root?: string): void {
  writeFileSync(commentsPath(slug, version, root), JSON.stringify(comments, null, 2) + "\n");
}

export function addComment(
  slug: string,
  version: string,
  input: { time: number; zone?: Zone; text: string; audio?: string },
  root?: string,
  now = new Date(),
): Comment {
  const comment = Comment.parse({ ...input, id: randomUUID().slice(0, 8), createdAt: now.toISOString(), status: "pending" });
  write(slug, version, [...readComments(slug, version, root), comment].sort((a, b) => a.time - b.time), root);
  return comment;
}

export function removeComment(slug: string, version: string, id: string, root?: string): void {
  write(slug, version, readComments(slug, version, root).filter((c) => c.id !== id), root);
}

const tc = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;

function where(zone: Zone | undefined): string {
  if (!zone) return "";
  const col = zone.x + zone.w / 2 < 0.34 ? "gauche" : zone.x + zone.w / 2 > 0.66 ? "droite" : "centre";
  const row = zone.y + zone.h / 2 < 0.34 ? "haut" : zone.y + zone.h / 2 > 0.66 ? "bas" : "milieu";
  const box = [zone.x, zone.y, zone.w, zone.h].map((v) => v.toFixed(2)).join(", ");
  return ` [zone ${row}-${col} · x,y,w,h = ${box}]`;
}

/**
 * Marks the pending comments as sent and returns them as one message for the
 * agent: a batch is applied together, into a single new version.
 */
export function takeBatch(slug: string, version: string, root?: string): { message: string; count: number } {
  const all = readComments(slug, version, root);
  const pending = all.filter((c) => c.status === "pending");
  if (pending.length === 0) throw new Error("aucun commentaire en attente");
  write(slug, version, all.map((c) => (c.status === "pending" ? { ...c, status: "sent" as const } : c)), root);
  const lines = pending.map((c, i) => `${i + 1}. à ${tc(c.time)}${where(c.zone)} : ${c.text}${c.audio ? " (note vocale)" : ""}`);
  return {
    count: pending.length,
    message: [
      `Retours sur ${version} (skill \`apply-feedback\`), à appliquer ensemble dans une nouvelle version :`,
      ...lines,
      "",
      `Images aux instants commentés : bin/frame frames versions/${version}/video.mp4 -t ${pending.map((c) => c.time.toFixed(2)).join(",")} -o work/feedback-${version}`,
    ].join("\n"),
  };
}
