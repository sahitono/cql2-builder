import { cql } from "../src/"

interface Feature {
  name: string | null
  areaHa: number
  population: number
}

const q = cql<Feature>()

void q.casei("Jati")
void q.casei(q.prop("name"))
void q.accenti("Jati%")
void q.accenti(q.prop("name"))
void q(q.casei(q.prop("name")), "like", q.accenti("Jati%"))
void q.add(1, q.prop("areaHa"))
void q.subtract(q.prop("areaHa"), 1)
void q.multiply(q.prop("areaHa"), 2)
void q.divide(q.prop("areaHa"), 2)
void q.modulo(q.prop("areaHa"), 2)
void q.integerDivide(q.prop("areaHa"), 2)
void q.power(q.prop("areaHa"), 2)
void q.arithmetic("^", q.prop("areaHa"), 2)
void q(q.add(q.prop("areaHa"), 1), ">", 10)
void q.between(
  q.prop("areaHa"),
  q.add(q.prop("areaHa"), 1),
  q.multiply(q.prop("areaHa"), 2),
)

// @ts-expect-error arithmetic rejects string properties
void q.add(q.prop("name"), 1)

// @ts-expect-error arithmetic rejects string literals
void q.subtract("10", 1)

// @ts-expect-error casei rejects numeric properties
void q.casei(q.prop("population"))

// @ts-expect-error accenti rejects numeric literals
void q.accenti(10)

// @ts-expect-error LIKE patterns reject property references
void q("name", "like", q.prop("name"))

// @ts-expect-error LIKE patterns reject numeric values
void q("name", "like", 10)

// @ts-expect-error arithmetic tokens are limited to the standard seven
void q.arithmetic("**", q.prop("areaHa"), 2)

// @ts-expect-error arithmetic requires numeric expressions
void q.multiply(q.casei(q.prop("name")), 2)
