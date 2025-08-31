import React, { useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import loadMappls from './lib/mapplsLoader';

const DEFAULT_CENTER = [28.61, 77.23];

/**
 * Ensure we always return a { lat, lng } object or null.
 * Accepts [lat, lng] arrays or { lat, lng } objects.
 */
function ensureLatLng(coord) {
  if (!coord) return null;

  if (Array.isArray(coord) && coord.length >= 2) {
    return { lat: Number(coord[0]), lng: Number(coord[1]) };
  }

  if (
    typeof coord === 'object' &&
    coord !== null &&
    'lat' in coord &&
    'lng' in coord &&
    coord.lat !== undefined &&
    coord.lng !== undefined
  ) {
    return { lat: Number(coord.lat), lng: Number(coord.lng) };
  }

  return null;
}

/**
 * MapView Component
 *
 * Props:
 * - center: [lat, lng] or { lat, lng } — default [28.61, 77.23]
 * - zoom: number — default 5
 * - height, width: CSS size strings for container
 * - staffLocations: Array of { id, name, lat, lng, status }
 * - geofences: Array of { type: 'polygon'|'circle', vertices?: [], center?: {lat,lng}, radius?: number }
 * - onMarkerClick: function(staffObj)
 */
export default function MapView({
  center = DEFAULT_CENTER,
  zoom = 5,
  height = '500px',
  width = '100%',
  staffLocations = [],
  geofences = [],
  onMarkerClick
}) {
  const mapRef = useRef(null);
  const mapInstance = useRef(null);

  useEffect(() => {
    let mapplsMap;

    loadMappls()
      .then((mappls) => {
        const centerCoords = ensureLatLng(center) || ensureLatLng(DEFAULT_CENTER);

        if (!mapRef.current || !centerCoords) return;

        // Initialize map
        mapplsMap = new mappls.Map(mapRef.current, {
          center: centerCoords,
          zoom,
          zoomControl: true,
          fullscreenControl: true
        });
        mapInstance.current = mapplsMap;

        // Add staff markers
        staffLocations.forEach((staff) => {
          const pos = ensureLatLng([staff.lat, staff.lng]);
          if (!pos) return;

          const marker = new mappls.Marker({
            map: mapplsMap,
            position: pos,
            icon: getMarkerIcon(staff.status)
          });

          if (onMarkerClick) {
            marker.addListener('click', () => onMarkerClick(staff));
          }
        });

        // Add geofences
        geofences.forEach((gf) => {
          if (gf.type === 'polygon' && Array.isArray(gf.vertices)) {
            new mappls.Polygon({
              map: mapplsMap,
              paths: gf.vertices.map(ensureLatLng).filter(Boolean),
              strokeColor: '#1976d2',
              fillColor: '#1976d2',
              fillOpacity: 0.2
            });
          } else if (gf.type === 'circle' && gf.center && gf.radius) {
            const centerPos = ensureLatLng(gf.center);
            if (!centerPos) return;
            new mappls.Circle({
              map: mapplsMap,
              center: centerPos,
              radius: gf.radius,
              strokeColor: '#1976d2',
              fillColor: '#1976d2',
              fillOpacity: 0.2
            });
          }
        });
      })
      .catch((err) => {
        console.error('Error loading Mappls SDK:', err);
      });

    return () => {
      // Cleanup map instance on unmount
      if (mapInstance.current && typeof mapInstance.current.remove === 'function') {
        mapInstance.current.remove();
        mapInstance.current = null;
      }
    };
  }, [center, zoom, staffLocations, geofences, onMarkerClick]);

  const getMarkerIcon = (status) => {
    switch (status) {
      case 'active':
        return 'http://maps.google.com/mapfiles/ms/icons/green-dot.png';
      case 'sos':
        return 'http://maps.google.com/mapfiles/ms/icons/red-dot.png';
      default:
        return 'http://maps.google.com/mapfiles/ms/icons/yellow-dot.png';
    }
  };

  return <div ref={mapRef} style={{ height, width }} />;
}

MapView.propTypes = {
  center: PropTypes.oneOfType([
    PropTypes.arrayOf(PropTypes.number),
    PropTypes.shape({ lat: PropTypes.number, lng: PropTypes.number })
  ]),
  zoom: PropTypes.number,
  height: PropTypes.string,
  width: PropTypes.string,
  staffLocations: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.any,
      name: PropTypes.string,
      lat: PropTypes.number,
      lng: PropTypes.number,
      status: PropTypes.string
    })
  ),
  geofences: PropTypes.array,
  onMarkerClick: PropTypes.func
};
