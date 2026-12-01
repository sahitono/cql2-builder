import type { Expr } from "./builder"
import { parseJSON } from "cql2-filters-parser"

const NON_LITERAL_KEYS = new Set(["property", "op", "type", "date", "timestamp", "interval"])

function quoteText(value: string): string {
  return value.length === 0 ? "''" : `'${value.replaceAll("'", "''")}'`
}

function assertSupportedIntervals(value: unknown): void {
  if (Array.isArray(value)) {
    value.forEach(assertSupportedIntervals)
    return
  }
  if (value === null || typeof value !== "object") {
    return
  }

  if ("interval" in value) {
    const interval = (value as { interval?: unknown }).interval
    if (Array.isArray(interval) && interval.some(endpoint => typeof endpoint !== "string")) {
      throw new Error("toText does not support property or expression interval endpoints")
    }
  }

  Object.values(value).forEach(assertSupportedIntervals)
}

function prepareTextLiterals(filter: Expr<unknown>): {
  filter: Expr<unknown>
  literals: Map<string, string>
} {
  const prefix = `\uE000cql2-${Math.random().toString(36).slice(2)}-`
  const literals = new Map<string, string>()
  let index = 0

  const visit = (value: unknown, key?: string): unknown => {
    if (typeof value === "string") {
      if (key !== undefined && NON_LITERAL_KEYS.has(key)) {
        return value
      }
      const sentinel = `${prefix}${index++}\uE001`
      literals.set(sentinel, value)
      return sentinel
    }
    if (Array.isArray(value)) {
      return value.map(item => visit(item, key))
    }
    if (value !== null && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value).map(([childKey, childValue]) => [
          childKey,
          visit(childValue, childKey),
        ]),
      )
    }
    return value
  }

  return {
    filter: visit(filter) as Expr<unknown>,
    literals,
  }
}

function restoreTextLiterals(text: string, literals: Map<string, string>): string {
  let result = text
  for (const [sentinel, value] of literals) {
    result = result.replaceAll(`'${sentinel}'`, quoteText(value))
  }
  return result
}

export function toText(filter: Expr<unknown>) {
  assertSupportedIntervals(filter)
  const prepared = prepareTextLiterals(filter)
  return restoreTextLiterals(parseJSON(prepared.filter).toText(), prepared.literals)
}
