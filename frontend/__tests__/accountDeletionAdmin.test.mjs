import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

describe("admin deleted member handling", () => {
  it("member detail hides reactivation controls for deleted accounts", () => {
    const page = readFileSync(join(root, "app/(admin)/members/[id]/page.tsx"), "utf8");
    assert.match(page, /Deleted Member · personal details removed/);
    assert.match(page, /Deleted accounts cannot be reactivated/);
    assert.match(page, /data.status !== "deleted"/);
  });

  it("member drawer does not show deleted personal contact details", () => {
    const drawer = readFileSync(join(root, "components/admin/MemberDrawer.tsx"), "utf8");
    assert.match(drawer, /Deleted Member · personal details removed/);
    assert.match(drawer, /isDeleted \? "Removed"/);
  });
});
