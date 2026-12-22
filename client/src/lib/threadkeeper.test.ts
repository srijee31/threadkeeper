import { describe, expect, it } from "vitest";
import { handoffsForProject, latestHandoffForProject, parseLinkLines, type Handoff } from "./threadkeeper";

const handoff = (id: string, projectId: string, updatedAt: string): Handoff => ({
  id,
  projectId,
  task: "Draft launch page",
  progress: "Outlined the structure",
  nextAction: "Write the opening section",
  notes: "",
  links: [],
  files: [],
  createdAt: updatedAt,
  updatedAt,
});

describe("handoff selection", () => {
  it("sorts a project's handoffs newest first and excludes other projects", () => {
    const rows = [
      handoff("old", "p1", "2026-01-01T09:00:00.000Z"),
      handoff("other", "p2", "2026-03-01T09:00:00.000Z"),
      handoff("new", "p1", "2026-02-01T09:00:00.000Z"),
    ];
    expect(handoffsForProject(rows, "p1").map((row) => row.id)).toEqual(["new", "old"]);
    expect(latestHandoffForProject(rows, "p1")?.id).toBe("new");
  });

  it("returns no latest handoff when a project has no saved context", () => {
    expect(latestHandoffForProject([], "p1")).toBeUndefined();
  });
});

describe("parseLinkLines", () => {
  it("adds https, de-duplicates valid links, and reports invalid lines", () => {
    expect(parseLinkLines("example.com\nhttps://example.com/\nnot a url")).toEqual({
      links: ["https://example.com/"],
      invalid: ["not a url"],
    });
  });

  it("rejects non-http protocols", () => {
    expect(parseLinkLines("javascript:alert(1)").invalid).toEqual(["javascript:alert(1)"]);
  });
});
