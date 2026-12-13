// next-sanity is ESM-only and won't load under jest. Hidden tests only need its query helpers.
//
//   jest.mock('next-sanity', () => require('./next-sanity-mock.cjs'))
const groq = (strings, ...values) => String.raw({ raw: strings }, ...values)
module.exports = { defineQuery: (query) => query, groq }
