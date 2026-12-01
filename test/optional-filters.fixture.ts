import type { Predicate } from "../src/"
import { cql } from "../src/"

interface Feature {
  areaHa: number
  name: string
  enabled: boolean
}

const q = cql<Feature>()

declare const minArea: number | null
declare const name: string | undefined
declare const enabled: boolean | undefined

void q.optional(minArea, value => q("areaHa", ">=", value))
void q.optional(name, value => q("name", "like", value))
void q.optional(enabled, value => q("enabled", "=", value))
void q.optional(0, value => q("areaHa", ">=", value))
void q.optional(false, value => q("enabled", "=", value))
void q.optional("", value => q("name", "like", value))

void q.andOptional()
void q.andOptional(null, undefined)
void q.andOptional(q("areaHa", ">", 10), null, q("name", "like", "Jati%"))

const maybeFilter: Predicate | undefined = q.andOptional(q("areaHa", ">", 10))

// @ts-expect-error a possibly absent filter must be guarded before stringify
void q.stringify(maybeFilter)

if (maybeFilter !== undefined) {
  void q.stringify(maybeFilter)
}
