/* Op BOREAL health facilities page. French strings are an AI draft awaiting a fluent review. */
(function () {
  var DASHBOARD_PORT = 1867
  var T = {
    en: {
      title: 'Find a hospital or clinic',
      emergency: "In an emergency, call 911. Confirm a facility's services by phone when you can: this list is not updated live.",
      label: 'Town, name or postal code',
      kindAll: 'All types', kindHospital: 'Hospitals', kindClinic: 'Clinics and outpatient care', kindCare: 'Long-term and residential care',
      provAll: 'All provinces and territories',
      browse: 'Browse by province or territory',
      noscript: 'Search needs JavaScript. Browse by province below.',
      attribution: 'Contains information licensed under the Open Government Licence – Canada. Source: Statistics Canada, The Open Database of Healthcare Facilities.',
      madeby: 'Packaged by Op BOREAL.',
      count: function (n, total) { return n + ' of ' + total + ' shown' },
      more: 'Showing the first 200. Add a town or pick a province to narrow it.',
      map: 'Show on the map', nomap: 'No map location in the data',
      hospital: 'Hospital', clinic: 'Clinic', 'care-home': 'Care home',
      datadate: function (d, b) { return 'Data date: ' + d + '. Built ' + b + '.' },
      other: 'Français'
    },
    fr: {
      title: 'Trouver un hôpital ou une clinique',
      emergency: "En cas d'urgence, composez le 911. Confirmez les services par téléphone si possible : cette liste n'est pas mise à jour en direct.",
      label: 'Localité, nom ou code postal',
      kindAll: 'Tous les types', kindHospital: 'Hôpitaux', kindClinic: 'Cliniques et soins ambulatoires', kindCare: 'Soins de longue durée et résidences',
      provAll: 'Toutes les provinces et tous les territoires',
      browse: 'Parcourir par province ou territoire',
      noscript: 'La recherche a besoin de JavaScript. Parcourez par province ci-dessous.',
      attribution: 'Contient des informations visées par la Licence du gouvernement ouvert – Canada. Source : Statistique Canada, La Base de données ouverte sur les établissements de santé.',
      madeby: 'Préparé par Op BOREAL.',
      count: function (n, total) { return n + ' sur ' + total + ' affichés' },
      more: "Seuls les 200 premiers sont affichés. Ajoutez une localité ou choisissez une province.",
      map: 'Voir sur la carte', nomap: 'Aucune position dans les données',
      hospital: 'Hôpital', clinic: 'Clinique', 'care-home': 'Soins de longue durée',
      datadate: function (d, b) { return 'Date des données : ' + d + '. Préparé le ' + b + '.' },
      other: 'English'
    }
  }

  var data = window.BOREAL_FACILITIES || []
  var meta = window.BOREAL_FACILITIES_META || {}
  var provinces = window.BOREAL_PROVINCES || []
  var saved = null
  try { saved = localStorage.getItem('boreal-lang') } catch (e) {}
  var lang = saved || ((navigator.language || 'en').toLowerCase().indexOf('fr') === 0 ? 'fr' : 'en')

  var $ = function (id) { return document.getElementById(id) }

  function mapLink(f) {
    var host = location.hostname || 'localhost'
    var proto = location.protocol === 'https:' ? 'https:' : 'http:'
    return proto + '//' + host + ':' + DASHBOARD_PORT + '/maps?lat=' + f[7] + '&lng=' + f[8] + '&zoom=15'
  }

  function render() {
    var t = T[lang]
    var list = BorealSearch.searchFacilities(data, $('q').value, $('kind').value, $('prov').value)
    var shown = list.slice(0, 200)
    var ol = $('results')
    ol.innerHTML = ''
    shown.forEach(function (f) {
      var li = document.createElement('li')
      var name = document.createElement('div')
      name.className = 'name'
      name.textContent = f[1]
      var badge = document.createElement('span')
      badge.className = 'badge ' + f[2]
      badge.textContent = t[f[2]] || f[2]
      name.appendChild(badge)
      var addr = document.createElement('div')
      addr.textContent = [f[3], f[4], f[5], f[6]].filter(Boolean).join(', ')
      var actions = document.createElement('div')
      actions.className = 'actions'
      if (f[7] !== null && f[8] !== null) {
        var a = document.createElement('a')
        a.href = mapLink(f)
        a.target = '_blank'
        a.rel = 'noopener'
        a.textContent = t.map
        actions.appendChild(a)
        var coords = document.createElement('span')
        coords.textContent = f[7].toFixed(4) + ', ' + f[8].toFixed(4)
        actions.appendChild(coords)
      } else {
        actions.textContent = t.nomap
      }
      li.appendChild(name); li.appendChild(addr); li.appendChild(actions)
      ol.appendChild(li)
    })
    var count = t.count(shown.length, list.length)
    if (list.length > shown.length) count += ' ' + t.more
    $('count').textContent = (($('q').value || $('kind').value || $('prov').value) ? count : '')
    if (!$('q').value && !$('kind').value && !$('prov').value) ol.innerHTML = ''
  }

  function applyLang() {
    var t = T[lang]
    document.documentElement.lang = lang
    document.querySelectorAll('[data-t]').forEach(function (el) {
      var v = t[el.getAttribute('data-t')]
      if (typeof v === 'string') el.textContent = v
    })
    $('lang').textContent = t.other
    var sel = $('prov'), current = sel.value
    sel.innerHTML = ''
    var opt = document.createElement('option'); opt.value = ''; opt.textContent = t.provAll; sel.appendChild(opt)
    provinces.forEach(function (p) {
      var o = document.createElement('option'); o.value = p.code; o.textContent = p[lang]; sel.appendChild(o)
    })
    sel.value = current
    var ul = $('provlist'); ul.innerHTML = ''
    provinces.forEach(function (p) {
      var li = document.createElement('li'); var a = document.createElement('a')
      a.href = 'p/' + p.code + '.html'; a.textContent = p[lang]; li.appendChild(a); ul.appendChild(li)
    })
    $('datadate').textContent = meta.data_date ? t.datadate(meta.data_date, meta.built) : ''
    document.title = t.title
    render()
  }

  $('lang').addEventListener('click', function () {
    lang = lang === 'en' ? 'fr' : 'en'
    try { localStorage.setItem('boreal-lang', lang) } catch (e) {}
    applyLang()
  })
  ;['q', 'kind', 'prov'].forEach(function (id) {
    $(id).addEventListener('input', render)
    $(id).addEventListener('change', render)
  })
  applyLang()
})()
