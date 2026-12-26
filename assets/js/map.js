/* Eco One: the map of the areas we cover. Pick an area and the map flies there.
   MapLibre draws it and OpenFreeMap supplies it. Neither needs an account or a key.
   To move a pin, change data-area="longitude,latitude" in src/partials/areas.html.
   data-label="up" puts a name above its pin, so it doesn't sit under the next one. */

(() => {
  const box = $('[data-areas]');
  if (!box) return;
  const LIB = 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.2/dist/maplibre-gl';
  const STYLE = 'https://tiles.openfreemap.org/styles/positron';
  const areas = $$('[data-area]', box).map(btn => ({ btn, at: btn.dataset.area.split(',').map(Number) }));
  const frame = $('.area-map', box), all = $('[data-area-all]', box);
  let map, open = null;

  const add = (tag, props) => new Promise((ok, no) => document.head.append(Object.assign(document.createElement(tag), { crossOrigin: 'anonymous', onload: ok, onerror: no, ...props })));

  // A quiet map: white land, pale water with soft edges, thin grey roads, small spaced capitals
  const grow = (...stops) => ['interpolate', ['exponential', 1.4], ['zoom'], ...stops];
  function recolour(style) {
    style.layers = style.layers.filter(l => !/shield|boundary|casing|subtle|railway|aeroway|building|residential|ice|glacier|path/.test(l.id));
    // Our own labels name the first four, and the rest sit right under a pin, so the map leaves them out
    const ours = ['!', ['in', ['get', 'name'], ['literal', ['Ikoyi', 'Victoria Island', 'Lekki Phase I', 'Lekki Phase II', 'Lekki Phase 1', 'Lekki Phase 2', 'Eko Atlantic', 'Falomo', 'Chisco', 'Ilado']]]];
    for (const l of style.layers) {
      const id = l.id, city = /^label_city/.test(id);
      if (id === 'background') l.paint = { 'background-color': '#FFFFFF' };
      else if (id === 'water') l.paint = { 'fill-color': '#E2E2E2' };
      else if (l.type === 'fill') l.paint = { 'fill-color': '#F6F6F6' };
      else if (id === 'waterway') l.paint = { 'line-color': '#E2E2E2', 'line-width': 1.5 };
      else if (/motorway|major/.test(id) && l.type === 'line') l.paint = { 'line-color': '#DFDFDF', 'line-width': grow(9, 0.7, 13, 1.6, 16, 6) };
      else if (l.type === 'line') l.paint = { 'line-color': '#EEEEEE', 'line-width': grow(11, 0.5, 13, 1, 16, 5) };
      else if (l.type === 'symbol') {
        const road = /^highway/.test(id), water = /water/.test(id);
        l.paint = { 'text-color': city ? '#4A4A4A' : road || water ? '#ABABAB' : '#8C8C8C', 'text-halo-color': water ? '#E2E2E2' : '#FFFFFF', 'text-halo-width': 1.2 };
        l.layout = { ...l.layout, 'text-font': ['Noto Sans Regular'], 'text-size': city ? 15 : road ? 9 : 10, ...(city ? {} : { 'text-transform': 'uppercase', 'text-letter-spacing': 0.14 }) };
        if (l['source-layer'] === 'place') l.filter = l.filter ? ['all', l.filter, ours] : ours;
      }
    }
    // The light band where water meets the shore
    const at = style.layers.findIndex(l => l.id === 'water'), sea = style.layers[at];
    style.layers.splice(at + 1, 0, { id: 'shore', type: 'line', source: sea.source, 'source-layer': sea['source-layer'], filter: sea.filter, paint: { 'line-color': '#F4F4F4', 'line-width': grow(9, 2, 13, 9, 16, 18), 'line-blur': grow(9, 2, 13, 8, 16, 16) } });
    return style;
  }

  const bounds = () => areas.reduce((b, a) => b.extend(a.at), new maplibregl.LngLatBounds(areas[0].at, areas[0].at));
  const wide = () => ({ padding: { top: 90, bottom: 90, left: 60, right: 60 }, maxZoom: 13 });

  function pick(area) {
    open = area;
    areas.forEach(a => {
      a.btn.setAttribute('aria-pressed', String(a === area));
      if (a.pin) a.pin.classList.toggle('on', a === area);
    });
    all.hidden = !area || !map;
    if (!map) return;
    if (area) map.flyTo({ center: area.at, zoom: 13.4, speed: 1.1, curve: 1.5 });
    else map.fitBounds(bounds(), { ...wide(), duration: 1400 });
  }
  areas.forEach(a => a.btn.addEventListener('click', () => pick(a === open ? null : a)));
  all.addEventListener('click', () => pick(null));
  $$('[data-area-zoom]', box).forEach(b => b.addEventListener('click', () => map && map.zoomTo(map.getZoom() + Number(b.dataset.areaZoom))));

  async function start() {
    try {
      const [res] = await Promise.all([
        fetch(STYLE),
        add('link', { rel: 'stylesheet', href: LIB + '.css', integrity: 'sha256-qx5w1Z7EBGW65+cDDaLzzPKBM/1QLmK9WY7vut/XpzI=' }),
        add('script', { src: LIB + '.js', integrity: 'sha256-6ZgdNFWrBbxJPxG37BYUjURFM1ci3B9I7/uKvM+Jbbk=' }),
      ]);
      const style = recolour(await res.json());
      map = new maplibregl.Map({
        container: $('[data-area-canvas]', box), style, bounds: bounds(), fitBoundsOptions: wide(),
        minZoom: 9, maxZoom: 17, cooperativeGestures: true, dragRotate: false, pitchWithRotate: false,
        attributionControl: false,
      });
      map.touchZoomRotate.disableRotation();
      map.addControl(new maplibregl.AttributionControl({ compact: false }), 'bottom-right');
      areas.forEach(a => {
        a.pin = Object.assign(document.createElement('button'), { type: 'button', className: 'area-pin' + (a.btn.dataset.label === 'up' ? ' up' : ''), innerHTML: `<span></span><b>${a.btn.textContent}</b>` });
        a.pin.addEventListener('click', () => pick(a));
        new maplibregl.Marker({ element: a.pin }).setLngLat(a.at).addTo(map);
      });
      map.once('load', () => frame.classList.add('ready'));
      new ResizeObserver(() => { if (!open) map.fitBounds(bounds(), { ...wide(), animate: false }); }).observe(frame);
      if (open) pick(open);
    } catch {
      map = null;
      frame.hidden = true; // no connection to the map: the list of areas still says where we work
    }
  }

  // The map is heavy, so it loads only when the visitor gets near it
  const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { near.disconnect(); start(); } }, { rootMargin: '500px 0px' });
  near.observe(box);
})();
