/* Facility search (Op BOREAL). Pure functions so they can be tested with Node. */
(function (root) {
  function fold(text) {
    return String(text || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
  }

  // A record: [id, name, kind, address, city, province, postal, lat, lon]
  function searchFacilities(list, query, kind, province, limit) {
    var words = fold(query).split(' ').filter(Boolean)
    var postal = String(query || '').toUpperCase().replace(/\s+/g, '')
    var out = []
    for (var i = 0; i < list.length; i++) {
      var f = list[i]
      if (kind && f[2] !== kind) continue
      if (province && f[5] !== province) continue
      var score = 0
      if (words.length) {
        var name = fold(f[1])
        var city = fold(f[4])
        var hay = name + ' ' + city + ' ' + fold(f[3])
        var all = true
        for (var w = 0; w < words.length; w++) {
          if (hay.indexOf(words[w]) === -1) { all = false; break }
        }
        var f6 = String(f[6] || '').replace(/\s+/g, '')
        var postalHit = postal.length >= 3 && f6.indexOf(postal) === 0
        if (!all && !postalHit) continue
        if (postalHit) score += 4
        if (city === fold(query)) score += 3
        if (name.indexOf(words[0]) === 0) score += 1
      }
      if (f[2] === 'hospital') score += 1
      out.push({ f: f, score: score })
    }
    out.sort(function (a, b) {
      return b.score - a.score || String(a.f[1]).localeCompare(String(b.f[1]))
    })
    if (limit) out = out.slice(0, limit)
    return out.map(function (x) { return x.f })
  }

  var api = { fold: fold, searchFacilities: searchFacilities }
  if (typeof module !== 'undefined' && module.exports) module.exports = api
  else root.BorealSearch = api
})(this)
