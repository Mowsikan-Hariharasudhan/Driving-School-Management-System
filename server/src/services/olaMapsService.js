/**
 * Ola Maps API Service (ported from origin/maps using native fetch).
 * Requires OLA_MAPS_API_KEY in server/.env. Never fabricates coordinates.
 */
const OLA_MAPS_BASE_URL = 'https://api.olamaps.io';

function getApiKey() {
  const key = process.env.OLA_MAPS_API_KEY;
  if (!key || !key.trim()) {
    const err = new Error('OLA_MAPS_API_KEY is not configured in server/.env.');
    err.statusCode = 503;
    throw err;
  }
  return key.trim();
}

function validateCoordinates(lat, lng) {
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    const err = new Error(`Invalid coordinates: (${lat}, ${lng})`);
    err.statusCode = 400;
    throw err;
  }
  return { lat: latitude, lng: longitude };
}

function decodePolyline(encoded) {
  if (!encoded || typeof encoded !== 'string') return [];
  let index = 0;
  const len = encoded.length;
  const coordinates = [];
  let lat = 0;
  let lng = 0;
  while (index < len) {
    let b; let shift = 0; let result = 0;
    do { b = encoded.charCodeAt(index++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
    lat += (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    shift = 0; result = 0;
    do { b = encoded.charCodeAt(index++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
    lng += (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    coordinates.push([lng / 1e5, lat / 1e5]);
  }
  return coordinates;
}

async function autocompletePlaces(input) {
  const apiKey = getApiKey();
  const q = String(input || '').trim();
  if (!q) {
    const err = new Error('Search query is required.');
    err.statusCode = 400;
    throw err;
  }
  const url = `${OLA_MAPS_BASE_URL}/places/v1/autocomplete?input=${encodeURIComponent(q)}&location=18.5204,73.8567&radius=35000&api_key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url);
  if (!res.ok) {
    const err = new Error(`Ola Maps Autocomplete failed (${res.status}).`);
    err.statusCode = res.status;
    throw err;
  }
  const data = await res.json();
  return (data.predictions || []).map((p) => ({
    place_id: p.place_id,
    place_name: p.structured_formatting?.main_text || p.description,
    formatted_address: p.description,
  }));
}

async function getPlaceDetails(placeId) {
  const apiKey = getApiKey();
  if (!placeId) {
    const err = new Error('place_id is required.');
    err.statusCode = 400;
    throw err;
  }
  const url = `${OLA_MAPS_BASE_URL}/places/v1/details?place_id=${encodeURIComponent(placeId)}&api_key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url);
  if (!res.ok) {
    const err = new Error(`Ola Maps Place Details failed (${res.status}).`);
    err.statusCode = res.status;
    throw err;
  }
  const data = await res.json();
  const loc = data?.result?.geometry?.location;
  if (!loc) {
    const err = new Error('Place details did not include coordinates.');
    err.statusCode = 404;
    throw err;
  }
  const coords = validateCoordinates(loc.lat, loc.lng);
  return {
    place_id: placeId,
    place_name: data.result.name || data.result.formatted_address,
    formatted_address: data.result.formatted_address || data.result.name,
    latitude: coords.lat,
    longitude: coords.lng,
  };
}

async function generateRoute({ origin, destination, waypoints = [] }) {
  const apiKey = getApiKey();
  const start = validateCoordinates(origin.lat, origin.lng);
  const end = validateCoordinates(destination.lat, destination.lng);
  const params = new URLSearchParams({
    origin: `${start.lat},${start.lng}`,
    destination: `${end.lat},${end.lng}`,
    mode: 'driving',
    alternatives: 'false',
    steps: 'true',
    overview: 'full',
    route_preference: 'fastest',
    api_key: apiKey,
  });
  if (Array.isArray(waypoints) && waypoints.length > 0) {
    const validWps = waypoints.map((wp) => validateCoordinates(wp.lat, wp.lng));
    params.set('waypoints', validWps.map((wp) => `${wp.lat},${wp.lng}`).join('|'));
  }

  const res = await fetch(`${OLA_MAPS_BASE_URL}/routing/v1/directions?${params.toString()}`, { method: 'POST' });
  if (!res.ok) {
    const err = new Error(`Ola Maps Directions API failed (${res.status}).`);
    err.statusCode = res.status;
    throw err;
  }
  const data = await res.json();
  const route = data?.routes?.[0];
  if (!route) {
    const err = new Error('Ola Maps returned no routes for these coordinates.');
    err.statusCode = 502;
    throw err;
  }
  const legs = Array.isArray(route.legs) ? route.legs : [];
  let distanceM = 0;
  let durationS = 0;
  for (const leg of legs) {
    distanceM += Number(leg?.distance || 0);
    durationS += Number(leg?.duration || 0);
  }
  return {
    geometry: { type: 'LineString', coordinates: decodePolyline(route.overview_polyline) },
    estimatedDistanceM: Math.round(distanceM),
    estimatedDurationS: Math.round(durationS),
  };
}

module.exports = {
  validateCoordinates,
  autocompletePlaces,
  getPlaceDetails,
  generateRoute,
};
