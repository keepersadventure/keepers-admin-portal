import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const detail = fs.readFileSync(
  path.join(__dirname, "../app/(admin)/trips/[id]/page.tsx"),
  "utf8",
);
const list = fs.readFileSync(
  path.join(__dirname, "../app/(admin)/trips/page.tsx"),
  "utf8",
);

describe("admin trip lifecycle controls", () => {
  it("limits publish actions to valid current states", () => {
    assert.match(list, /hidden: s !== "draft"/);
    assert.match(list, /hidden: s !== "published"/);
    assert.match(detail, /data\.publishStatus === "draft"/);
    assert.match(detail, /Close registration/);
    assert.match(detail, /Ordinary edits are locked/);
  });

  it("locks historical edits and completed attendance rewrites", () => {
    assert.match(detail, /\["completed", "cancelled"\]\.includes\(data\.publishStatus/);
    assert.match(detail, /data\.publishStatus === "completed" && Boolean\(p\.attendanceStatus\)/);
  });
});
