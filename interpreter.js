import fs from "fs"

import { tokenize } from "./lexer.js"
import { parse } from "./parser.js"

export function interpret(ast, flow) {
    const stmtEnv = Object.create(null)

    const rawEnv = Object.create(null)
    const extEnv = Object.create(null)

    const saveEnv = Object.create(null)

    const endEnv = []

    function evalExpr(node, localEnv) {
        let key
        if (node.type === 'Identifier')
            key = JSON.stringify(rawEnv[node.name])
        else key = JSON.stringify(node)

        if (key in stmtEnv) return evalExpr(stmtEnv[key], localEnv)

        switch (node.type) {
            case 'Empty': return function* () { yield undefined }
            case 'Number':
            case 'String':
            case 'Bool': return function* () { yield node.value }
            case 'Fragment':
                return function* () {
                    const innerEnv = Object.create(localEnv)
                    for (const [index, value] of node.value.entries()) {
                        innerEnv.__iter = index
                        for (const v of evalExpr(value, innerEnv)())
                            yield v
                    }
                }
            case 'Identifier':
                if (node.name === '$') {
                    if (!('__iter' in localEnv))
                        throw new Error("'$' can only be used inside loops")
                    return function* () { yield localEnv.__iter }
                }
                if (node.name in localEnv)
                    return evalExpr(localEnv[node.name], localEnv)
                if (node.name in extEnv)
                    return evalExpr(extEnv[node.name], localEnv)
                throw new Error('Undefined identifier: ' + node.name)
            case 'Range':
                return function* () {
                    let from
                    for (const result of evalExpr(node.from, localEnv)())
                        if (typeof result === 'number') { from = result; break }
                    if (typeof from !== 'number')
                        throw new Error("From range must be a number")

                    let to
                    for (const result of evalExpr(node.to, localEnv)())
                        if (typeof result === 'number') { to = result; break }
                    if (typeof to !== 'number')
                        throw new Error("To range must be a number")

                    if (from > to)
                        throw new Error(`Range must be greater than value`)

                    const decimals = (from % 1 === 0) ? 0
                        : from.toString().split('.')[1].length
                    const step = decimals > 0 ? 1 / (10 ** decimals) : 1

                    let current = from
                    while (current <= to + 1e-12) {
                        yield Number(current.toFixed(decimals))
                        current += step
                    }
                }
            case 'Repeat':
                return function* () {
                    let amount
                    for (const result of evalExpr(node.right, localEnv)())
                        if (typeof result === 'number') { amount = result; break }
                    if (typeof amount !== 'number')
                        throw new Error("Repeat amount must be a number")

                    const innerEnv = Object.create(localEnv)
                    for (let i = 0; i < amount; i++) {
                        innerEnv.__iter = i
                        for (const value of evalExpr(node.left, innerEnv)())
                            yield value
                    }
                }
            case 'Unary':
                return function* () {
                    for (const value of evalExpr(node.expr, localEnv)())
                        if (node.op === '-') {
                            if (typeof value !== "number") { yield value; continue }
                            yield -value
                        }
                }
            case "Binary":
                return function* () {
                    let valid
                    for (const lv of evalExpr(node.left, localEnv)())
                        for (const rv of evalExpr(node.right, localEnv)()) {
                            if (typeof lv === 'boolean' || typeof rv === 'boolean') continue

                            if ((typeof lv !== 'number' || typeof rv !== 'number') && node.op !== 'PLUS')
                                continue
                            valid = true

                            if (lv === undefined && rv === undefined) { yield undefined; continue }
                            else if (lv === undefined) { yield rv; continue }
                            else if (rv === undefined) { yield lv; continue }

                            switch (node.op) {
                                case 'PLUS': yield lv + rv; break
                                case 'MINUS': yield lv - rv; break
                                case 'STAR': yield lv * rv; break
                                case 'PERCENT': yield lv / rv; break
                                case 'CARET': yield lv ** rv; break
                                case 'ROOT': yield lv ** (1 / rv); break
                                case 'TILDE': yield lv - rv > 0 ? lv - rv : rv - lv; break
                                case 'APROX': yield (lv + rv) / 2; break
                                case 'GT': yield lv > rv; break
                                case 'LT': yield lv < rv; break
                                case 'GTE': yield lv >= rv; break
                                case 'LTE': yield lv <= rv; break
                                case 'GTGT': yield lv > rv ? lv : rv; break
                                case 'LTLT': yield lv < rv ? lv : rv; break
                            }
                        }
                    if (!valid) yield valid
                }
            case 'Equality':
                return function* () {
                    for (const lv of evalExpr(node.left, localEnv)())
                        for (const rv of evalExpr(node.right, localEnv)())
                            if (node.op === 'EQ') yield lv === rv
                            else if (node.op === 'NOTEQ') yield lv !== rv
                }
            case 'Absolute':
                return function* () {
                    const equal = node.op === 'ABEQ'

                    let result = true
                    for (const lv of evalExpr(node.left, localEnv)()) {
                        for (const rv of evalExpr(node.right, localEnv)())
                            if (equal) { if (lv !== rv) { result = false; break } }
                            else { if (lv === rv) { result = false; break } }
                        if (!result) break
                    }

                    yield result
                }
            case 'And':
                return function* () {
                    for (const lv of evalExpr(node.left, localEnv)()) {
                        if (typeof lv !== 'boolean') continue
                        if (lv === false) { yield lv; return }
                        for (const rv of evalExpr(node.right, localEnv)()) {
                            if (typeof rv !== 'boolean') continue
                            yield rv
                        }
                    }
                }
            case 'Or':
                return function* () {
                    for (const lv of evalExpr(node.left, localEnv)()) {
                        if (typeof lv !== 'boolean') continue
                        if (lv === true) { yield lv; return }
                        for (const rv of evalExpr(node.right, localEnv)()) {
                            if (typeof rv !== 'boolean') continue
                            yield rv
                        }
                    }
                }
            case 'Defragment':
                return function* () {
                    const expr = evalExpr(node.expr, localEnv)()
                    switch (node.term) {
                        case 'Random': {
                            let random

                            let count = 0
                            for (const value of expr) {
                                count++
                                if (Math.random() < 1 / count)
                                    random = value
                            }

                            yield random
                            break
                        }
                        case 'Count': {
                            let count = 0
                            for (const value of expr)
                                if (node.condition) {
                                    let matched = false
                                    for (const result of evalExpr(node.condition, localEnv)())
                                        if (value === result) { matched = true; break }
                                    if (matched) count++
                                } else count++
                            yield count
                            break
                        }
                        case 'Entropy': {
                            const uniques = []
                            for (const v of expr) {
                                let exists = false
                                for (const u of uniques)
                                    if (u === v) { exists = true; break }
                                if (!exists) uniques.push(v)
                            }
                            yield uniques.length
                            break
                        }
                        case 'Prob': {
                            let total = 0
                            if (node.condition) {
                                let match = 0
                                for (const value of expr) {
                                    for (const result of evalExpr(node.condition, localEnv)())
                                        if (value === result) match++
                                    total++
                                }
                                yield match / total
                            } else {
                                const map = new Map()
                                for (const value of expr) {
                                    map.set(value, (map.get(value) || 0) + 1)
                                    total++
                                }
                                for (const [_, count] of map)
                                    yield count / total
                            }
                            break
                        }
                        case 'Equal': {
                            if (!node.condition)
                                throw new Error('Equal defragment requires a condition')

                            const leftGen = expr[Symbol.iterator]()
                            const rightGen = evalExpr(node.condition, localEnv)()[Symbol.iterator]()

                            while (true) {
                                const L = leftGen.next()
                                const R = rightGen.next()

                                if (L.done !== R.done) { yield false; return }
                                if (L.done && R.done) { yield true; return }

                                if (L.value !== R.value) { yield false; return }
                            }
                        }
                        case 'NotEqual': {
                            if (!node.condition)
                                throw new Error('Not equal defragment requires a condition')

                            const leftGen = expr[Symbol.iterator]()
                            const rightGen = evalExpr(node.condition, localEnv)()[Symbol.iterator]()

                            while (true) {
                                const L = leftGen.next()
                                const R = rightGen.next()

                                if (L.done !== R.done) { yield true; return }
                                if (L.done && R.done) { yield false; return }

                                if (L.value !== R.value) { yield true; return }
                            }
                        }
                        case 'Absolute': {
                            let prev
                            let first = true
                            for (const value of expr) {
                                if (node.condition) {
                                    for (const result of evalExpr(node.condition, localEnv)())
                                        if (value !== result) { yield false; return }
                                } else {
                                    if (first) first = false
                                    else if (prev !== value) { yield false; return }
                                    prev = value
                                }
                            }
                            yield true
                            break
                        }
                        case 'NotAbsolute': {
                            let prev
                            let first = true
                            for (const value of expr) {
                                if (node.condition) {
                                    for (const result of evalExpr(node.condition, localEnv)())
                                        if (value === result) { yield false; return }
                                } else {
                                    if (first) first = false
                                    else if (prev === value) { yield false; return }
                                    prev = value
                                }
                            }
                            yield true
                            break
                        }
                        case 'True': {
                            let valid
                            for (const value of expr) {
                                if (value === false) { yield false; return }
                                if (node.condition) {
                                    let match
                                    for (const result of evalExpr(node.condition, localEnv)())
                                        if (value === result || value === true) { match = true; break }
                                    if (!match) continue
                                } else if (typeof value !== 'boolean') continue
                                valid = true
                            }
                            yield valid
                            break
                        }
                        case 'False': {
                            let valid
                            for (const value of expr) {
                                if (value === true) { yield false; return }
                                if (node.condition) {
                                    let match
                                    for (const result of evalExpr(node.condition, localEnv)())
                                        if (value === result || value === false) { match = true; break }
                                    if (!match) continue
                                } else if (typeof value !== 'boolean') continue
                                valid = true
                            }
                            yield valid
                            break
                        }
                        case 'Some': {
                            if (!node.condition)
                                throw new Error('Some defragment requires a condition')

                            for (const value of expr)
                                for (const result of evalExpr(node.condition, localEnv)())
                                    if (value === result) { yield true; return }

                            yield false
                            break
                        }
                        case 'Greater': {
                            if (!node.condition)
                                throw new Error('Greater defragment requires a condition')

                            let valid
                            for (const value of expr) {
                                if (typeof value !== 'number') continue
                                for (const result of evalExpr(node.condition, localEnv)()) {
                                    if (typeof result !== 'number') { continue }
                                    if (value <= result) { yield false; return }
                                    valid = true
                                }
                            }

                            yield valid
                            break
                        }
                        case 'Lower': {
                            if (!node.condition)
                                throw new Error('Lower defragment requires a condition')

                            let valid
                            for (const value of expr) {
                                if (typeof value !== 'number') continue
                                for (const result of evalExpr(node.condition, localEnv)()) {
                                    if (typeof result !== 'number') { continue }
                                    if (value >= result) { yield false; return }
                                    valid = true
                                }
                            }

                            yield valid
                            break
                        }
                        case 'GreaterEqual': {
                            if (!node.condition)
                                throw new Error('Greater or equal defragment requires a condition')

                            let valid
                            for (const value of expr) {
                                if (typeof value !== 'number') continue
                                for (const result of evalExpr(node.condition, localEnv)()) {
                                    if (typeof result !== 'number') { continue }
                                    if (value < result) { yield false; return }
                                    valid = true
                                }
                            }

                            yield valid
                            break
                        }
                        case 'LowerEqual': {
                            if (!node.condition)
                                throw new Error('Lower or equal defragment requires a condition')

                            let valid
                            for (const value of expr) {
                                if (typeof value !== 'number') continue
                                for (const result of evalExpr(node.condition, localEnv)()) {
                                    if (typeof result !== 'number') { continue }
                                    if (value > result) { yield false; return }
                                    valid = true
                                }
                            }

                            yield valid
                            break
                        }
                        case 'ClampMax': {
                            if (!node.condition)
                                throw new Error('Clamp max defragment requires a condition')

                            let limit
                            for (const result of evalExpr(node.condition, localEnv)())
                                if (typeof result === 'number') { limit = result; break }
                            if (typeof limit !== 'number') { yield undefined; break }

                            let valid
                            for (const value of expr) {
                                if (typeof value !== 'number') continue
                                valid = true

                                if (value > limit) { yield limit; continue }
                                yield value
                            }

                            if (!valid)
                                yield valid
                            break
                        }
                        case 'ClampMin': {
                            if (!node.condition)
                                throw new Error('Clamp min defragment requires a condition')

                            let limit
                            for (const result of evalExpr(node.condition, localEnv)())
                                if (typeof result === 'number') { limit = result; break }
                            if (typeof limit !== 'number') { yield undefined; break }

                            let valid
                            for (const value of expr) {
                                if (typeof value !== 'number') continue
                                valid = true

                                if (value < limit) { yield limit; continue }
                                yield value
                            }

                            if (!valid)
                                yield valid
                            break
                        }
                        case 'Max': {
                            let limit
                            if (node.condition)
                                for (const result of evalExpr(node.condition, localEnv)())
                                    if (typeof result === 'number') { limit = result; break }

                            let max = -Infinity
                            for (const value of expr) {
                                if (typeof value !== 'number') continue
                                if (limit !== undefined) {
                                    if (limit >= value && value > max) max = value
                                } else if (value > max) max = value
                            }

                            if (node.condition && !Number.isFinite(max))
                                throw new Error("Max limit is lower than the min number")

                            yield !isFinite(max) ? undefined : max
                            break
                        }
                        case 'Min': {
                            let limit
                            if (node.condition)
                                for (const result of evalExpr(node.condition, localEnv)())
                                    if (typeof result === 'number') { limit = result; break }

                            let min = Infinity
                            for (const value of expr) {
                                if (typeof value !== 'number') continue
                                if (limit !== undefined) {
                                    if (limit <= value && value < min) min = value
                                } else if (value < min) min = value
                            }

                            if (node.condition && !Number.isFinite(min))
                                throw new Error("Min limit is bigger than the max number")

                            yield !isFinite(min) ? undefined : min
                            break
                        }
                        case 'Rank': {
                            if (!node.condition)
                                throw new Error('Rank defragment requires a condition')

                            let amount
                            for (const result of evalExpr(node.condition, localEnv)())
                                if (typeof result === 'number') { amount = result; break }
                            if (typeof amount !== 'number') { yield undefined; break }

                            const limit = Math.abs(amount)
                            if (!limit) return

                            const top = amount > 0
                            const heap = []
                            const cmp = top ? (a, b) => a - b : (a, b) => b - a

                            function push(x) {
                                heap.push(x)
                                for (let i = heap.length - 1, p; (i > 0) && cmp(heap[i], heap[p = (i - 1) >> 1]) < 0; i = p)
                                    [heap[i], heap[p]] = [heap[p], heap[i]]
                            }

                            function replace(x) {
                                heap[0] = x
                                for (let i = 0, n = heap.length; ;) {
                                    const l = i * 2 + 1, r = l + 1
                                    if (l >= n) break
                                    let m = (r < n && cmp(heap[r], heap[l]) < 0) ? r : l
                                    if (cmp(heap[m], heap[i]) >= 0) break
                                        ;[heap[i], heap[m]] = [heap[m], heap[i]]
                                    i = m
                                }
                            }

                            for (const value of expr) {
                                if (typeof value !== "number") continue
                                if (heap.length < limit) push(value)
                                else if (top ? value > heap[0] : value < heap[0]) replace(value)
                            }

                            const out = [...heap]
                                .sort((a, b) => top ? b - a : a - b)

                            for (const value of out)
                                yield value
                            break
                        }
                        case 'Closest': {
                            if (!node.condition)
                                throw new Error('Closest defragment requires a condition')

                            let target
                            for (const result of evalExpr(node.condition, localEnv)())
                                if (typeof result === 'number') { target = result; break }
                            if (typeof target !== 'number') { yield undefined; break }

                            let best = null
                            let minDist = Infinity

                            let valid
                            for (const value of expr) {
                                if (typeof value !== 'number') continue

                                const dist = Math.abs(value - target)
                                if (dist < minDist) {
                                    minDist = dist
                                    best = value
                                }

                                valid = true
                            }

                            if (valid) yield best
                            else yield valid

                            break
                        }
                        case 'Furthest': {
                            if (!node.condition)
                                throw new Error('Furthest defragment requires a condition number')

                            let target
                            for (const result of evalExpr(node.condition, localEnv)())
                                if (typeof result === 'number') { target = result; break }
                            if (typeof target !== 'number') { yield undefined; break }

                            let worst = null
                            let maxDist = -Infinity

                            let valid
                            for (const value of expr) {
                                if (typeof value !== 'number') continue

                                const dist = Math.abs(value - target)
                                if (dist > maxDist) {
                                    maxDist = dist
                                    worst = value
                                }

                                valid = true
                            }

                            if (valid) yield worst
                            else yield valid

                            break
                        }
                        case 'Sum': {
                            let threshold
                            if (node.condition)
                                for (const result of evalExpr(node.condition, localEnv)())
                                    if (typeof result === 'number') { threshold = result; break }

                            let valid
                            let total = 0
                            for (const value of expr) {
                                if (typeof value !== 'number' && typeof value !== 'string') continue

                                if (threshold !== undefined && typeof value === 'number') {
                                    if (threshold > 0 && value <= threshold) total += value
                                    if (threshold < 0 && value >= -threshold) total += value
                                } else total += value

                                valid = true
                            }

                            if (typeof total === 'string') total = total.slice(1)

                            if (valid) yield total
                            else yield valid

                            break
                        }
                        case 'Diff': {
                            let threshold
                            if (node.condition)
                                for (const result of evalExpr(node.condition, localEnv)())
                                    if (typeof result === 'number') { threshold = result; break }

                            let prev
                            let total = 0
                            for (const value of expr) {
                                if (typeof value !== 'number') continue

                                let resolve
                                if (threshold !== undefined) {
                                    if (threshold > 0 && value <= threshold) resolve = true
                                    if (threshold < 0 && value >= -threshold) resolve = true
                                } else resolve = true

                                if (resolve) {
                                    if (prev) total = total - value
                                    else total = value
                                    prev = value
                                }
                            }

                            if (prev) yield total
                            else yield prev

                            break
                        }
                        case 'Product': {
                            let threshold
                            if (node.condition)
                                for (const result of evalExpr(node.condition, localEnv)())
                                    if (typeof result === 'number') { threshold = result; break }

                            let valid
                            let total = 1
                            for (const value of expr) {
                                if (typeof value !== 'number') continue

                                if (threshold !== undefined) {
                                    if (threshold > 0 && value <= threshold) total *= value
                                    if (threshold < 0 && value >= -threshold) total *= value
                                } else total *= value

                                if (!Number.isFinite(total))
                                    throw new Error("Product overflowed to Infinity")

                                valid = true
                            }

                            if (valid) yield total
                            else yield valid

                            break
                        }
                        case 'Average': {
                            let threshold
                            if (node.condition)
                                for (const result of evalExpr(node.condition, localEnv)())
                                    if (typeof result === 'number') { threshold = result; break }

                            let valid
                            let count = 0
                            let total = 0

                            for (const value of expr) {
                                if (typeof value !== 'number') continue

                                let resolve
                                if (threshold !== undefined) {
                                    if (threshold > 0 && value <= threshold) resolve = true
                                    if (threshold < 0 && value >= -threshold) resolve = true
                                } else resolve = true

                                if (resolve) { total += value; count++; valid = true }

                            }

                            if (valid) yield total / count
                            else yield valid

                            break
                        }
                        case 'Read': {
                            let valid
                            for (const value of expr) {
                                if (typeof value !== 'string') continue
                                let resolve

                                for (const word of value.trim().split(/\s+/)) {
                                    if (node.condition) {
                                        for (const result of evalExpr(node.condition, localEnv)()) {
                                            if (typeof result !== 'string') continue

                                            const wordsResult = result.trim().split(/\s+/)
                                            for (const wordResult of wordsResult)
                                                if (word == wordResult) { resolve = true; yield word }
                                        }
                                    } else { resolve = true; yield word }

                                    if (resolve) valid = true
                                }
                            }

                            if (!valid)
                                yield valid
                            break
                        }
                        case 'Write': {
                            if (!node.condition)
                                throw new Error('Write defragment requires a condition')

                            let valid, resolve
                            for (const value of expr) {
                                if (typeof value !== 'string') continue

                                let out = ""
                                for (const word of value.trim().split(/\s+/)) {
                                    let replaced = false

                                    for (const cond of evalExpr(node.condition, localEnv)()) {
                                        if (typeof cond !== 'string') continue
                                        resolve = true

                                        const parts = cond.trim().split(/\s+/)
                                        for (let i = 0; i < parts.length; i += 2) {
                                            const from = parts[i]
                                            const to = parts[i + 1]
                                            if (!to) continue

                                            if (word === from) {
                                                out += to + " "
                                                replaced = true
                                                valid = true
                                                break
                                            }
                                        }

                                        if (replaced) break
                                    }

                                    if (!replaced) out += word + " "
                                }

                                if (resolve) { yield out.trim(); valid = true }
                            }

                            if (!valid)
                                yield valid
                            break
                        }
                        case 'Map': {
                            if (!node.condition)
                                throw new Error('Map defragment requires a condition')

                            const innerEnv = Object.create(localEnv)
                            for (const value of expr) {
                                innerEnv.__iter = value
                                for (const result of evalExpr(node.condition, innerEnv)())
                                    yield result
                            }

                            break
                        }
                        case 'Reduce': {
                            if (!node.condition)
                                throw new Error('Reduce defragment requires a condition')

                            let acc
                            const innerEnv = Object.create(localEnv)
                            for (const value of expr) {
                                innerEnv.__iter = value
                                for (const result of evalExpr(node.condition, innerEnv)()) {
                                    if (acc === undefined) acc = result
                                    else acc += result
                                }
                            }

                            yield acc
                            break
                        }
                        case 'Sort': {
                            let condition = 'asc'
                            if (node.condition) {
                                for (const result of evalExpr(node.condition, localEnv)())
                                    if (typeof result === 'string') { condition = result; break }
                                if (condition !== 'asc' && condition !== 'desc')
                                    throw new Error("Sort condition must be 'asc' or 'desc'")
                            }

                            const buffer = []
                            for (const value of expr)
                                buffer.push(value)

                            buffer.sort((a, b) => {
                                if (condition === 'asc') {
                                    if (typeof a === 'number' && typeof b === 'number')
                                        return a - b
                                    return String(a).localeCompare(String(b))
                                } else if (condition === 'desc') {
                                    if (typeof a === 'number' && typeof b === 'number')
                                        return b - a
                                    return String(b).localeCompare(String(a))
                                }
                            })

                            for (const value of buffer)
                                yield value
                            break
                        }
                        case 'Sorted': {
                            let condition = 'asc'
                            if (node.condition) {
                                for (const result of evalExpr(node.condition, localEnv)())
                                    if (typeof result === 'string') { condition = result; break }
                                if (condition !== 'asc' && condition !== 'desc')
                                    throw new Error("Sorted condition must be 'asc' or 'desc'")
                            }

                            let first = true
                            let prev = null

                            for (const value of expr) {
                                if (first) { prev = value; first = false; continue }

                                if (condition === 'asc' && value < prev) { yield false; return }
                                if (condition === 'desc' && value > prev) { yield false; return }

                                prev = value
                            }

                            yield true
                            break
                        }
                        case 'Shuffle': {
                            const buffer = []
                            for (const value of expr) {
                                const pos = Math.floor(Math.random() * (buffer.length + 1))
                                buffer.splice(pos, 0, value)
                            }

                            for (const value of buffer)
                                yield value
                            break
                        }
                        case 'Reverse': {
                            const buffer = []
                            for (const value of expr)
                                buffer.push(value)
                            for (let i = buffer.length - 1; i >= 0; i--)
                                yield buffer[i]
                            break
                        }
                        case 'First': {
                            const first = expr[Symbol.iterator]()
                            if (node.condition)
                                for (const value of expr)
                                    for (const result of evalExpr(node.condition, localEnv)())
                                        if (value === result) { yield value; return }
                            yield first.next().value
                            break
                        }
                        case 'Last': {
                            let last
                            for (const value of expr)
                                if (node.condition) {
                                    for (const result of evalExpr(node.condition, localEnv)())
                                        if (value === result) last = value
                                } else last = value
                            yield last
                            break
                        }
                        case 'Filter':
                            if (!node.condition)
                                throw new Error('Filter defragment requires a condition')

                            for (const value of expr)
                                for (const result of evalExpr(node.condition, localEnv)())
                                    if (value === result) { yield value; break }

                            break
                        case 'Ignore':
                            if (!node.condition)
                                throw new Error('Ignore defragment requires a condition')

                            for (const value of expr) {
                                let ignore
                                for (const result of evalExpr(node.condition, localEnv)())
                                    if (value === result) { ignore = true; break }
                                if (!ignore) yield value
                            }

                            break
                        case 'Take': {
                            if (!node.condition)
                                throw new Error('Take defragment requires a condition')

                            let amount
                            for (const result of evalExpr(node.condition, localEnv)())
                                if (typeof result === 'number') { amount = result; break }
                            if (typeof amount !== 'number') { yield undefined; break }

                            if (amount >= 0) {
                                let count = 0
                                for (const value of expr) { yield value; if (++count >= amount) break }
                                break
                            }

                            const limit = Math.abs(amount)
                            const buffer = []

                            for (const value of expr) {
                                if (buffer.length < limit) buffer.push(value)
                                else {
                                    buffer.shift()
                                    buffer.push(value)
                                }
                            }

                            for (const value of buffer)
                                yield value
                            break
                        }
                        case 'Skip': {
                            if (!node.condition)
                                throw new Error('Skip defragment requires a condition')

                            let amount
                            for (const result of evalExpr(node.condition, localEnv)())
                                if (typeof result === 'number') { amount = result; break }
                            if (typeof amount !== 'number') { yield undefined; brea }

                            if (amount >= 0) {
                                let count = 0
                                for (const value of expr) { if (++count <= amount) continue; yield value }
                                break
                            }

                            const limit = Math.abs(amount)
                            const buffer = []

                            for (const value of expr) {
                                buffer.push(value)
                                if (buffer.length > limit)
                                    yield buffer.shift()
                            }

                            break
                        }
                        case 'Slice': {
                            if (!node.condition)
                                throw new Error('Slice defragment requires a condition')

                            let amount
                            for (const result of evalExpr(node.condition, localEnv)())
                                if (typeof result === 'number') { amount = result; break }
                            if (typeof amount !== 'number') { yield undefined; brea }

                            if (amount > 0) {
                                const last = []

                                let count = 0
                                for (const value of expr) {
                                    if (count < amount) yield value

                                    if (last.length < amount)
                                        last.push(value)
                                    else {
                                        last.shift()
                                        last.push(value)
                                    }

                                    count++
                                }

                                const overlap = Math.max(0, 2 * amount - count)

                                for (let i = overlap; i < last.length; i++)
                                    yield last[i]
                                break
                            }

                            const limit = Math.abs(amount)
                            if (amount < 0) {
                                const buffer = []
                                for (const value of expr)
                                    buffer.push(value)

                                const length = buffer.length
                                const start = limit
                                const end = length - limit

                                for (let i = start; i < end; i++)
                                    yield buffer[i]
                                break
                            }

                            break
                        }
                        case 'Unique': {
                            const buffer = []
                            for (const value of expr)
                                if (!buffer.includes(value)) {
                                    buffer.push(value)
                                    yield value
                                }
                            break
                        }
                        case 'Replicas': {
                            const count = new Map()
                            for (const value of expr)
                                if (count.has(value)) count.set(value, count.get(value) + 1)
                                else count.set(value, 1)
                            for (const [value, amount] of count.entries())
                                if (amount > 1)
                                    for (let i = 0; i < amount; i++)
                                        yield value
                            break
                        }
                        case 'Merge': {
                            if (!node.condition)
                                throw new Error('Merge defragment requires a condition')

                            const merge = evalExpr(node.condition, localEnv)()
                            for (const value of expr) {
                                yield value
                                const result = merge.next()
                                if (!result.done) yield result.value
                            }
                            while (true) {
                                const result = merge.next()
                                if (result.done) break
                                yield result.value
                            }

                            break
                        }
                        case 'Concat': {
                            if (!node.condition)
                                throw new Error('Concat defragment requires a condition')
                            for (const value of expr)
                                yield value
                            for (const value of evalExpr(node.condition, localEnv)())
                                yield value
                            break
                        }
                        case 'Union': {
                            if (!node.condition)
                                throw new Error('Union defragment requires a condition')

                            const buffer = []
                            function addUnique(value) {
                                for (let i = 0; i < buffer.length; i++)
                                    if (buffer[i] === value) return
                                buffer.push(value)
                            }

                            for (const value of expr)
                                addUnique(value)
                            for (const value of evalExpr(node.condition, localEnv)())
                                addUnique(value)

                            for (const value of buffer)
                                yield value
                            break
                        }
                        case 'Binary': {
                            let mode = 'text'
                            if (node.condition) {
                                for (const result of evalExpr(node.condition, localEnv)())
                                    if (typeof result === 'string') { mode = result.toLowerCase(); break }
                                if (mode !== 'text' && mode !== 'number')
                                    throw new Error("Binary condition must be 'text' or 'number'")
                            }

                            for (const value of expr) {
                                if (mode === 'number') {
                                    let num
                                    if (typeof value === 'number') num = value
                                    else if (typeof value === 'string') {
                                        const trimmed = value.trim()
                                        if (!/^[0-9]+$/.test(trimmed)) continue
                                        num = Number(trimmed)
                                    } else continue
                                    yield num.toString(2)
                                } else {
                                    if (typeof value !== 'string') continue
                                    const str = String(value)
                                    yield str.split('')
                                        .map(ch => ch.charCodeAt(0).toString(2).padStart(8, '0'))
                                        .join(' ')
                                }
                            }

                            break
                        }
                        case 'Decode': {
                            let mode = 'text'
                            if (node.condition) {
                                for (const result of evalExpr(node.condition, localEnv)())
                                    if (typeof result === 'string') { mode = result.toLowerCase(); break }
                                if (mode !== 'text' && mode !== 'number')
                                    throw new Error("Decode defragment mode must be 'text' or 'number'")
                            }

                            let valid
                            for (const value of expr) {
                                const bin = String(value).replace(/\s+/g, '')
                                if (!/^[01]+$/.test(bin)) continue
                                if (mode === 'number') yield parseInt(bin, 2)
                                else {
                                    if (typeof value !== 'string') continue
                                    let out = ''
                                    for (let i = 0; i + 8 <= bin.length; i += 8) {
                                        const byte = bin.slice(i, i + 8);
                                        out += String.fromCharCode(parseInt(byte, 2))
                                    }
                                    if (out.length < 1) continue
                                    yield out
                                }
                                valid = true
                            }

                            if (!valid)
                                yield valid
                            break
                        }
                        case 'Hex': {
                            for (const value of expr) {
                                if (typeof value !== 'string' && typeof value !== 'number') continue
                                yield [...String(value)].map(ch => ch.charCodeAt(0)
                                    .toString(16).padStart(2, '0')).join('')
                            }
                            break
                        }
                        case 'Dehex': {
                            for (const value of expr) {
                                if (typeof value !== 'string' && typeof value !== 'number') continue
                                const hex = String(value).replace(/\s+/g, '')
                                let out = ""
                                for (let i = 0; i < hex.length; i += 2)
                                    out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16))
                                yield out
                            }
                            break
                        }
                        case 'Morse': {
                            for (const value of expr) {
                                if (typeof value !== 'string') continue
                                const out = value.toUpperCase().split('')
                                    .map(ch => MORSE_TABLE[ch] ?? '')
                                    .join(' ')
                                yield out
                            }
                            break
                        }
                        case 'Demorse': {
                            for (const value of expr) {
                                if (typeof value !== 'string') continue
                                const trimmed = String(value).trim()
                                if (!/^([.\-]+)(\s+[.\-]+)*$/.test(trimmed))
                                    continue

                                const out = value.trim().split(/\s+/)
                                    .map(code => MORSE_REVERSE[code] ?? '')
                                    .join('')
                                yield out
                            }
                            break
                        }
                    }
                }
            default:
                throw new Error('Unknown expr node: ' + JSON.stringify(node))
        }
    }

    function execStatement(stmt, localEnv) {
        switch (stmt.type) {
            case 'AT':
                if (stmt.ident === 'Ident') {
                    const expr = exprReplacement(stmt.value, localEnv, stmtEnv)
                    if (stmt.hot) {
                        const resolved = resolveExpr(expr, localEnv, evalExpr)
                        extEnv[stmt.expr.name] = resolved
                        rawEnv[stmt.expr.name] = resolved
                    } else {
                        const expanded = expandIdentifiers(expr, localEnv, extEnv)
                        extEnv[stmt.expr.name] = expanded
                        rawEnv[stmt.expr.name] = expr
                    }
                } else if (stmt.ident === 'Statement' || stmt.ident === 'RefStatement') {
                    const pattern = stmt.expr
                    const replacement = stmt.value
                    stmtEnv[JSON.stringify(pattern)] = replacement
                } else if (stmt.ident === 'Reference') extEnv[stmt.expr.name] = stmt.value
                return
            case 'SAVE': {
                saveEnv[stmt.name] = stmt.saved
                return
            }
            case 'LOAD': {
                if (!saveEnv)
                    throw new Error('A save must exist before load')
                if (!saveEnv[stmt.name])
                    throw new Error(`Save '${stmt.name}' is undefined`)

                execBlock(saveEnv[stmt.name], localEnv)
                throw new LoadSignal()
            }
            case "RECALL": {
                const grouped = {}
                for (const { name, path } of stmt.calls) {
                    if (!grouped[path]) grouped[path] = []
                    grouped[path].push(name)
                }

                for (const path in grouped) {
                    if (flow.has(path)) continue

                    let source
                    try {
                        source = fs.readFileSync(`./SFL/${path}.sfl`, "utf8")
                    } catch {
                        throw new Error(`Recall file not found: ${path}`)
                    }

                    const tokens = tokenize(source)
                    const ast = parse(tokens)

                    if (!ast.body.some(ast => ast.type === 'CALLEND'))
                        throw new Error(`Call-End not found in file: ${path}`)

                    const newFlow = new Set(flow)
                    newFlow.add(path)

                    const result = interpret(ast, newFlow)
                    for (const [index, name] of grouped[path].entries()) {
                        if (!result[index])
                            throw new Error(`Call-End '${name}' not found in '${path}'`)
                        extEnv[name] = result[index]
                        rawEnv[name] = result[index]
                    }
                }
                return
            }
            case "CALLEND": {
                for (const name of stmt.names)
                    endEnv.push(name)
                return
            }
            case "PRINT": {
                //const startTime = Date.now()
                //let iterations = 0

                for (const arg of stmt.args) {
                    const genFactory = evalExpr(arg, localEnv)
                    for (const value of genFactory()) {
                        console.log(value)
                        //iterations++
                    }
                }

                //getDuration(startTime, iterations)
                return
            }
            case 'DEBUG': {
                const debug = stmt.args.map(arg => expandIdentifiers(arg, localEnv, extEnv))
                console.log(JSON.stringify(...debug, null, 2))
                return
            }
            case 'QMARK': {
                //const startTime = Date.now()
                //let iterations = 0

                try {
                    const condGen = evalExpr(stmt.condition, localEnv)()
                    for (const condValue of condGen) {
                        if (condValue === true) execBlock(stmt.consequent, localEnv)
                        else {
                            let taken = false
                            for (const ei of stmt.elseIfs) {
                                const eiGen = evalExpr(ei.condition, localEnv)()
                                for (const eiVal of eiGen)
                                    if (eiVal) {
                                        execBlock(ei.body, localEnv)
                                        taken = true
                                        break
                                    }
                                if (taken) break
                            }
                            if (!taken && stmt.elseBlock) execBlock(stmt.elseBlock, localEnv)
                        }
                        //iterations++
                    }
                } catch (signal) {
                    if (signal instanceof BreakSignal) throw signal
                    if (signal instanceof ContinueSignal) throw signal
                    throw signal
                }

                //getDuration(startTime, iterations)
                return
            }
            case 'HASH': {
                let step = 1
                if (stmt.step)
                    for (const result of evalExpr(stmt.step, localEnv)())
                        if (typeof result === 'number') { step = result; break }

                let count, inner

                switch (stmt.expr.type) {
                    case 'Number': count = stmt.expr.value
                        break
                    case 'Identifier': {
                        const expr = extEnv[stmt.expr.name]
                        if (!expr)
                            throw new Error(`Undefined identifier: ${stmt.expr.name}`)
                        count = forCount(expr, localEnv, extEnv, evalExpr)
                        if (expr.type !== 'Number')
                            inner = evalExpr(expr, localEnv)()
                        break
                    }
                    case 'String':
                    case 'Fragment':
                    case 'Binary':
                        count = forCount(stmt.expr, localEnv, extEnv, evalExpr)
                        inner = evalExpr(stmt.expr, localEnv)()
                        break
                    case 'Range':
                        count = forCount(stmt.expr, localEnv, extEnv, evalExpr)
                        break
                    default:
                        throw new Error("Expression type not supported in repeat")
                }

                if (count !== undefined) {
                    const innerEnv = Object.create(localEnv)
                    for (let i = 0; i < count; i += step) {
                        innerEnv.__iter = inner ? inner.next().value : i

                        try {
                            execBlock(stmt.body, innerEnv)
                        } catch (signal) {
                            if (signal instanceof BreakSignal) break
                            if (signal instanceof ContinueSignal) continue
                            throw signal
                        }
                    }
                } else throw new Error('Invalid repeat-loop count')
                return
            }
            case 'Break': throw new BreakSignal()
            case 'Continue': throw new ContinueSignal()
        }
    }

    function execBlock(body, localEnv) {
        for (const s of body) execStatement(s, localEnv)
    }

    for (const s of ast.body) {
        try {
            execStatement(s, Object.create(null))
        } catch (e) {
            if (e instanceof LoadSignal)
                return
            throw e
        }
    }

    return endEnv ? endEnv.map(end => resolveExpr(extEnv[end], {}, evalExpr)) : undefined
}

function resolveExpr(node, localEnv, evalExpr) {
    const values = []
    for (const result of evalExpr(node, localEnv)())
        values.push(result)

    const typeOf = (v) =>
        typeof v === 'number' ? "Number"
            : typeof v === 'string' ? "String"
                : typeof v === 'boolean' ? "Bool"
                    : 'Empty'

    if (values.length === 1) {
        const value = values[0]
        const type = typeOf(value)
        return type !== 'Empty' ? { type, value } : { type }
    }

    const fragment = []
    for (const value of values) {
        const type = typeOf(value)
        fragment.push(type !== 'Empty' ? { type, value } : { type })
    }
    return { type: 'Fragment', value: fragment }
}

function exprReplacement(node, stmtEnv) {
    const key = JSON.stringify(node)
    if (key in stmtEnv) return stmtEnv[key]

    switch (node.type) {
        case 'Fragment':
            return {
                ...node,
                value: node.value.map(v => exprReplacement(v, stmtEnv))
            }
        case 'Repeat':
        case 'Binary':
            return {
                ...node,
                left: exprReplacement(node.left, stmtEnv),
                right: exprReplacement(node.right, stmtEnv)
            }
        case 'Unary':
            return {
                ...node,
                expr: exprReplacement(node.expr, stmtEnv)
            }
        case 'Range':
            return {
                ...node,
                from: exprReplacement(node.from, stmtEnv),
                to: exprReplacement(node.to, stmtEnv)
            }
        case 'Identifier':
        case 'Number':
        default:
            return node
    }
}

function expandIdentifiers(node, localEnv, env) {
    if (!node || typeof node !== "object") return node

    switch (node.type) {
        case "Identifier":
            return node.name !== '$' ? env[node.name] || { type: "Empty" } : node
        case 'Fragment':
            return {
                ...node,
                value: node.value.map(v => expandIdentifiers(v, localEnv, env))
            }
        case 'Unary':
            return {
                ...node,
                expr: expandIdentifiers(node.expr, localEnv, env)
            }
        case 'Range':
            return {
                ...node,
                from: expandIdentifiers(node.from, localEnv, env),
                to: expandIdentifiers(node.to, localEnv, env)
            }
        case 'Repeat':
        case 'Equality':
        case 'Absolute':
        case 'Binary':
            return {
                ...node,
                left: expandIdentifiers(node.left, localEnv, env),
                right: expandIdentifiers(node.right, localEnv, env)
            }
        default:
            return node
    }
}

function forCount(node, localEnv, env, evalExpr) {
    switch (node.type) {
        case 'String':
            return 1
        case 'Number':
            return evalExpr(node, localEnv)().next().value
        case 'Identifier':
            if (node.name === "$") return forCount({ type: 'Number', value: localEnv.__iter }, localEnv, env, evalExpr)
            else if (node.name in env) return forCount(env[node.name], localEnv, env, evalExpr)
            else throw new Error(`Undefined identifier: ${node.name}`)
        case 'Range': {
            const from = evalExpr(node.from, localEnv)().next().value
            const to = evalExpr(node.to, localEnv)().next().value
            return Math.floor(to - from + 1)
        }
        case 'Fragment':
        case 'Repeat':
        case 'Binary': {
            let count = 0
            for (const _ of evalExpr(node, localEnv)()) count++
            return count
        }
        default:
            throw new Error("Cannot count node type: " + node.type)
    }
}

function getDuration(startTime, totalIteration) {
    const endTime = Date.now()
    const durationMs = endTime - startTime

    const minutes = Math.floor(durationMs / 60000)
    const seconds = Math.floor((durationMs % 60000) / 1000)
    const milliseconds = durationMs % 1000

    console.log(`Duration: ${minutes}m ${seconds}s ${milliseconds}ms Total Iterations: ${totalIteration}`)
}

class LoadSignal { }
class BreakSignal { }
class ContinueSignal { }

const MORSE_TABLE = {
    'A': '.-', 'B': '-...', 'C': '-.-.', 'D': '-..',
    'E': '.', 'F': '..-.', 'G': '--.', 'H': '....',
    'I': '..', 'J': '.---', 'K': '-.-', 'L': '.-..',
    'M': '--', 'N': '-.', 'O': '---', 'P': '.--.',
    'Q': '--.-', 'R': '.-.', 'S': '...', 'T': '-',
    'U': '..-', 'V': '...-', 'W': '.--', 'X': '-..-',
    'Y': '-.--', 'Z': '--..',

    '0': '-----', '1': '.----', '2': '..---', '3': '...--',
    '4': '....-', '5': '.....', '6': '-....', '7': '--...',
    '8': '---..', '9': '----.',
}

const MORSE_REVERSE = Object.fromEntries(
    Object.entries(MORSE_TABLE).map(([k, v]) => [v, k])
)