import axios from 'axios';

const OLA_BASE = 'https://api.olamaps.io';

function getBrowserKey() {
  const key = import.meta.env.VITE_OLA_MAPS_API_KEY?.trim();
  if (!key) {
    throw new Error('VITE_OLA_MAPS_API_KEY is not configured in frontend/.env.');
  }
  return key;
}

export function isInPollachiRegion(lat, lng) {
  return lat >= 10.3 && lat <= 10.95 && lng >= 76.7 && lng <= 77.3;
}

function decodePolyline(encoded) {
  if (!encoded || typeof encoded !== 'string') return [];
  let index = 0;
  const coordinates = [];
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let b;
    let shift = 0;
    let result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lat += (result & 1) !== 0 ? ~(result >> 1) : result >> 1;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lng += (result & 1) !== 0 ? ~(result >> 1) : result >> 1;

    coordinates.push([lng / 1e5, lat / 1e5]);
  }
  return coordinates;
}

function formatApiError(err, context) {
  const status = err.response?.status;
  if (status === 401) return `${context}: Authentication rejected (401). Check VITE_OLA_MAPS_API_KEY.`;
  if (status === 403) return `${context}: Permission denied (403). Enable Places & Routing APIs for this key.`;
  if (status === 400) return `${context}: Invalid coordinates or parameters (400).`;
  if (status === 422) return `${context}: Unsupported or unroutable locations (422).`;
  return `${context}: ${err.response?.data?.message || err.message || 'Network failure'}`;
}

export const olaClientService = {
  async autocomplete(query) {
    const apiKey = getBrowserKey();
    if (!query || !query.trim()) return [];
    try {
      const res = await axios.get(`${OLA_BASE}/places/v1/autocomplete`, {
        params: {
          input: query.trim(),
          location: '10.6589,77.0085',
          radius: 30000,
          api_key: apiKey,
        },
      });
      return (res.data?.predictions || []).map((p) => ({
        place_id: p.place_id,
        place_name: p.structured_formatting?.main_text || p.description,
        formatted_address: p.description,
      }));
    } catch (err) {
      throw new Error(formatApiError(err, 'Places Autocomplete'));
    }
  },

  async getPlaceDetails(placeId) {
    const apiKey = getBrowserKey();
    try {
      const res = await axios.get(`${OLA_BASE}/places/v1/details`, {
        params: { place_id: placeId, api_key: apiKey },
      });
      const result = res.data?.result;
      const loc = result?.geometry?.location;
      if (!loc) throw new Error('Place details returned no coordinates.');
      return {
        place_id: placeId,
        place_name: result.name || result.formatted_address,
        formatted_address: result.formatted_address || result.name,
        latitude: Number(loc.lat),
        longitude: Number(loc.lng),
        location_verified: true,
        verification_timestamp: new Date().toISOString(),
      };
    } catch (err) {
      if (err.message.includes('Place details returned no coordinates')) throw err;
      throw new Error(formatApiError(err, 'Place Details'));
    }
  },

  async generateDrivingRoute({ origin, destination, waypoints = [] }) {
    const apiKey = getBrowserKey();
    if (!isInPollachiRegion(origin.latitude, origin.longitude) || !isInPollachiRegion(destination.latitude, destination.longitude)) {
      throw new Error('Selected coordinates are outside the Pollachi region.');
    }

    const params = {
      origin: `${origin.latitude},${origin.longitude}`,
      destination: `${destination.latitude},${destination.longitude}`,
      mode: 'driving',
      alternatives: false,
      steps: true,
      overview: 'full',
      route_preference: 'fastest',
      api_key: apiKey,
    };

    if (waypoints.length > 0) {
      params.waypoints = waypoints.map((wp) => `${wp.latitude},${wp.longitude}`).join('|');
    }

    try {
      const res = await axios.post(`${OLA_BASE}/routing/v1/directions`, null, { params });
      const route = res.data?.routes?.[0];
      if (!route?.overview_polyline) {
        throw new Error('Directions API returned no route geometry.');
      }
      const coordinates = decodePolyline(route.overview_polyline);
      if (coordinates.length < 2) {
        throw new Error('Decoded route geometry has insufficient points.');
      }
      const leg = route.legs?.[0] || {};
      return {
        geometry: {
          type: 'LineString',
          coordinates,
        },
        distanceM: Math.round(Number(leg.distance || 0)),
        durationS: Math.round(Number(leg.duration || 0)),
      };
    } catch (err) {
      if (err.message.includes('Directions API returned') || err.message.includes('Decoded route')) {
        throw err;
      }
      throw new Error(formatApiError(err, 'Directions API'));
    }
  },
};
