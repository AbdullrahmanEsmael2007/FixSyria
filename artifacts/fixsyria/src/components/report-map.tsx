import { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import type { Report } from '@workspace/api-client-react';
import { useGetMapConfig } from '@workspace/api-client-react';
import { useI18n } from '@/lib/i18n';
import { STATUS_COLOR, SYRIA_BOUNDS, SYRIA_CENTER } from '@/lib/domain';

export const tileUrl = (dark: boolean) =>
  `/api/maps/tiles/${dark ? 'dark_all' : 'light_all'}/{z}/{x}/{y}`;
export const ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

// The API reports which basemap provider is actually serving tiles, so the credit
// shown to the user matches the imagery instead of assuming a provider.
function useTileProvider() {
  const { data } = useGetMapConfig();
  return {
    attribution: data?.attribution ?? ATTR,
    // Without a CARTO key the tiles come from OpenStreetMap, which has no dark variant.
    tintedDark: data?.tintedDark ?? true,
  };
}

function pinIcon(r: Report, selected: boolean) {
  const c = STATUS_COLOR[r.status];
  const size = Math.min(40, 26 + Math.round(Math.log2(1 + r.upvotes) * 2));
  const pulse = r.urgent && r.status !== 'resolved' ? `<span class="pulse" style="background:${c}"></span>` : '';
  return L.divIcon({
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div class="fs-pin ${selected ? 'sel' : ''}" style="width:${size}px;height:${size}px">${pulse}
      <div style="position:relative;width:100%;height:100%;border-radius:999px;background:#0e1013;border:3px solid ${c};display:flex;align-items:center;justify-content:center;box-shadow:0 6px 16px -4px rgba(0,0,0,.45)">
        <span style="font:600 ${size > 32 ? 12 : 10}px 'Geist Mono',monospace;color:#fff">${r.upvotes > 999 ? '1k+' : r.upvotes}</span>
      </div></div>`,
  });
}
const meIcon = L.divIcon({ className: '', iconSize: [18, 18], iconAnchor: [9, 9], html: '<div class="fs-me"></div>' });

export type FlyTarget = { lat: number; lng: number; zoom: number; key: number } | null;

function Controller({ fly }: { fly: FlyTarget }) {
  const map = useMap();
  const handled = useRef<number | null>(null);
  useEffect(() => {
    if (fly && handled.current !== fly.key) {
      handled.current = fly.key;
      map.stop();
      map.flyTo([fly.lat, fly.lng], fly.zoom, { duration: 0.6 });
    }
  }, [fly, map]);
  useMapEvents({ dragstart: () => map.stop() });
  return null;
}

function ResizeMap() {
  const map = useMap();
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
}
function ClickAway({ onClick }: { onClick: () => void }) {
  useMapEvents({ click: onClick });
  return null;
}

export function ReportMap({
  reports, selectedId, onSelect, fly, me,
}: {
  reports: Report[]; selectedId: number | null; onSelect: (id: number | null) => void; fly: FlyTarget; me: { lat: number; lng: number } | null;
}) {
  const { dark } = useI18n();
  const tiles = useTileProvider();
  const markers = useMemo(
    () => reports.map((r) => ({ r, icon: pinIcon(r, r.id === selectedId) })),
    [reports, selectedId],
  );
  return (
    <MapContainer
      center={[33.5138, 36.2765]}
      zoom={12}
      minZoom={3}
      className={dark && tiles.tintedDark ? 'size-full tiles-tinted-dark' : 'size-full'}
      zoomControl={false}
      worldCopyJump={false}
    >
      <TileLayer key={dark ? 'd' : 'l'} url={tileUrl(dark)} attribution={tiles.attribution} maxNativeZoom={18} maxZoom={20} />
      <Controller fly={fly} />
      <ResizeMap />
      <ClickAway onClick={() => onSelect(null)} />
      {markers.map(({ r, icon }) => (
        <Marker
          key={r.id}
          position={[r.lat, r.lng]}
          icon={icon}
          zIndexOffset={r.id === selectedId ? 1000 : r.upvotes}
          eventHandlers={{ click: (e) => { L.DomEvent.stopPropagation(e); onSelect(r.id); } }}
        />
      ))}
      {me && <Marker position={[me.lat, me.lng]} icon={meIcon} interactive={false} />}
    </MapContainer>
  );
}

const pickIcon = L.divIcon({
  className: '',
  iconSize: [34, 46],
  iconAnchor: [17, 44],
  html: `<svg width="34" height="46" viewBox="0 0 34 46"><path d="M17 45C17 45 33 27 33 16A16 16 0 0 0 1 16C1 27 17 45 17 45Z" fill="#0e1013" stroke="#fff" stroke-width="2"/><circle cx="17" cy="16" r="6" fill="hsl(356 82% 52%)"/></svg>`,
});

function PickEvents({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onPick(e.latlng.lat, e.latlng.lng) });
  return null;
}

export function PickMap({ pos, onPick, fly }: { pos: { lat: number; lng: number }; onPick: (lat: number, lng: number) => void; fly: FlyTarget }) {
  const { dark } = useI18n();
  const tiles = useTileProvider();
  return (
    <MapContainer center={[pos.lat, pos.lng]} zoom={15} className={dark && tiles.tintedDark ? 'size-full tiles-tinted-dark' : 'size-full'} zoomControl={false} minZoom={3}>
      <TileLayer key={dark ? 'd' : 'l'} url={tileUrl(dark)} attribution={tiles.attribution} maxNativeZoom={18} maxZoom={20} />
      <Controller fly={fly} />
      <ResizeMap />
      <PickEvents onPick={onPick} />
      <Marker
        position={[pos.lat, pos.lng]}
        icon={pickIcon}
        draggable
        eventHandlers={{ dragend: (e) => { const ll = (e.target as L.Marker).getLatLng(); onPick(ll.lat, ll.lng); } }}
      />
    </MapContainer>
  );
}

function AdminViewport({ reports, selectedId }: { reports: Report[]; selectedId: number | null }) {
  const map = useMap();
  // Polling and status updates must not move a map the admin is inspecting.
  const locations = JSON.stringify(reports.map(r => [r.id,r.lat,r.lng]).sort((a,b) => a[0] - b[0]));
  useEffect(() => {
    const points = JSON.parse(locations) as [number,number,number][];
    const selected = points.find(([id]) => id === selectedId);
    map.stop();
    if(selected) map.setView([selected[1],selected[2]],15);
    else if(points.length) map.fitBounds(points.map(([,lat,lng]) => [lat,lng] as [number,number]),{padding:[28,28],maxZoom:14});
  }, [locations, selectedId, map]);
  return null;
}

export function AdminMiniMap({ reports, selectedId, onSelect }: {
  reports: Report[]; selectedId: number | null; onSelect: (id: number | null) => void;
}) {
  const { dark } = useI18n();
  const tiles = useTileProvider();
  return (
    <MapContainer center={[34.73,36.71]} zoom={12} minZoom={3} className={dark && tiles.tintedDark ? 'size-full tiles-tinted-dark' : 'size-full'} zoomControl={false} scrollWheelZoom={false}>
      <TileLayer key={dark ? 'd' : 'l'} url={tileUrl(dark)} attribution={tiles.attribution} maxNativeZoom={18} maxZoom={20} />
      <ResizeMap />
      <AdminViewport reports={reports} selectedId={selectedId} />
      {reports.map(r => <Marker key={r.id} position={[r.lat,r.lng]} icon={pinIcon(r,r.id===selectedId)}
        eventHandlers={{click:() => onSelect(r.id)}} />)}
    </MapContainer>
  );
}

export { SYRIA_CENTER };
