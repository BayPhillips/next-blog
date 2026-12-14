// A stand-in for '@/sanity/lib/fetch' in hidden tests. Every query runs for real
// against the fixture dataset, so tests judge what a query returns, not how it's written.
//
//   jest.mock('@/sanity/lib/fetch', () => require('./fake-sanity.cjs'))
//
// Tests that need other documents can call setDataset([...dataset, extraDoc]).
const { execFileSync } = require('node:child_process')
const path = require('node:path')

const dataset = require('./dataset.json')
let current = dataset

function runGroq(query, params = {}) {
  const out = execFileSync(process.execPath, [path.join(__dirname, 'groq-eval.mjs')], {
    input: JSON.stringify({ query, params, dataset: current }),
  })
  return JSON.parse(out.toString())
}

const calls = []
async function sanityFetch({ query, params = {} }) {
  calls.push({ query, params })
  return runGroq(query, params)
}

function setDataset(docs) {
  current = docs
}

module.exports = { sanityFetch, runGroq, calls, dataset, setDataset }
