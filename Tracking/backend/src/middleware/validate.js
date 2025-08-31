import { Router } from "express";
import { body, query } from "express-validator";
import { validationResult } from "express-validator";
import auth from "../../src/middleware/auth.js";
import { config } from "../config.js";
import fetch from "node-fetch";
import { reverseGeocode, placeSearch, getRoute, geofenceCheck, mgisLayerSearch } from "../services/mappls.js";

const router = Router();

export function validate(req, res, next) {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }
    next();
}

// MGIS Layer search
router.get(
    "/mgis/layer",
    auth(),
    query("layerId").isString().notEmpty(),
    query("bbox").isString().notEmpty(),
    validate,
    async (req, res, next) => {
        try {
            const { layerId, bbox } = req.query;
            const data = await mgisLayerSearch({ layerId, bbox });
            res.json(data);
        } catch (e) { next(e); }
    }
);

// Reverse geocode
router.get(
    "/reverse",
    auth(),
    query("lat").isFloat({ min: -90, max: 90 }).withMessage("Latitude must be between -90 and 90"),
    query("lng").isFloat({ min: -180, max: 180 }).withMessage("Longitude must be between -180 and 180"),
    validate,
    async (req, res, next) => {
        try {
            const { lat, lng } = req.query;
            const data = await reverseGeocode({ lat: Number(lat), lng: Number(lng) });
            res.json(data);
        } catch (e) { next(e); }
    }
);

// Forward search
router.get(
    "/search",
    auth(),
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

// Geofence check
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
            const { staffId, lat, lng, geofenceExternalId } = req.body;
            const data = await geofenceCheck({ staffId, lat, lng, geofenceExternalId });
            res.json(data);
        } catch (e) { next(e); }
    }
);

export default router;
