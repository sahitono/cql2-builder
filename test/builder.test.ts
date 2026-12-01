import type { Geometry } from "geojson"
import { describe, expect, it } from "vitest"
import { cql } from "../src/"

interface Feature {
  name: string | null
  population: number
  areaHa: number
  enabled: boolean
  status: "active" | "inactive"
  tags: string[]
  geometry: Geometry | null
  createdAt: string
  startedAt: string
  endedAt: string
}

const q = cql<Feature>()

describe("cQL2 JSON builder", () => {
  it("composes comparisons and logical predicates", () => {
    const filter = q.and(
      q("population", ">", 10_000),
      q.or(q("status", "=", "active"), q("status", "=", "inactive")),
    )

    expect(filter).toEqual({
      op: "and",
      args: [
        {
          op: ">",
          args: [{ property: "population" }, 10_000],
        },
        {
          op: "or",
          args: [
            {
              op: "=",
              args: [{ property: "status" }, "active"],
            },
            {
              op: "=",
              args: [{ property: "status" }, "inactive"],
            },
          ],
        },
      ],
    })
    expect(JSON.parse(q.stringify(filter))).toEqual(filter)
  })

  it("creates spatial, temporal, and array predicates", () => {
    expect(q("geometry", "s_intersects", q.bbox([0, 0, 1, 1]))).toEqual({
      op: "s_intersects",
      args: [{ property: "geometry" }, { bbox: [0, 0, 1, 1] }],
    })
    expect(q("createdAt", "t_during", q.interval("2026-01-01", ".."))).toEqual({
      op: "t_during",
      args: [{ property: "createdAt" }, { interval: ["2026-01-01", ".."] }],
    })
    expect(q("tags", "a_containedBy", ["foo"])).toEqual({
      op: "a_containedBy",
      args: [{ property: "tags" }, ["foo"]],
    })
  })

  it("creates typed function expressions without adding metadata to JSON", () => {
    expect(q(q.fun<number>("length", q.prop("status")), ">", 3)).toEqual({
      op: ">",
      args: [{
        op: "length",
        args: [{ property: "status" }],
      }, 3],
    })
  })

  it("rejects empty logical groups and non-finite bbox coordinates", () => {
    expect(() => q.and()).toThrow("and requires at least one predicate")
    expect(() => q.or()).toThrow("or requires at least one predicate")
    expect(() => q.bbox([0, 0, Infinity, 1])).toThrow("BBOX coordinates must be finite numbers")
  })

  it("leaves a one-element logical group unchanged", () => {
    const filter = q("status", "=", "active")
    expect(q.and(filter)).toBe(filter)
    expect(q.or(filter)).toBe(filter)
  })

  it("builds LIKE predicates and preserves pattern escapes", () => {
    expect(q("name", "like", "Jati%")).toEqual({
      op: "like",
      args: [{ property: "name" }, "Jati%"],
    })

    const escaped = "50\\%_off"
    expect(q(q.prop("name"), "like", escaped)).toEqual({
      op: "like",
      args: [{ property: "name" }, escaped],
    })
    expect(q(q.prop("name"), "like", "a\\b%")).toEqual({
      op: "like",
      args: [{ property: "name" }, "a\\b%"],
    })
  })

  it("builds null checks and negates them", () => {
    const isNull = q.isNull(q.prop("geometry"))
    expect(isNull).toEqual({
      op: "isNull",
      args: [{ property: "geometry" }],
    })
    expect(q.not(isNull)).toEqual({
      op: "not",
      args: [{ op: "isNull", args: [{ property: "geometry" }] }],
    })
  })

  it("builds inclusive BETWEEN ranges in the supplied order", () => {
    expect(q.between(q.prop("areaHa"), 10, 50)).toEqual({
      op: "between",
      args: [{ property: "areaHa" }, 10, 50],
    })
    expect(q.between(q.prop("areaHa"), 50, 10)).toEqual({
      op: "between",
      args: [{ property: "areaHa" }, 50, 10],
    })
  })

  it("builds membership lists and rejects empty dynamic lists", () => {
    expect(q("status", "in", ["active"])).toEqual({
      op: "in",
      args: [{ property: "status" }, ["active"]],
    })
    expect(q("status", "in", ["active", "inactive"])).toEqual({
      op: "in",
      args: [{ property: "status" }, ["active", "inactive"]],
    })
    expect(q(q.prop("status"), "in", ["active"])).toEqual({
      op: "in",
      args: [{ property: "status" }, ["active"]],
    })
    expect(q.not(q("status", "in", ["active"]))).toEqual({
      op: "not",
      args: [{ op: "in", args: [{ property: "status" }, ["active"]] }],
    })

    const empty = [] as unknown as [string, ...string[]]
    expect(() => q("name", "in", empty)).toThrow("in requires at least one value")
  })

  it("builds the worked LIKE and BETWEEN filter", () => {
    const filter = q.and(
      q("name", "like", "Jati%"),
      q.between(q.prop("areaHa"), 10, 50),
    )

    expect(filter).toEqual({
      op: "and",
      args: [
        {
          op: "like",
          args: [{ property: "name" }, "Jati%"],
        },
        {
          op: "between",
          args: [{ property: "areaHa" }, 10, 50],
        },
      ],
    })
  })

  it("composes casei and accenti on literals, references and LIKE patterns", () => {
    expect(q.casei("Jati")).toEqual({
      op: "casei",
      args: ["Jati"],
    })
    expect(q.accenti(q.prop("name"))).toEqual({
      op: "accenti",
      args: [{ property: "name" }],
    })
    expect(q(q.casei(q.prop("name")), "like", q.accenti("Jati%"))).toEqual({
      op: "like",
      args: [
        { op: "casei", args: [{ property: "name" }] },
        { op: "accenti", args: ["Jati%"] },
      ],
    })
    expect(q(q.casei(q.prop("name")), "=", q.casei("Jati"))).toEqual({
      op: "=",
      args: [
        { op: "casei", args: [{ property: "name" }] },
        { op: "casei", args: ["Jati"] },
      ],
    })
  })

  it("serializes all seven arithmetic tokens", () => {
    expect(q.add(q.prop("areaHa"), 1)).toEqual({
      op: "+",
      args: [{ property: "areaHa" }, 1],
    })
    expect(q.subtract(q.prop("areaHa"), 1)).toEqual({
      op: "-",
      args: [{ property: "areaHa" }, 1],
    })
    expect(q.multiply(q.prop("areaHa"), 2)).toEqual({
      op: "*",
      args: [{ property: "areaHa" }, 2],
    })
    expect(q.divide(q.prop("areaHa"), 2)).toEqual({
      op: "/",
      args: [{ property: "areaHa" }, 2],
    })
    expect(q.modulo(q.prop("areaHa"), 2)).toEqual({
      op: "%",
      args: [{ property: "areaHa" }, 2],
    })
    expect(q.integerDivide(q.prop("areaHa"), 2)).toEqual({
      op: "div",
      args: [{ property: "areaHa" }, 2],
    })
    expect(q.power(q.prop("areaHa"), 2)).toEqual({
      op: "^",
      args: [{ property: "areaHa" }, 2],
    })
    expect(q.arithmetic("^", 2, q.prop("areaHa"))).toEqual({
      op: "^",
      args: [2, { property: "areaHa" }],
    })
  })

  it("distinguishes literal and property arithmetic operands", () => {
    expect(q.add(1, 2)).toEqual({
      op: "+",
      args: [1, 2],
    })
    expect(q.subtract(10, q.prop("areaHa"))).toEqual({
      op: "-",
      args: [10, { property: "areaHa" }],
    })
    expect(q.divide(10, q.prop("areaHa"))).toEqual({
      op: "/",
      args: [10, { property: "areaHa" }],
    })
  })

  it("uses nested arithmetic expressions as range bounds", () => {
    const lower = q.add(q.prop("areaHa"), 10)
    const upper = q.subtract(q.multiply(q.prop("areaHa"), 2), 1)

    expect(q.between(q.prop("areaHa"), lower, upper)).toEqual({
      op: "between",
      args: [
        { property: "areaHa" },
        {
          op: "+",
          args: [{ property: "areaHa" }, 10],
        },
        {
          op: "-",
          args: [
            { op: "*", args: [{ property: "areaHa" }, 2] },
            1,
          ],
        },
      ],
    })
    expect(q(q.add(q.prop("areaHa"), 1), ">", 10)).toEqual({
      op: ">",
      args: [
        { op: "+", args: [{ property: "areaHa" }, 1] },
        10,
      ],
    })
  })

  it("matches the Annex C spatial, temporal and array token tables", () => {
    const spatialOps = [
      "s_intersects",
      "s_contains",
      "s_crosses",
      "s_disjoint",
      "s_equals",
      "s_overlaps",
      "s_touches",
      "s_within",
    ] as const
    for (const op of spatialOps) {
      expect(q("geometry", op, q.bbox([0, 0, 1, 1]))).toEqual({
        op,
        args: [{ property: "geometry" }, { bbox: [0, 0, 1, 1] }],
      })
    }

    const temporalOps = [
      "t_after",
      "t_before",
      "t_contains",
      "t_disjoint",
      "t_during",
      "t_equals",
      "t_finishedBy",
      "t_finishes",
      "t_intersects",
      "t_meets",
      "t_metBy",
      "t_overlappedBy",
      "t_overlaps",
      "t_startedBy",
      "t_starts",
    ] as const
    for (const op of temporalOps) {
      expect(q("createdAt", op, q.interval("2026-01-01", "2026-01-02"))).toEqual({
        op,
        args: [{ property: "createdAt" }, { interval: ["2026-01-01", "2026-01-02"] }],
      })
    }

    const arrayOps = ["a_equals", "a_contains", "a_containedBy", "a_overlaps"] as const
    for (const op of arrayOps) {
      expect(q("tags", op, ["foo"])).toEqual({
        op,
        args: [{ property: "tags" }, ["foo"]],
      })
    }
  })

  it("supports interval endpoints and primitive or extension array operands", () => {
    expect(q.interval("2026-01-01", "..")).toEqual({
      interval: ["2026-01-01", ".."],
    })
    expect(q.interval(q.prop("startedAt"), q.prop("endedAt"))).toEqual({
      interval: [{ property: "startedAt" }, { property: "endedAt" }],
    })
    expect(q.interval(q.fun<string>("start"), q.fun<string>("end"))).toEqual({
      interval: [
        { op: "start", args: [] },
        { op: "end", args: [] },
      ],
    })

    expect(q("tags", "a_equals", [])).toEqual({
      op: "a_equals",
      args: [{ property: "tags" }, []],
    })
    expect(q("tags", "a_contains", ["foo", "bar"])).toEqual({
      op: "a_contains",
      args: [{ property: "tags" }, ["foo", "bar"]],
    })
    expect(q.expr<boolean>("a_equals", q.prop("tags"), [["nested"], q.prop("startedAt")])).toEqual({
      op: "a_equals",
      args: [
        { property: "tags" },
        [["nested"], { property: "startedAt" }],
      ],
    })
  })

  it("skips optional builds for null and undefined and invokes otherwise once", () => {
    const shouldNotRun = () => {
      throw new Error("optional callback should not run")
    }
    expect(q.optional(null, shouldNotRun)).toBeUndefined()
    expect(q.optional(undefined, shouldNotRun)).toBeUndefined()

    let calls = 0
    const filter = q.optional(42, (value) => {
      calls += 1
      return q("areaHa", ">=", value)
    })
    expect(calls).toBe(1)
    expect(filter).toEqual({
      op: ">=",
      args: [{ property: "areaHa" }, 42],
    })

    const error = new Error("build failed")
    expect(() => q.optional(1, () => {
      throw error
    })).toThrow(error)
  })

  it("preserves falsy optional values", () => {
    expect(q.optional(0, value => q("areaHa", ">=", value))).toEqual({
      op: ">=",
      args: [{ property: "areaHa" }, 0],
    })
    expect(q.optional(false, value => q("enabled", "=", value))).toEqual({
      op: "=",
      args: [{ property: "enabled" }, false],
    })
    expect(q.optional("", value => q("name", "like", value))).toEqual({
      op: "like",
      args: [{ property: "name" }, ""],
    })
  })

  it("composes optional predicates in order and omits absent terms", () => {
    expect(q.andOptional()).toBeUndefined()
    expect(q.andOptional(null, undefined)).toBeUndefined()

    const active = q("status", "=", "active")
    expect(q.andOptional(active)).toBe(active)
    expect(q.andOptional(null, active, undefined)).toBe(active)

    const large = q("areaHa", ">", 10)
    expect(q.andOptional(active, null, large, undefined)).toEqual({
      op: "and",
      args: [active, large],
    })

    const shouldNotRun = () => {
      throw new Error("optional callback should not run")
    }
    const mixed = q.andOptional(
      q.optional(null, shouldNotRun),
      q.optional("Jati", value => q("name", "like", `${value}%`)),
      q("enabled", "=", true),
      q.optional(10, value => q("areaHa", ">=", value)),
    )
    if (mixed === undefined) {
      throw new Error("expected a mixed filter")
    }

    expect(JSON.parse(q.stringify(mixed))).toEqual({
      op: "and",
      args: [
        { op: "like", args: [{ property: "name" }, "Jati%"] },
        { op: "=", args: [{ property: "enabled" }, true] },
        { op: ">=", args: [{ property: "areaHa" }, 10] },
      ],
    })
  })

  it("omits filter parameters when both optional inputs are absent", () => {
    const minArea: number | null = null
    const name: string | undefined = undefined
    const filter = q.andOptional(
      q.optional(minArea, value => q("areaHa", ">=", value)),
      q.optional(name, value => q("name", "like", value)),
    )
    const params: Record<string, string> = {}
    if (filter !== undefined) {
      params["filter-lang"] = "cql2-json"
      params.filter = q.stringify(filter)
    }

    expect(filter).toBeUndefined()
    expect(params).toEqual({})
  })
})
