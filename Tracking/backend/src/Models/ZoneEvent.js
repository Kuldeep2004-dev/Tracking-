/**
 * src/models/ZoneEvent.js
 *
 * Mongoose model for geofence/zone entry and exit events.
 *
 * Fields:
 *  - staffId: ObjectId ref "Staff" (required)
 *  - geofenceId: ObjectId ref "Geofence" (required)
 *  - eventType: enum ["enter","exit"] (required)
 *  - timestamp: Date (default: Date.now)
 *  - source: enum ["gps","wifi","sensor-fusion","mappls"] (default: "gps")
 *  - location: { lat, lng } optional (validated)
 *  - meta: Mixed optional
 *  - createdAt / updatedAt timestamps (auto)
 *
 * Indexes:
 *  - staffId
 *  - geofenceId
 *  - compound: { staffId, geofenceId, eventType, timestamp }
 *
 * Instance methods:
 *  - toGeoJSON()
 *
 * Static methods:
 *  - findRecentByStaff(staffId, limit)
 *  - findByGeofence(geofenceId, range)
 */

import mongoose from 'mongoose';

const { Schema, model, Types } = mongoose;

/** Allowed enums */
const EVENT_TYPES = ['enter', 'exit'];
const SOURCES = ['gps', 'wifi', 'sensor-fusion', 'mappls'];

/**
 * Location sub-schema (optional)
 */
const LocationSubSchema = new Schema(
  {
    lat: {
      type: Number,
      required: true,
      validate: {
        validator: (v) => Number.isFinite(v) && v >= -90 && v <= 90,
        message: (props) => `${props.value} is not a valid latitude (-90..90)`
      }
    },
    lng: {
      type: Number,
      required: true,
      validate: {
        validator: (v) => Number.isFinite(v) && v >= -180 && v <= 180,
        message: (props) => `${props.value} is not a valid longitude (-180..180)`
      }
    }
  },
  { _id: false }
);

const ZoneEventSchema = new Schema(
  {
    staffId: {
      type: Types.ObjectId,
      ref: 'Staff',
      required: [true, 'staffId is required'],
      index: true
    },

    geofenceId: {
      type: Types.ObjectId,
      ref: 'Geofence',
      required: [true, 'geofenceId is required'],
      index: true
    },

    eventType: {
      type: String,
      enum: {
        values: EVENT_TYPES,
        message: 'eventType `{VALUE}` is not valid'
      },
      required: [true, 'eventType is required']
    },

    timestamp: {
      type: Date,
      default: () => new Date(),
      required: true
    },

    source: {
      type: String,
      enum: {
        values: SOURCES,
        message: 'source `{VALUE}` is not valid'
      },
      default: 'gps'
    },

    location: {
      type: LocationSubSchema,
      default: null
    },

    meta: {
      type: Schema.Types.Mixed,
      default: null
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) {
        ret.id = ret._id;
        delete ret._id;
        delete ret.__v;
        return ret;
      }
    },
    toObject: {
      transform(doc, ret) {
        ret.id = ret._id;
        delete ret._id;
        delete ret.__v;
        return ret;
      }
    }
  }
);

/**
 * Compound index to support analytics queries by staff/geofence/event/time
 */
ZoneEventSchema.index(
  { staffId: 1, geofenceId: 1, eventType: 1, timestamp: -1 },
  { name: 'analytics_idx' }
);

/**
 * Instance Methods
 */

/**
 * Convert the event's location to a GeoJSON Point.
 * Returns null if no valid location present.
 * @returns {{ type: 'Point', coordinates: [number, number] }|null}
 */
ZoneEventSchema.methods.toGeoJSON = function () {
  if (this.location && Number.isFinite(this.location.lat) && Number.isFinite(this.location.lng)) {
    return {
      type: 'Point',
      coordinates: [Number(this.location.lng), Number(this.location.lat)]
    };
  }
  return null;
};

/**
 * Static Methods
 */

/**
 * Get the most recent N zone events for a staff member.
 * @param {string|ObjectId} staffId
 * @param {number} [limit=10]
 * @returns {Promise<Array<Document>>}
 */
ZoneEventSchema.statics.findRecentByStaff = function (staffId, limit = 10) {
  if (!staffId) throw new Error('staffId is required');
  return this.find({ staffId: staffId })
    .sort({ timestamp: -1 })
    .limit(Number(limit))
    .exec();
};

/**
 * Find events for a geofence within an optional date range and optional eventType filter.
 * Range can be an object: { startDate?: Date, endDate?: Date, eventType?: 'enter'|'exit', limit?, sort? }
 *
 * @param {string|ObjectId} geofenceId
 * @param {Object} [range]
 * @param {Date} [range.startDate]
 * @param {Date} [range.endDate]
 * @param {string} [range.eventType]
 * @param {number} [range.limit]
 * @param {Object} [range.sort] - mongoose sort object, default { timestamp: -1 }
 * @returns {Promise<Array<Document>>}
 */
ZoneEventSchema.statics.findByGeofence = function (geofenceId, range = {}) {
  if (!geofenceId) throw new Error('geofenceId is required');

  const q = { geofenceId: geofenceId };

  if (range.eventType) {
    if (!EVENT_TYPES.includes(range.eventType)) {
      throw new Error(`Invalid eventType "${range.eventType}". Allowed: ${EVENT_TYPES.join(', ')}`);
    }
    q.eventType = range.eventType;
  }

  if (range.startDate || range.endDate) {
    q.timestamp = {};
    if (range.startDate) q.timestamp.$gte = range.startDate;
    if (range.endDate) q.timestamp.$lte = range.endDate;
  }

  let query = this.find(q);

  if (range.sort) query = query.sort(range.sort);
  else query = query.sort({ timestamp: -1 });

  if (range.limit) query = query.limit(Number(range.limit));

  return query.exec();
};

/**
 * Export model
 */
const ZoneEvent = model('ZoneEvent', ZoneEventSchema);

export default ZoneEvent;