import type { Geometry } from "geojson"
import { cql } from "../src/"

interface Feature {
  name: string | null
  population: number
  areaHa: number
  status: "active" | "inactive"
  geometry: Geometry | null
}

const q = cql<Feature>()

void q("name", "like", "Jati%")
void q(q.prop("name"), "like", "Jati%")
void q(q.casei(q.prop("name")), "like", "jati%")
void q("status", "in", ["active"])
void q(q.prop("status"), "in", ["active", "inactive"])
void q.between(q.prop("areaHa"), 10, 50)
void q.between(q.fun<number>("area", q.prop("geometry")), 10, 50)
void q.isNull(q.prop("geometry"))
void q.not(q.isNull(q.prop("geometry")))

// @ts-expect-error numeric queryables do not accept LIKE patterns
void q("population", "like", "10%")

// @ts-expect-error LIKE values must be strings
void q("name", "like", 10)

// @ts-expect-error literal-union membership rejects out-of-domain values
void q("status", "in", ["archived"])

// @ts-expect-error numeric membership rejects string members
void q("population", "in", ["1"])

// @ts-expect-error typed membership requires at least one value
void q("status", "in", [])

// @ts-expect-error BETWEEN rejects string bounds for numeric properties
void q.between(q.prop("areaHa"), "10", 50)

// @ts-expect-error BETWEEN only accepts numeric expressions
void q.between(q.prop("status"), 10, 50)
