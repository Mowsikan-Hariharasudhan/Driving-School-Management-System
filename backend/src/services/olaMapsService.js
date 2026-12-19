const axios = require('axios');

const OLA_MAPS_BASE_URL = 'https://api.olamaps.io';

function getApiKey() {
  const key = process.env.OLA_MAPS_API_KEY;
  if (!key || !key.trim()) {
    const err = new Error('OLA_MAPS_API_KEY is not configured on the server.');
    err.statusCode = 503;
    err.code = 'OLA_MAPS_NOT_CONFIGURED';
    throw err;
  }
  return key.trim();
}

function validateCoordinates(lat, lng) {
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    const err = new Error(`Invalid coordinates: (${lat}, ${lng})`);
    err.statusCode = 400;
    throw err;
  }
  return { lat: latitude, lng: longitude };
}

async function geocodePlace(address) {
  const apiKey = getApiKey();
  if (!address || typeof address !== 'string') {
    const err = new Error('Address query is required for geocoding.');
    err.statusCode = 400;
    throw err;
  }

  try {
    const response = await axios.get(`${OLA_MAPS_BASE_URL}/places/v1/geocode`, {
      params: { address, api_key: apiKey },
      timeout: 10000,
    });

    const results = response.data?.geocodingResults || [];
    if (!results.length || !results[0]?.geometry?.location) {
      const err = new Error(`No geocoding results found for "${address}".`);
      err.statusCode = 404;
      throw err;
    }

    const loc = results[0].geometry.location;
    return validateCoordinates(loc.lat, loc.lng);
  } catch (err) {
    if (err.statusCode) throw err;
    const status = err.response?.status || 502;
    const message =
      status === 429
        ? 'Ola Maps API rate limit exceeded. Please try again later.'
        : `Ola Maps geocoding failed for "${address}".`;
    const wrapped = new Error(message);
    wrapped.statusCode = status;
    throw wrapped;
  }
}

function decodePolyline(encoded) {
  if (!encoded || typeof encoded !== 'string') return [];
  let index = 0;
  const len = encoded.length;
  const coordinates = [];
  let lat = 0;
  let lng = 0;

  while (index < len) {
    let b;
    let shift = 0;
    let result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlng = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lng += dlng;

    coordinates.push([lng / 1e5, lat / 1e5]);
  }
  return coordinates;
}

function normalizeRouteResponse(data) {
  const route = data?.routes?.[0];
  if (!route) {
    const err = new Error('Ola Maps Directions API returned no routes.');
    err.statusCode = 502;
    throw err;
  }

  const encoded = route.overview_polyline;
  const coordinates = decodePolyline(encoded);
  const metadata = calculateRouteMetadata(route);

  return {
    geometry: {
      type: 'LineString',
      coordinates,
    },
    estimatedDistanceM: metadata.distanceM,
    estimatedDurationS: metadata.durationS,
  };
}

function calculateRouteMetadata(route) {
  const legs = Array.isArray(route?.legs) ? route.legs : [];
  let distanceM = 0;
  let durationS = 0;
  for (const leg of legs) {
    distanceM += Number(leg?.distance || 0);
    durationS += Number(leg?.duration || 0);
  }
  return {
    distanceM: Math.round(distanceM),
    durationS: Math.round(durationS),
  };
}

async function autocompletePlaces(input) {
  const apiKey = getApiKey();
  if (!input || typeof input !== 'string' || !input.trim()) {
    const err = new Error('Search query is required.');
    err.statusCode = 400;
    throw err;
  }
  try {
    const response = await axios.get(`${OLA_MAPS_BASE_URL}/places/v1/autocomplete`, {
      params: {
        input: input.trim(),
        location: '10.6589,77.0085',
        radius: 30000,
        api_key: apiKey,
      },
      timeout: 10000,
    });
    return (response.data?.predictions || []).map((p) => ({
      place_id: p.place_id,
      place_name: p.structured_formatting?.main_text || p.description,
      formatted_address: p.description,
    }));
  } catch (err) {
    const status = err.response?.status || 502;
    console.error('Ola Maps Autocomplete error:', {
      status,
      olaStatus: err.response?.data?.status,
      message: err.response?.data?.message || err.message,
      requestId: err.response?.headers?.['x-request-id'],
    });
    const wrapped = new Error(`Ola Maps Autocomplete failed (${status}).`);
    wrapped.statusCode = status;
    throw wrapped;
  }
}

async function getPlaceDetails(placeId) {
  const apiKey = getApiKey();
  if (!placeId) {
    const err = new Error('place_id is required.');
    err.statusCode = 400;
    throw err;
  }
  try {
    const response = await axios.get(`${OLA_MAPS_BASE_URL}/places/v1/details`, {
      params: { place_id: placeId, api_key: apiKey },
      timeout: 10000,
    });
    const result = response.data?.result;
    const loc = result?.geometry?.location;
    if (!loc) {
      const err = new Error('Place details did not include coordinates.');
      err.statusCode = 404;
      throw err;
    }
    const coords = validateCoordinates(loc.lat, loc.lng);
    return {
      place_id: placeId,
      place_name: result.name || result.formatted_address,
      formatted_address: result.formatted_address || result.name,
      latitude: coords.lat,
      longitude: coords.lng,
      location_verified: true,
      verification_timestamp: new Date().toISOString(),
    };
  } catch (err) {
    if (err.statusCode) throw err;
    const status = err.response?.status || 502;
    console.error('Ola Maps Place Details error:', {
      status,
      olaStatus: err.response?.data?.status,
      message: err.response?.data?.message || err.message,
      requestId: err.response?.headers?.['x-request-id'],
    });
    const wrapped = new Error(`Ola Maps Place Details failed (${status}).`);
    wrapped.statusCode = status;
    throw wrapped;
  }
}

async function generateRoute({ origin, destination, waypoints = [] }) {
  const apiKey = getApiKey();
  const start = validateCoordinates(origin.lat, origin.lng);
  const end = validateCoordinates(destination.lat, destination.lng);

  const params = {
    origin: `${start.lat},${start.lng}`,
    destination: `${end.lat},${end.lng}`,
    mode: 'driving',
    alternatives: false,
    steps: true,
    overview: 'full',
    route_preference: 'fastest',
    api_key: apiKey,
  };

  if (Array.isArray(waypoints) && waypoints.length > 0) {
    const validWaypoints = waypoints.map((wp) => validateCoordinates(wp.lat, wp.lng));
    params.waypoints = validWaypoints.map((wp) => `${wp.lat},${wp.lng}`).join('|');
  }

  try {
    const response = await axios.post(
      `${OLA_MAPS_BASE_URL}/routing/v1/directions`,
      null,
      { params, timeout: 12000 }
    );
    return normalizeRouteResponse(response.data);
  } catch (err) {
    if (err.statusCode) throw err;
    const status = err.response?.status || 502;
    console.error('Ola Maps Directions error:', {
      status,
      olaStatus: err.response?.data?.status,
      message: err.response?.data?.message || err.message,
      requestId: err.response?.headers?.['x-request-id'],
    });
    const messageMap = {
      400: 'Invalid coordinates or parameters for Ola Maps Directions API.',
      401: 'Ola Maps Directions authentication rejected (401).',
      403: 'Ola Maps Directions permission denied (403).',
      422: 'Unsupported or unroutable coordinates (422).',
      429: 'Ola Maps Directions API rate limit exceeded.',
    };
    const wrapped = new Error(messageMap[status] || `Ola Maps Directions API failed (${status}).`);
    wrapped.statusCode = status;
    throw wrapped;
  }
}

module.exports = {
  validateCoordinates,
  geocodePlace,
  autocompletePlaces,
  getPlaceDetails,
  generateRoute,
  normalizeRouteResponse,
  calculateRouteMetadata,
  decodePolyline,
};
