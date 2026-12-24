// Node test for site/search.js. Run: node test_search.js
const assert = require('assert')
const { searchFacilities, fold } = require('../site/search.js')
const list = [
  ['a', 'Example General Hospital', 'hospital', '100 Main Street', 'Example Falls', 'ON', 'P0T 1A0', 48.75, -86.1],
  ['b', 'Example Lake Nursing Station', 'clinic', '2 Shore Road', 'Example Lake', 'ON', 'P0V 2B0', 51.2, -90.3],
  ['c', "Centre hospitalier d'Exemple", 'hospital', '10 rue Principale', 'Saint-Exemple', 'QC', 'G0A 1A0', 47.1, -71.2],
]
assert.strictEqual(fold('Hôpital Sainte-Thérèse'), 'hopital sainte therese')
assert.deepStrictEqual(searchFacilities(list, 'saint exemple').map((f) => f[0]), ['c'])
assert.deepStrictEqual(searchFacilities(list, 'g0a').map((f) => f[0]), ['c'])
assert.deepStrictEqual(searchFacilities(list, 'p0v 2b0').map((f) => f[0]), ['b'])
assert.deepStrictEqual(searchFacilities(list, 'example', 'hospital').map((f) => f[0]), ['a'])
assert.deepStrictEqual(searchFacilities(list, '', '', 'QC').map((f) => f[0]), ['c'])
assert.strictEqual(searchFacilities(list, 'nowhere').length, 0)
console.log('search ok')
