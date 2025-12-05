export function tokenize(input) {
    const tokens = []
    let i = 0

    let indentStack = [0]
    while (i < input.length) {
        const c = input[i]

        if (c === '\n') {
            tokens.push({ type: 'NEWLINE' }); i++

            let spaces = 0
            while (input[i] === ' ' || input[i] === '\t') { spaces++; i++ }

            let currentIndent = indentStack[indentStack.length - 1]
            if (spaces > currentIndent) { indentStack.push(spaces); tokens.push({ type: 'INDENT', value: spaces }) }
            else if (spaces < currentIndent)
                while (spaces < indentStack[indentStack.length - 1]) {
                    indentStack.pop(); tokens.push({ type: 'DEDENT' })
                }

            continue
        }
        if (c === ' ' || c === '\t' || c === '\r') { i++; continue }

        if (c === '-' && input[i + 1] === '-') { i += 2; while (i < input.length && input[i] !== '\n') i++; continue }

        if (c === '|' && input[i + 1] === '<' && input[i + 2] === '-') { tokens.push({ type: "SAVE" }); i += 3; continue }
        if (c === '|' && input[i + 1] === '←') { tokens.push({ type: "SAVE" }); i += 2; continue }

        if (c === '-' && input[i + 1] === '>' && input[i + 2] === '|') { tokens.push({ type: "LOAD" }); i += 3; continue }
        if (c === '→' && input[i + 1] === '|') { tokens.push({ type: "LOAD" }); i += 2; continue }

        if (c === '-' && input[i + 1] === '>') { tokens.push({ type: 'ARROW' }); i += 2; continue }
        if (c === '→') { tokens.push({ type: 'ARROW' }); i++; continue }

        if (c === '.' && input[i + 1] === '.' && input[i + 2] === '.') { tokens.push({ type: 'ELLIPSIS' }); i += 3; continue }
        if (c === '.') { tokens.push({ type: 'END' }); i++; continue }

        if (c === '/') { tokens.push({ type: 'SLASH' }); i++; continue }
        if (c === '\\') { tokens.push({ type: 'BSLASH' }); i++; continue }
        if (c === '@') { tokens.push({ type: 'AT' }); i++; continue }
        if (c === ':') { tokens.push({ type: 'COLON' }); i++; continue }
        if (c === '+') { tokens.push({ type: 'PLUS' }); i++; continue }
        if (c === '-') { tokens.push({ type: 'MINUS' }); i++; continue }
        if (c === '*') { tokens.push({ type: 'STAR' }); i++; continue }
        if (c === '%' || c === '÷') { tokens.push({ type: 'PERCENT' }); i++; continue }
        if (c === '^' && input[i + 1] === '^') { tokens.push({ type: 'ROOT' }); i += 2; continue }
        if (c === '^') { tokens.push({ type: 'CARET' }); i++; continue }
        if (c === '√') { tokens.push({ type: 'ROOT' }); i++; continue }
        if (c === '~') { tokens.push({ type: 'TILDE' }); i++; continue }
        if (c === '≈') { tokens.push({ type: 'APROX' }); i++; continue }
        if (c === '#') { tokens.push({ type: 'HASH' }); i++; continue }
        if (c === ',') { tokens.push({ type: 'COMMA' }); i++; continue }
        if (c === '=' && input[i + 1] === '=') { tokens.push({ type: 'ABEQ' }); i += 2; continue }
        if (c === '=') { tokens.push({ type: 'EQ' }); i++; continue }
        if (c === '!' && input[i + 1] === '!' || c === '≠' && input[i + 1] === '≠') { tokens.push({ type: 'ABNOTEQ' }); i += 2; continue }
        if (c === '!' || c === '≠') { tokens.push({ type: 'NOTEQ' }); i++; continue }
        if (c === '&' && input[i + 1] === '&') { tokens.push({ type: 'ANDMARK' }); i += 2; continue }
        if (c === '?' && input[i + 1] === '?') { tokens.push({ type: 'ORMARK' }); i += 2; continue }
        if (c === '?') { tokens.push({ type: 'QMARK' }); i++; continue }
        if (c === '>' && input[i + 1] === '>') { tokens.push({ type: 'GTGT' }); i += 2; continue }
        if (c === '»') { tokens.push({ type: 'GTGT' }); i++; continue }
        if (c === '>' && input[i + 1] === '<') { tokens.push({ type: 'GTE' }); i += 2; continue }
        if (c === '>') { tokens.push({ type: 'GT' }); i++; continue }
        if (c === '<' && input[i + 1] === '<') { tokens.push({ type: 'LTLT' }); i += 2; continue }
        if (c === '«') { tokens.push({ type: 'LTLT' }); i++; continue }
        if (c === '<' && input[i + 1] === '>') { tokens.push({ type: 'LTE' }); i += 2; continue }
        if (c === '<') { tokens.push({ type: 'LT' }); i++; continue }
        if (c === '(') { tokens.push({ type: 'LPAREN' }); i++; continue }
        if (c === ')') { tokens.push({ type: 'RPAREN' }); i++; continue }
        if (c === '[') { tokens.push({ type: 'LBRACKET' }); i++; continue }
        if (c === ']') { tokens.push({ type: 'RBRACKET' }); i++; continue }

        if (/[0-9]/.test(c)) {
            let num = ''
            while (i < input.length && /[0-9.]/.test(input[i])) { num += input[i++] }
            tokens.push({ type: 'NUMBER', value: Number(num) }); continue
        }

        if (c === '"' || c === "'") {
            const quote = c; i++; let str = ''
            while (i < input.length && input[i] !== quote) { str += input[i++] }
            tokens.push({ type: 'STRING', value: str }); i++; continue
        }

        if (/[a-zA-Z_\$]/.test(c)) {
            let id = ''
            while (i < input.length && /[a-zA-Z0-9_\$]/.test(input[i])) id += input[i++]
            if (id === 'print') tokens.push({ type: 'PRINT' })
            else if (id === 'debug') tokens.push({ type: 'DEBUG' })
            else if (id === 'true') tokens.push({ type: 'BOOL', value: true })
            else if (id === 'false') tokens.push({ type: 'BOOL', value: false })
            else if (id === 'empty') tokens.push({ type: 'EMPTY' })
            else if (id === 'hot') tokens.push({ type: 'HOT' })
            else tokens.push({ type: 'IDENT', value: id })
            continue
        }

        throw new Error('Unexpected char: ' + c + ' at ' + i)
    }

    tokens.push({ type: 'EOF' })
    return tokens
}