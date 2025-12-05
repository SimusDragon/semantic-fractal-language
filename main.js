import fs from "fs"

import { tokenize } from "./lexer.js"
import { parse } from "./parser.js"
import { interpret } from "./interpreter.js"

const file = process.argv[2]

if (!file) {
    console.error("Use: node main.js [file name]")
    process.exit(1)
}

const source = fs.readFileSync(`./SFL/${file}.sfl`, "utf8")

try {
    const tokens = tokenize(source)
    const ast = parse(tokens)
    interpret(ast, new Set())
} catch (e) {
    console.error("Error in SFL:", e.message)
}