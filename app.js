{
const KEY = 'pendientes-v1';
const $ = id => document.getElementById(id);
const SAN_JUAN = [-31.5375, -68.5364];

let tareas = [];
try { tareas = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { tareas = []; }
let miPos = null, watchId = null, swReg = null;
let lugarElegido = null; // {nombre, lat, lng, radio}

const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function dist(a, b, c, d) {
  const R = 6371000, r = Math.PI / 180, x = (c - a) * r, y = (d - b) * r;
  const h = Math.sin(x / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(y / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const fmtDist = m => m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km';
const fmtHora = d => d.toLocaleTimeString('es-AR', {hour: '2-digit', minute: '2-digit'});
const fmtFecha = s => { const d = new Date(s); return d.toLocaleDateString('es-AR', {weekday: 'short', day: 'numeric', month: 'short'}) + ' ' + fmtHora(d); };

function guardar() { try { localStorage.setItem(KEY, JSON.stringify(tareas)); } catch (e) {} pintar(); }

function pintar() {
  const ul = $('lista'), pend = tareas.filter(t => !t.hecha).length;
  $('contador').textContent = pend + (pend === 1 ? ' pendiente' : ' pendientes');
  if (!tareas.length) { ul.innerHTML = '<li class="empty">Todavía no cargaste tareas.</li>'; return; }
  const orden = tareas.slice().sort((a, b) => a.hecha !== b.hecha ? (a.hecha ? 1 : -1) : ((a.fecha || '9') < (b.fecha || '9') ? -1 : 1));
  ul.innerHTML = orden.map(t => {
    const m = [];
    if (t.fecha) m.push('Hora: ' + fmtFecha(t.fecha) + (t.antes > 0 ? ' · aviso ' + (t.antes >= 60 ? (t.antes / 60) + ' h' : t.antes + ' min') + ' antes' : ''));
    if (t.lat != null) {
      let l = 'Lugar: ' + esc(t.lugar || 'Lugar elegido') + ' · ' + fmtDist(t.radio);
      if (miPos) { const d = dist(miPos.lat, miPos.lng, t.lat, t.lng); l += d <= t.radio ? ' · <span class="near">estás cerca</span>' : ' · a ' + fmtDist(d); }
      m.push(l);
    }
    return `<li class="task${t.hecha ? ' done' : ''}"><input type="checkbox" data-id="${esc(t.id)}" ${t.hecha ? 'checked' : ''} aria-label="Marcar como hecha"><div><p class="t">${esc(t.titulo)}</p><p class="meta">${m.join('<br>') || 'Sin hora ni lugar'}</p></div><button class="x" data-del="${esc(t.id)}" aria-label="Borrar">×</button></li>`;
  }).join('');
}

// ---------- avisos ----------
function avisar(texto, tag) {
  const a = $('aviso'); a.textContent = texto; a.hidden = false;
  clearTimeout(avisar.t); avisar.t = setTimeout(() => { a.hidden = true; }, 20000);
  try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) {}
  if (window.Notification && Notification.permission === 'granted') {
    const opts = {body: texto, tag: tag || texto, icon: 'icon-192.png', badge: 'icon-192.png', vibrate: [200, 100, 200]};
    if (swReg) swReg.showNotification('Mis pendientes', opts).catch(() => {});
    else try { new Notification('Mis pendientes', opts); } catch (e) {}
  }
}

function revisarHora() {
  const ahora = Date.now(); let cambio = false;
  for (const t of tareas) {
    if (t.hecha || !t.fecha || t.avisadoHora) continue;
    const evento = new Date(t.fecha).getTime();
    if (ahora >= evento - (t.antes || 0) * 60000) {
      t.avisadoHora = true; cambio = true;
      avisar(ahora < evento ? `${t.titulo} a las ${fmtHora(new Date(evento))}` : `${t.titulo}: es ahora`, 'h' + t.id);
    }
  }
  if (cambio) guardar();
}

function revisarLugar() {
  if (!miPos) return;
  let cambio = false;
  for (const t of tareas) {
    if (t.hecha || t.lat == null) continue;
    const cerca = dist(miPos.lat, miPos.lng, t.lat, t.lng) <= t.radio;
    if (cerca && !t.dentro) { t.dentro = true; cambio = true; avisar(`Estás cerca de ${t.lugar || 'el lugar'}: ${t.titulo}`, 'l' + t.id); }
    else if (!cerca && t.dentro) { t.dentro = false; cambio = true; }
  }
  if (cambio) { try { localStorage.setItem(KEY, JSON.stringify(tareas)); } catch (e) {} }
  pintar();
}

function seguirUbicacion() {
  if (!navigator.geolocation) { $('txtLoc').textContent = 'Ubicación: no disponible'; return; }
  if (watchId != null) return;
  watchId = navigator.geolocation.watchPosition(p => {
    miPos = {lat: p.coords.latitude, lng: p.coords.longitude};
    $('dotLoc').classList.add('on'); $('txtLoc').textContent = 'Ubicación: activa';
    revisarLugar();
  }, () => {
    watchId = null; $('dotLoc').classList.remove('on'); $('txtLoc').textContent = 'Ubicación: sin permiso';
  }, {enableHighAccuracy: true, maximumAge: 30000, timeout: 30000});
}

function estadoNotif() {
  if (!window.Notification) { $('txtNot').textContent = 'Notificaciones: solo en pantalla'; return; }
  const p = Notification.permission;
  $('dotNot').classList.toggle('on', p === 'granted');
  $('txtNot').textContent = p === 'granted' ? 'Notificaciones: activas' : p === 'denied' ? 'Notificaciones: bloqueadas' : 'Notificaciones: sin permiso';
  $('btnActivar').hidden = p === 'granted' && watchId != null;
}

$('btnActivar').addEventListener('click', async () => {
  seguirUbicacion();
  if (window.Notification && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch (e) {} }
  estadoNotif();
});

// ---------- mapa ----------
let map = null, marcador = null, circulo = null, yo = null;

function abrirMapa() {
  $('mapa').hidden = false;
  document.body.style.overflow = 'hidden';
  if (!window.L) { $('mNombre').textContent = 'No se pudo cargar el mapa. Revisá la conexión.'; return; }
  if (!map) {
    map = L.map('map', {zoomControl: true}).setView(miPos ? [miPos.lat, miPos.lng] : SAN_JUAN, miPos ? 15 : 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 19, attribution: '© OpenStreetMap'}).addTo(map);
    map.on('click', e => elegir(e.latlng.lat, e.latlng.lng, null));
  }
  setTimeout(() => map.invalidateSize(), 50);
  if (lugarElegido) { $('radio').value = String(lugarElegido.radio); elegir(lugarElegido.lat, lugarElegido.lng, lugarElegido.nombre); }
  if (miPos) {
    if (!yo) yo = L.circleMarker([miPos.lat, miPos.lng], {radius: 7, color: '#fff', weight: 2, fillColor: '#2b7cd3', fillOpacity: 1}).addTo(map);
    else yo.setLatLng([miPos.lat, miPos.lng]);
  }
  setTimeout(() => $('q').focus(), 100);
}
function cerrarMapa() { $('mapa').hidden = true; document.body.style.overflow = ''; $('resultados').innerHTML = ''; }

let pendiente = null;
function elegir(lat, lng, nombre) {
  const radio = +$('radio').value;
  pendiente = {lat, lng, nombre: nombre || 'Punto en el mapa', radio};
  if (!marcador) marcador = L.marker([lat, lng]).addTo(map); else marcador.setLatLng([lat, lng]);
  if (!circulo) circulo = L.circle([lat, lng], {radius: radio, color: '#2f6f5e', weight: 1, fillOpacity: .12}).addTo(map);
  else circulo.setLatLng([lat, lng]).setRadius(radio);
  map.setView([lat, lng], Math.max(map.getZoom(), 16));
  $('mNombre').textContent = pendiente.nombre;
  $('mConfirmar').disabled = false;
  if (!nombre) nombrar(lat, lng);
}

async function nombrar(lat, lng) {
  $('mNombre').textContent = 'Buscando el nombre del lugar…';
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&accept-language=es`);
    const j = await r.json();
    if (pendiente && pendiente.lat === lat) {
      const a = j.address || {};
      pendiente.nombre = j.name || [a.road, a.house_number].filter(Boolean).join(' ') || (j.display_name || '').split(',')[0] || 'Punto en el mapa';
      $('mNombre').textContent = pendiente.nombre;
    }
  } catch (e) { if (pendiente && pendiente.lat === lat) $('mNombre').textContent = pendiente.nombre; }
}

$('fBuscar').addEventListener('submit', async e => {
  e.preventDefault();
  const q = $('q').value.trim(); if (!q) return;
  const ul = $('resultados');
  ul.innerHTML = '<li><button type="button" disabled>Buscando…</button></li>';
  const c = map ? map.getCenter() : {lat: SAN_JUAN[0], lng: SAN_JUAN[1]};
  const vb = [c.lng - 0.5, c.lat + 0.5, c.lng + 0.5, c.lat - 0.5].join(',');
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=8&accept-language=es&countrycodes=ar&viewbox=${vb}&q=${encodeURIComponent(q)}`);
    const res = await r.json();
    if (!res.length) { ul.innerHTML = '<li><button type="button" disabled>No encontré nada. Probá con la calle y la ciudad, o tocá el mapa.</button></li>'; return; }
    ul.innerHTML = res.map((p, i) => {
      const partes = (p.display_name || '').split(',');
      const titulo = p.name || partes[0];
      return `<li><button type="button" data-i="${i}">${esc(titulo)}<small>${esc(partes.slice(1, 4).join(',').trim())}</small></button></li>`;
    }).join('');
    ul.onclick = ev => {
      const b = ev.target.closest('button[data-i]'); if (!b) return;
      const p = res[+b.dataset.i];
      ul.innerHTML = '';
      $('q').blur();
      elegir(parseFloat(p.lat), parseFloat(p.lon), p.name || (p.display_name || '').split(',')[0]);
    };
  } catch (err) {
    ul.innerHTML = '<li><button type="button" disabled>No pude buscar. Revisá la conexión o tocá el mapa.</button></li>';
  }
});

$('radio').addEventListener('change', () => { if (pendiente) { pendiente.radio = +$('radio').value; circulo && circulo.setRadius(pendiente.radio); } });
$('mCerrar').addEventListener('click', cerrarMapa);
$('btnLugar').addEventListener('click', abrirMapa);
$('mConfirmar').addEventListener('click', () => {
  if (!pendiente) return;
  pendiente.radio = +$('radio').value;
  lugarElegido = Object.assign({}, pendiente);
  $('lugarTxt').textContent = `${lugarElegido.nombre} · ${fmtDist(lugarElegido.radio)}`;
  $('btnLugar').textContent = 'Cambiar';
  cerrarMapa();
});

// ---------- formulario y lista ----------
$('form').addEventListener('submit', e => {
  e.preventDefault();
  const titulo = $('titulo').value.trim(); if (!titulo) return;
  tareas.push({
    id: Date.now().toString(36), titulo, fecha: $('fecha').value || null, antes: +$('antes').value,
    lugar: lugarElegido ? lugarElegido.nombre : '', lat: lugarElegido ? lugarElegido.lat : null,
    lng: lugarElegido ? lugarElegido.lng : null, radio: lugarElegido ? lugarElegido.radio : 300, hecha: false
  });
  const conLugar = !!lugarElegido;
  e.target.reset(); guardar();
  if (conLugar) seguirUbicacion();
});
$('form').addEventListener('reset', () => {
  lugarElegido = null; pendiente = null;
  $('lugarTxt').textContent = 'Sin lugar'; $('btnLugar').textContent = 'Elegir en el mapa';
  if (marcador) { marcador.remove(); marcador = null; } if (circulo) { circulo.remove(); circulo = null; }
  $('mNombre').textContent = 'Buscá un lugar o tocá el mapa'; $('mConfirmar').disabled = true;
});

$('lista').addEventListener('click', e => {
  const c = e.target.closest('[data-id]'), d = e.target.closest('[data-del]');
  if (c) { const t = tareas.find(x => x.id === c.dataset.id); if (t) { t.hecha = c.checked; guardar(); } }
  if (d) { tareas = tareas.filter(x => x.id !== d.dataset.del); guardar(); }
});

// ---------- arranque ----------
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(r => { swReg = r; }).catch(() => {});
}
pintar(); estadoNotif(); revisarHora();
setInterval(revisarHora, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { revisarHora(); revisarLugar(); } });
if (navigator.permissions) {
  navigator.permissions.query({name: 'geolocation'}).then(r => { if (r.state === 'granted') { seguirUbicacion(); estadoNotif(); } }).catch(() => {});
}
}
