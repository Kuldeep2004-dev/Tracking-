// src/services/ai.service.js
export async function classifyZone(rssiVector) {
    // TODO: Integrate with ML microservice or local model
    return { zone: "Zone A", confidence: 0.87 };
}

export async function smartTaskAllocation(task, candidates) {
    // TODO: Implement ML logic for smart allocation
    // Example: pick nearest on-duty staff
    return candidates?.[0] || null;
}

export async function reverseGeocode({ lat, lng }) {
    return mapplsFetch("/advancedmaps/v1/rev_geocode", { params: { lat, lng } });
}

// Placeholder implementations for AI/ML features
// Future: Integrate with TensorFlow.js, Python microservice, or cloud AI services
// - Zone classification based on RSSI vectors
// - Smart task allocation based on staff location, skills, workload
// - Anomaly detection in staff movement patterns
// - Predictive analytics for task completion times
// - Natural language processing for task descriptions
// - Image recognition for site photos

export async function searchNearby({ lat, lng, keyword }) {
    return mapplsFetch("/places/nearby/json", { params: { lat, lng, keywords: keyword } });
}
export async function getDistance({ startLat, startLng, endLat, endLng }) {
    return mapplsFetch("/distance/v1", { params: { start: `${startLat},${startLng}`, end: `${endLat},${endLng}` } });
}   
export async function getRoute({ origin, destination, profile = "driving" }) {
    return mapplsFetch("/advancedmaps/v1/route", {
        params: {
            start: `${origin.lng},${origin.lat}`,
            end: `${destination.lng},${destination.lat}`,
            profile
        }
    });
}
export async function geofenceCheck({ staffId, lat, lng, geofenceExternalId }) {
    return mapplsFetch("/workmate/v1/geofence/check", {
        method: "POST",
        body: { staffId, location: { lat, lng }, geofenceId: geofenceExternalId }
    });
}
async function mapplsFetch(path, { method = "GET", params = null, body = null, headers = null } = {}) {


    const BASE = "https://apis.mappls.com"; // Replace with your actual base URL if different

    // Build query string from params object
    const buildQuery = (params) => {
        if (!params) return "";
        return (
            "?" +
            Object.entries(params)
                .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
                .join("&")
        );
    };

    // Prepare fetch options
    const options = {
        method,
        headers: {
            "Content-Type": "application/json",
            ...(headers || {})
        }
    };

    if (body) {
        options.body = JSON.stringify(body);
    }

    const token = await getToken();
    options.headers.Authorization = `Bearer ${token}`;

    const url = `${BASE}${path}${buildQuery(params)}`;

    const response = await fetch(url, options);
    if (!response.ok) {
        throw new Error(`Mappls API error: ${response.status} ${response.statusText}`);
    }
    return await response.json();
}