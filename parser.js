export function parse(tokens) {
    let current = 0

    function peek() { return tokens[current] }
    function consume(type) {
        const t = tokens[current]
        if (t.type === type) { current++; return t }
        throw new Error('Expected ' + type + ', got ' + t.type)
    }

    function parseProgram() {
        const stmts = []

        while (peek().type !== 'EOF') {
            while (peek().type === 'NEWLINE')
                consume('NEWLINE')

            stmts.push(parseStatement())

            while (peek().type === 'NEWLINE')
                consume('NEWLINE')
        }

        return { type: 'Program', body: stmts }
    }

    function parseStatement() {
        const next = peek().type

        if (next === 'AT')
            return parseDeclaration()
        if (next === 'SAVE' || next === 'LOAD')
            return parseSave()
        if (next === 'LBRACKET')
            return parseCall()
        if (next === 'PRINT' || next === 'DEBUG')
            return parseConsole()
        if (next === 'QMARK')
            return parseIfChain()
        if (next === 'HASH')
            return parseFor()
        if (next === 'ELLIPSIS')
            return parseContinue()
        if (next === 'END')
            return parseBreak()

        if (next === 'INDENT') throw new Error(`Outside block indent`)
        throw new Error('Undefined statement')
    }

    function parseBlock() {
        let usedArrow = false
        if (peek().type === 'ARROW') {
            consume('ARROW'); usedArrow = true
        }

        if (peek().type === 'NEWLINE') {
            consume('NEWLINE')

            if (peek().type !== 'INDENT')
                throw new Error("Indent needed to separate block")

            consume('INDENT')
            const body = []

            while (peek().type !== 'EOF') {
                if (peek().type === 'NEWLINE') { consume('NEWLINE'); continue }
                if (peek().type === 'DEDENT') { consume('DEDENT'); break }
                body.push(parseStatement())
            }

            return body
        }

        if (usedArrow) {
            const stmt = parseStatement()
            if (peek().type !== 'EOF' && peek().type !== 'NEWLINE')
                throw new Error("Inline block must end in newline")
            if (peek().type === 'NEWLINE')
                consume('NEWLINE')
            return [stmt]
        }

        throw new Error("Arrow needed to separate inline block")
    }

    function parseDeclaration() {
        const type = consume('AT').type
        let ident = 'Ident'

        let hot
        if (peek().type === 'HOT') {
            consume('HOT')
            hot = true
        }

        const expr = parseExpression()
        if (expr.type !== 'Identifier') ident = 'Statement'

        consume('COLON')
        if (peek().type === 'COLON') { consume('COLON'); ident = ident === 'Statement' ? 'RefStatement' : 'Reference' }

        let value
        if ((ident === 'Ident' || ident === 'Statement') && peek().type === 'NEWLINE') value = { type: 'Empty' }
        else if ((ident === 'Reference' || ident === 'RefStatement') && peek().type === 'NEWLINE')
            throw new Error('Reference must be an identifier')
        else value = parseDefragment()

        if (ident === 'Statement' || ident === 'RefStatement')
            if (hot) throw new Error("Statements can't be hot declared")

        if (ident === 'Reference' || ident === 'RefStatement') {
            if (value.type !== 'Identifier') throw new Error('Reference must be an identifier')
            if (expr.name === value.name) throw new Error('Reference must be a different identifier')
        }

        return { type, ident, hot, expr, value }
    }

    function parseSave() {
        const type = consume(peek().type).type

        if (type === 'SAVE') {
            if (peek().type !== 'IDENT')
                throw new Error('Save point must be named')
            const name = consume('IDENT').value

            const token = tokens.slice(current)
            const saved = parse(token).body

            return { type, name, saved }
        }

        if (peek().type !== 'IDENT')
            throw new Error('Load point must be named')

        const name = consume('IDENT').value
        return { type, name }
    }

    function parseCall() {
        consume('LBRACKET')

        if (peek().type === 'LT') {
            consume('LT')

            const calls = []
            let pending = []
            while (peek().type !== 'RBRACKET') {
                const name = consume(peek().type)
                if (name.type !== 'IDENT')
                    throw new Error('Re-Call identifier needed')
                pending.push(name.value)

                if (peek().type === 'COMMA') { consume('COMMA'); continue }

                if (peek().type !== 'COLON')
                    throw new Error('Re-Call requires declaration')
                consume('COLON')

                const path = consume(peek().type)
                if (path.type !== 'IDENT')
                    throw new Error('Re-Call path needed')

                for (const name of pending)
                    calls.push({ name, path: path.value })
                pending = []

                if (peek().type === 'COMMA') { consume('COMMA'); continue }
            }
            consume('RBRACKET')

            return { type: 'RECALL', calls }
        }

        const names = []
        while (peek().type !== 'GT') {
            const name = consume(peek().type)
            if (name.type !== 'IDENT')
                throw new Error('Call-End identifier needed')
            names.push(name.value)

            if (peek().type === 'COMMA') consume('COMMA')
        }

        consume('GT')
        consume('RBRACKET')

        return { type: 'CALLEND', names }
    }

    function parseConsole() {
        const type = consume(peek().type).type
        consume('LPAREN')

        const args = []
        if (peek().type !== 'RPAREN') {
            args.push(parseOr())
            while (peek().type === 'COMMA') {
                consume('COMMA')
                args.push(parseOr())
            }
        }

        consume('RPAREN')
        return { type, args }
    }

    function parseIfChain() {
        const type = consume('QMARK').type

        const condition = parseExpression()
        const consequent = parseBlock()

        const elseIfs = []
        let elseBlock = null

        while (peek().type === 'ORMARK') {
            consume('ORMARK')

            if (peek().type === 'ARROW' || peek().type === 'NEWLINE') {
                elseBlock = parseBlock()
                break
            }

            const cond = parseExpression()
            const body = parseBlock()

            elseIfs.push({ condition: cond, body })
        }

        return { type, condition, consequent, elseIfs, elseBlock }
    }

    function parseFor() {
        const type = consume('HASH').type

        const expr = parseRange()
        if (expr.type !== 'Number' &&
            expr.type !== 'String' &&
            expr.type !== 'Identifier' &&
            expr.type !== 'Fragment' &&
            expr.type !== 'Binary' &&
            expr.type !== 'Range'
        ) throw new Error('Unexpected repeat: ' + peek().type)

        let step = null
        if (peek().type === 'HASH') { consume('HASH'); step = parseRange() }

        const body = parseBlock()
        return { type, expr, step, body }
    }

    function parseBreak() { consume('END'); return { type: 'Break' } }
    function parseContinue() { consume('ELLIPSIS'); return { type: 'Continue' } }

    function parseExpression() { return parseRepeat() }

    function parseRepeat() {
        let left = parseRange()

        if (peek().type === 'HASH') {
            const type = peek().type
            consume(type)

            const right = parseRange()
            left = { type: 'Repeat', left, right }
        }

        return left
    }

    function parseRange() {
        let from = parseOr()

        if (peek().type === 'COMMA') {
            const type = peek().type
            consume(type)

            const to = parseOr()
            from = { type: 'Range', from, to }
        }

        return from
    }

    function parseOr() {
        let left = parseAnd()

        while (peek().type === 'ORMARK') {
            const type = peek().type
            consume(type)

            const right = parseAnd()
            left = { type: 'Or', left, right }
        }

        return left
    }

    function parseAnd() {
        let left = parseAbsolute()

        while (peek().type === 'ANDMARK') {
            const type = peek().type
            consume(type)

            const right = parseAbsolute()
            left = { type: 'And', left, right }
        }

        return left
    }

    function parseAbsolute() {
        let left = parseEquality()

        while (peek().type === 'ABEQ' || peek().type === 'ABNOTEQ') {
            const type = peek().type
            consume(type)

            const right = parseEquality()
            left = { type: 'Absolute', op: type, left, right }
        }

        return left
    }

    function parseEquality() {
        let left = parseComparison()

        while (peek().type === 'EQ' || peek().type === 'NOTEQ') {
            const type = peek().type
            consume(type)

            const right = parseComparison()
            left = { type: 'Equality', op: type, left, right }
        }

        return left
    }

    function parseComparison() {
        let left = parseTerm()

        while (peek().type === 'GT' || peek().type === 'LT' || peek().type === 'GTE'
            || peek().type === 'LTE' || peek().type === 'GTGT' || peek().type === 'LTLT') {
            const type = peek().type
            consume(type)

            const right = parseTerm()
            left = { type: 'Binary', op: type, left, right }
        }

        return left
    }

    function parseTerm() {
        let left = parseFactor()

        while (peek().type === 'PLUS' || peek().type === 'MINUS'
            || peek().type === 'TILDE') {
            const type = peek().type
            consume(type)

            const right = parseFactor()
            left = { type: 'Binary', op: type, left, right }
        }

        return left
    }

    function parseFactor() {
        let left = parseExponent()

        while (peek().type === 'STAR' || peek().type === 'PERCENT'
            || peek().type === 'APROX') {
            const type = peek().type
            consume(type)

            const right = parseExponent()
            left = { type: 'Binary', op: type, left, right }
        }

        return left
    }

    function parseExponent() {
        let left = parseUnary()

        while (peek().type === 'CARET' || peek().type === 'ROOT') {
            const type = peek().type
            consume(type)

            const right = parseUnary()
            left = { type: 'Binary', op: type, left, right }
        }

        return left
    }

    function parseUnary() {
        if (peek().type === 'MINUS') { consume('MINUS'); const r = parseUnary(); return { type: 'Unary', op: '-', expr: r } }
        return parsePrimary()
    }

    function parsePrimary() {
        const next = peek()

        if (next.type === 'NUMBER') { consume('NUMBER'); return { type: 'Number', value: next.value } }
        if (next.type === 'STRING') { consume('STRING'); return { type: 'String', value: next.value } }
        if (next.type === 'BOOL') { consume('BOOL'); return { type: 'Bool', value: next.value } }
        if (next.type === 'IDENT') { consume('IDENT'); return { type: 'Identifier', name: next.value } }
        if (next.type === 'EMPTY') { consume('EMPTY'); return { type: 'Empty' } }
        if (next.type === 'LPAREN') { consume('LPAREN'); const e = parseExpression(); consume('RPAREN'); return e }
        if (next.type === 'SLASH') { consume('SLASH'); return parseFragment() }

        throw new Error('Unexpected primary: ' + next.type)
    }

    function parseFragment() {
        const value = []
        let expr

        while (true) {
            if (peek().type === 'SLASH') expr = { type: 'Empty' }
            else expr = parseExpression()

            if (peek().type !== 'SLASH')
                throw new Error("'/' expected after fragment")
            consume('SLASH')

            value.push(expr)

            const next = peek().type
            if (next === 'NUMBER' || next === 'STRING' || next === 'BOOL' || next === 'IDENT' || next === 'LPAREN' || next === 'MINUS' || next === 'SLASH')
                continue
            break
        }

        return { type: 'Fragment', value }
    }

    function parseDefragment() {
        let defrag
        if (peek().type === 'BSLASH') defrag = consume('BSLASH')

        if (defrag) {
            let expr = parseExpression()
            if (peek().type !== 'SLASH')
                throw new Error("Primary expression of defragment can't be a literal fragment")
            consume('SLASH')

            const term = parseFilter()
            if (term === undefined)
                throw new Error('Defragment term is undefined')

            let condition
            if (peek().type === 'COLON') { consume('COLON'); condition = parseExpression() }

            if (peek().type !== 'SLASH')
                throw new Error("Secondary expression of defragment can't be a literal fragment")
            consume('SLASH')

            return { type: 'Defragment', expr, term, condition }
        }

        return parseExpression()
    }

    function parseFilter() {
        const next = consume(peek().type)
        const term = (next.value ?? next.type).toString().toLowerCase()

        if (term === 'randomize' || term === 'random') return 'Random'
        if (term === 'count') return 'Count'
        if (term === 'entropy') return 'Entropy'
        if (term === 'prob' || term === 'probability' || term === 'rate') return 'Prob'
        if (term === 'equal' || term === 'eq') return 'Equal'
        if (term === 'notequal' || term === 'noteq') return 'NotEqual'
        if (term === 'absolute' || term === 'abeq') return 'Absolute'
        if (term === 'notabsolute' || term === 'abnoteq') return 'NotAbsolute'
        if (term === 'true') return 'True'
        if (term === 'false') return 'False'
        if (term === 'some' || term === 'has' || term === 'exist' || term === 'includes') return 'Some'
        if (term === 'greater' || term === 'gt') return 'Greater'
        if (term === 'lower' || term === 'lt') return 'Lower'
        if (term === 'greaterequal' || term === 'orgreater' || term === 'gte') return 'GreaterEqual'
        if (term === 'lowerequal' || term === 'orlower' || term === 'lte') return 'LowerEqual'
        if (term === 'clampmax' || term === 'maxlimit') return 'ClampMax'
        if (term === 'clampmin' || term === 'minlimit') return 'ClampMin'
        if (term === 'max' || term === 'biggest' || term === 'gtgt') return 'Max'
        if (term === 'min' || term === 'smallest' || term === 'ltlt') return 'Min'
        if (term === 'rank') return 'Rank'
        if (term === 'closest') return 'Closest'
        if (term === 'furthest') return 'Furthest'
        if (term === 'sum' || term === 'plus') return 'Sum'
        if (term === 'diff' || term === 'minus') return 'Diff'
        if (term === 'product' || term === 'star') return 'Product'
        if (term === 'average' || term === 'aprox') return 'Average'
        if (term === 'read') return 'Read'
        if (term === 'write') return 'Write'
        if (term === 'map' || term === 'transform' || term === 'replace') return 'Map'
        if (term === 'reduce') return 'Reduce'
        if (term === 'sort' || term === 'order') return 'Sort'
        if (term === 'sorted' || term === 'ordered') return 'Sorted'
        if (term === 'shuffle' || term === 'mix') return 'Shuffle'
        if (term === 'reverse') return 'Reverse'
        if (term === 'first' || term === 'top') return 'First'
        if (term === 'last' || term === 'bottom') return 'Last'
        if (term === 'filter' || term === 'select' || term === 'search') return 'Filter'
        if (term === 'ignore') return 'Ignore'
        if (term === 'take') return 'Take'
        if (term === 'skip') return 'Skip'
        if (term === 'slice') return 'Slice'
        if (term === 'unique' || term === 'distinct') return 'Unique'
        if (term === 'replicas' || term === 'duplicates') return 'Replicas'
        if (term === 'merge') return 'Merge'
        if (term === 'concat') return 'Concat'
        if (term === 'union') return 'Union'
        if (term === 'binary') return 'Binary'
        if (term === 'decode') return 'Decode'
        if (term === 'hex') return 'Hex'
        if (term === 'dehex') return 'Dehex'
        if (term === 'morse') return 'Morse'
        if (term === 'demorse') return 'Demorse'
    }

    return parseProgram()
}