import type { Geometry } from "geojson"
import { describe, expect, it } from "vitest"
import { cql } from "../src/"
import { toText } from "../src/text"

interface Feature {
  name: string | null
  areaHa: number
  status: "active" | "inactive"
  tags: string[]
  geometry: Geometry | null
  createdAt: string
  startedAt: string
  endedAt: string
}

const q = cql<Feature>()

describe("cQL2 text adapter", () => {
  it("converts advanced comparison predicates", () => {
    expect(toText(q("name", "like", "Jati%"))).toBe("name LIKE 'Jati%'")
    expect(toText(q.isNull(q.prop("geometry")))).toBe("geometry IS NULL")
    expect(toText(q.not(q.isNull(q.prop("geometry"))))).toBe("geometry IS NOT NULL")
    expect(toText(q.between(q.prop("areaHa"), 10, 50))).toBe("areaHa BETWEEN 10 AND 50")
    expect(toText(q("status", "in", ["active", "inactive"]))).toBe(
      "status IN ('active', 'inactive')",
    )
    expect(toText(q.not(q("status", "in", ["active"])))).toBe("status NOT IN ('active')")
  })

  it("converts string modifiers and arithmetic expressions", () => {
    expect(toText(q(q.casei(q.prop("name")), "like", q.accenti("Jati%")))).toBe(
      "CASEI(name) LIKE ACCENTI('Jati%')",
    )
    expect(toText(q.add(q.prop("areaHa"), 1))).toBe("areaHa + 1")
    expect(toText(q.subtract(q.prop("areaHa"), 1))).toBe("areaHa - 1")
    expect(toText(q.multiply(q.prop("areaHa"), 2))).toBe("areaHa * 2")
    expect(toText(q.divide(q.prop("areaHa"), 2))).toBe("areaHa / 2")
    expect(toText(q.modulo(q.prop("areaHa"), 2))).toBe("areaHa % 2")
    expect(toText(q.integerDivide(q.prop("areaHa"), 2))).toBe("areaHa DIV 2")
    expect(toText(q.power(q.prop("areaHa"), 2))).toBe("areaHa ^ 2")
    expect(toText(q(q.power(q.add(q.prop("areaHa"), 1), 2), ">", 10))).toBe(
      "(areaHa + 1) ^ 2 > 10",
    )
    expect(toText(q.between(
      q.prop("areaHa"),
      q.add(q.prop("areaHa"), 1),
      q.multiply(q.prop("areaHa"), 2),
    ))).toBe("areaHa BETWEEN areaHa + 1 AND areaHa * 2")
  })

  it("escapes quoted and empty string literals", () => {
    expect(toText(q("name", "=", "O'Brien"))).toBe("name = 'O''Brien'")
    expect(toText(q("name", "=", ""))).toBe("name = ''")
    expect(toText(q("name", "like", ""))).toBe("name LIKE ''")
    expect(toText(q("name", "in", ["O'Brien", "Smith"]))).toBe(
      "name IN ('O''Brien', 'Smith')",
    )
    expect(toText(q("name", "like", "50\\%_off"))).toBe("name LIKE '50\\%_off'")
  })

  it("converts spatial, temporal and array families", () => {
    expect(toText(q("geometry", "s_intersects", q.bbox([0, 0, 1, 1])))).toBe(
      "S_INTERSECTS(geometry, BBOX(0, 0, 1, 1))",
    )
    expect(toText(q("geometry", "s_within", {
      type: "Point",
      coordinates: [110, -7],
    }))).toBe("S_WITHIN(geometry, POINT(110 -7))")
    expect(toText(q("createdAt", "t_during", q.interval("2026-01-01", "2026-12-31")))).toBe(
      "t_during(createdAt, INTERVAL('2026-01-01', '2026-12-31'))",
    )
    const mixedCaseTemporalOps = [
      "t_finishedBy",
      "t_metBy",
      "t_overlappedBy",
      "t_startedBy",
    ] as const
    for (const op of mixedCaseTemporalOps) {
      expect(toText(q("createdAt", op, q.interval("2026-01-01", "2026-12-31")))).toBe(
        `${op}(createdAt, INTERVAL('2026-01-01', '2026-12-31'))`,
      )
    }
    expect(toText(q("createdAt", "t_after", q.timestamp("2026-01-01T00:00:00Z")))).toBe(
      "t_after(createdAt, TIMESTAMP('2026-01-01T00:00:00.000Z'))",
    )
    expect(toText(q("tags", "a_containedBy", ["foo", "bar"]))).toBe(
      "A_CONTAINEDBY(tags, ('foo', 'bar'))",
    )
    expect(toText(q("tags", "a_equals", []))).toBe("A_EQUALS(tags, ())")
    expect(toText(q.expr<boolean>("a_equals", q.prop("tags"), ["a", 1, true]))).toBe(
      "A_EQUALS(tags, ('a', 1, TRUE))",
    )
  })

  it("converts nested predicates with quoted literals", () => {
    const filter = q.and(
      q("name", "=", "O'Brien"),
      q.or(q("areaHa", ">", 10), q("areaHa", "<", 1)),
    )

    expect(toText(filter)).toBe(
      "name = 'O''Brien' AND (areaHa > 10 OR areaHa < 1)",
    )
  })

  it("rejects interval property endpoints unsupported by the pinned parser", () => {
    const filter = q("createdAt", "t_during", q.interval(
      q.prop("startedAt"),
      q.prop("endedAt"),
    ))

    expect(() => toText(filter)).toThrow(
      "toText does not support property or expression interval endpoints",
    )
  })
})
