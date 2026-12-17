import L from 'leaflet';
import { bandFor } from '../../shared/aqi';
import { distanceFactor, freshnessFactor, PARAMS } from '../../shared/estimate';
import type { StationReading } from '../../shared/types';

const CELL = 10; // screen pixels per sample; the canvas is drawn small and scaled up smoothly

function km(aLat: number, aLon: number, bLat: number, bLon: number) {
  const r = Math.PI / 180;
  const dLat = (bLat - aLat) * r, dLon = (bLon - aLon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/**
 * A soft PM2.5 surface between the stations, weighted exactly the way ground estimates are
 * (distance factor × freshness factor). Where little evidence reaches a spot, the colour fades
 * out, so the map never claims more than the stations support.
 */
export class SmogLayer extends L.Layer {
  private canvas = document.createElement('canvas');
  private stations: (StationReading & { age: number })[] = [];
  private shown = false;

  setStations(stations: StationReading[]) {
    const now = Date.now();
    this.stations = stations.map((s) => ({ ...s, age: (now - Date.parse(s.observedAt)) / 3.6e6 }));
    if (this.shown) this.redraw();
    return this;
  }

  onAdd(map: L.Map) {
    this.canvas.className = 'smog-canvas leaflet-zoom-hide';
    map.getPanes().overlayPane.appendChild(this.canvas);
    map.on('moveend zoomend resize', this.redraw, this);
    this.shown = true;
    this.redraw();
    return this;
  }

  onRemove(map: L.Map) {
    this.canvas.remove();
    map.off('moveend zoomend resize', this.redraw, this);
    this.shown = false;
    return this;
  }

  redraw() {
    const map = (this as unknown as { _map?: L.Map })._map;
    if (!map) return;
    const size = map.getSize();
    const w = Math.ceil(size.x / CELL), h = Math.ceil(size.y / CELL);
    const topLeft = map.containerPointToLayerPoint([0, 0]);
    L.DomUtil.setPosition(this.canvas, topLeft);
    this.canvas.style.width = `${size.x}px`;
    this.canvas.style.height = `${size.y}px`;
    this.canvas.width = w;
    this.canvas.height = h;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const ll = map.containerPointToLatLng([x * CELL + CELL / 2, y * CELL + CELL / 2]);
        let sw = 0, sv = 0;
        for (const s of this.stations) {
          const wt = distanceFactor(km(ll.lat, ll.lng, s.lat, s.lon)) * freshnessFactor(s.age);
          sw += wt; sv += wt * s.pm25;
        }
        if (sw < 1e-4) continue;
        const pm = sv / sw;
        const conf = sw / (sw + PARAMS.EVIDENCE_HALF);
        const [r, g, b] = rgb(bandFor(Math.round(pm)).color);
        const i = (y * w + x) * 4;
        img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b;
        img.data[i + 3] = Math.round(255 * 0.3 * conf);
      }
    }
    ctx.putImageData(img, 0, 0);
  }
}
