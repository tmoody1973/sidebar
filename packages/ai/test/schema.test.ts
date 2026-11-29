import { Schema } from "firebase/ai";
import { describe, expect, it } from "vitest";
import { plainSchema } from "../src/schema";

describe("plainSchema: the answer format Chrome receives", () => {
  const real = Schema.object({
    properties: {
      ref1: Schema.object({
        properties: { isBill: Schema.boolean(), jurisdiction: Schema.enumString({ enum: ["US", "Wisconsin"] }), congressOrSession: Schema.integer() },
        optionalProperties: ["congressOrSession"],
      }),
    },
  });

  it("the real firebase/ai Schema adds 'nullable' (the cause of AB 38 read as 'US', 2026-11-29)", () => {
    expect(JSON.stringify(real)).toContain('"nullable":false');
  });

  it("drops every 'nullable' and keeps everything else", () => {
    const plain = plainSchema(real);
    expect(JSON.stringify(plain)).not.toContain("nullable");
    expect(plain).toEqual({
      type: "object",
      required: ["ref1"],
      properties: {
        ref1: {
          type: "object",
          required: ["isBill", "jurisdiction"],
          properties: { isBill: { type: "boolean" }, jurisdiction: { type: "string", enum: ["US", "Wisconsin"] }, congressOrSession: { type: "integer" } },
        },
      },
    });
  });
});
