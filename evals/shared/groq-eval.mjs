// Evaluates one GROQ query with groq-js, the reference GROQ implementation.
// Reads {"query","params","dataset"} as JSON on stdin and prints the result.
// Called by fake-sanity.cjs in a child process, because groq-js is ESM-only and jest isn't.
import fs from 'node:fs'
import { parse, evaluate } from 'groq-js'

const { query, params = {}, dataset } = JSON.parse(fs.readFileSync(0, 'utf8'))
const result = await evaluate(parse(query, { params }), { dataset, params })
process.stdout.write(JSON.stringify((await result.get()) ?? null))
