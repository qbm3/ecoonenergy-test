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

  // The map in our colours: white land, grey water, grey roads, no blue
  function recolour(style) {
    for (const l of style.layers) {
      const paint = l.paint || (l.paint = {}), id = l.id;
      if (id === 'background') paint['background-color'] = '#FFFFFF';
      else if (id === 'water') paint['fill-color'] = '#D4D4D4';
      else if (l.type === 'fill') paint['fill-color'] = id === 'building' ? '#F1F1F1' : '#F7F7F7';
      else if (l.type === 'line' && id === 'waterway') paint['line-color'] = '#D4D4D4';
      else if (l.type === 'line' && /casing|minor|subtle/.test(id)) paint['line-color'] = '#DEDEDE';
      else if (l.type === 'symbol') { paint['text-color'] = /^label_/.test(id) ? '#3A3A3A' : '#767676'; paint['text-halo-color'] = '#FFFFFF'; }
    }
    // Shields and state lines say nothing about where we work
    style.layers = style.layers.filter(l => !/shield|boundary/.test(l.id));
    // Our own labels name these four, so the map leaves them out
    const ours = ['!', ['in', ['get', 'name'], ['literal', ['Ikoyi', 'Victoria Island', 'Lekki Phase I', 'Lekki Phase II', 'Lekki Phase 1', 'Lekki Phase 2']]]];
    style.layers.filter(l => l['source-layer'] === 'place').forEach(l => { l.filter = l.filter ? ['all', l.filter, ours] : ours; });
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
