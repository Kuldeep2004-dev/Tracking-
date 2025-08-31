// src/routes/mappls.routes.js
import { Router } from "express";
import { body, query } from "express-validator";
import auth from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { reverseGeocode, placeSearch, getRoute, geofenceCheck, mgisLayerSearch } from "../../backend/src/services/mappls.js";

const router = Router();

// Forward search
router.get(
  "/search",
  auth(), // manager/admin by default
  query("q").isString().notEmpty(),
  query("lat").optional().isFloat({ min: -90, max: 90 }),
  query("lng").optional().isFloat({ min: -180, max: 180 }),
  validate,
  async (req, res, next) => {
    try {
      const { q, lat, lng } = req.query;
      const data = await placeSearch({ q, lat, lng });
      res.json(data);
    } catch (e) { next(e); }
  }
);

// Reverse geocode
router.get(
  "/reverse",
  auth(),
  query("lat").isFloat({ min: -90, max: 90 }),
  query("lng").isFloat({ min: -180, max: 180 }),
  validate,
  async (req, res, next) => {
    try {
      const { lat, lng } = req.query;
      const data = await reverseGeocode({ lat: Number(lat), lng: Number(lng) });
      res.json(data);
    } catch (e) { next(e); }
  }
);

// Route
router.post(
  "/route",
  auth(),
  body("origin").isObject(),
  body("destination").isObject(),
  validate,
  async (req, res, next) => {
    try {
      const data = await getRoute(req.body);
      res.json(data);
    } catch (e) { next(e); }
  }
);

// Server-side geofence validation
router.post(
  "/geofence/check",
  auth(),
  body("staffId").isString().notEmpty(),
  body("lat").isFloat({ min: -90, max: 90 }),
  body("lng").isFloat({ min: -180, max: 180 }),
  body("geofenceExternalId").optional().isString(),
  validate,
  async (req, res, next) => {
    try {
      const data = await geofenceCheck(req.body);
      res.json(data);
    } catch (e) { next(e); }
  }
);

// mGIS layer query
router.get(
  "/mgis/layers/:layerId",
  auth(),
  query("bbox").isString().notEmpty(), // "minLng,minLat,maxLng,maxLat"
  validate,
  async (req, res, next) => {
    try {
      const data = await mgisLayerSearch({ layerId: req.params.layerId, bbox: req.query.bbox });
      res.json(data);
    } catch (e) { next(e); }
  }
);

export default router;
