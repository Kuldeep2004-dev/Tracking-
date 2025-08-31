/**
 * src/models/Location.js
 *
 * Mongoose model for storing device location pings from staff.
 *
 * Fields:
 *  - staffId (ObjectId ref "Staff") - required
 *  - lat, lng - required, validated
 *  - accuracy, speed, heading - optional numeric metadata
 *  - source - enum of provider types
 *  - meta - Mixed for extra provider-specific data
 *  - location - GeoJSON Point (derived from lat/lng) for geospatial queries
 *
 * Indexes:
 *  - staffId (for quick lookups)
 *  - location 2dsphere (for radius searches)
 *
 * Instance methods:
 *  - toGeoJSON() -> { type: 'Point', coordinates: [lng, lat] }
 *
 * Static methods:
 *  - findRecentByStaff(staffId, limit)
 *  - findWithinRadius(center, radiusMeters, opts)
 *
 * Notes:
 *  - This model keeps lat/lng fields for convenience and also maintains a
 *    location GeoJSON point used for geospatial indexes/queries.
 *  - Pre-save middleware will populate the GeoJSON 'location' field from lat/lng.
 */

import mongoose from 'mongoose';

const { Schema, model, Types } = mongoose;

/** Allowed sources */
const SOURCE_ENUM = ['gps', 'wifi', 'cell', 'sensor-fusion'];

/**
 * Location Schema
 */
const LocationSchema = new Schema(
  {
    staffId: {
      type: Types.ObjectId,
      ref: 'Staff',
      required: [true, 'staffId is required'],
      index: true
    },

    lat: {
      type: Number,
      required: [true, 'Latitude is required'],
      validate: {
        validator: (v) => v >= -90 && v <= 90,
        message: (props) => `${props.value} is not a valid latitude (-90..90)`
      }
    },

    lng: {
      type: Number,
      required: [true, 'Longitude is required'],
      validate: {
        validator: (v) => v >= -180 && v <= 180,
        message: (props) => `${props.value} is not a valid longitude (-180..180)`
      }
    },

    accuracy: {
      type: Number,
      default: null // meters
    },

    speed: {
      type: Number,
      default: null // m/s
    },

    heading: {
      type: Number,
      default: null // degrees
    },

    source: {
      type: String,
      enum: {
        values: SOURCE_ENUM,
        message: 'Source `{VALUE}` is not valid'
      },
      default: 'gps'
    },

    meta: {
      type: Schema.Types.Mixed,
      default: null
    },

    /**
     * GeoJSON Point for geospatial queries. Auto-populated from lat/lng before save.
     * Stored as: { type: "Point", coordinates: [lng, lat] }
     */
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point'
      },
      coordinates: {
        type: [Number], // [lng, lat]
        default: [0, 0]
      }
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) {
        ret.id = ret._id;
        // keep lat/lng and location; remove __v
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
 * 2dsphere index on location for geospatial queries
 * Also ensure index on staffId exists (declared above)
 */
LocationSchema.index({ location: '2dsphere' });

/**
 * Pre-save hook to populate the GeoJSON location from lat/lng
 */
LocationSchema.pre('save', function (next) {
  try {
    // Ensure lat and lng are numbers
    const lat = Number(this.lat);
    const lng = Number(this.lng);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      this.location = {
        type: 'Point',
        coordinates: [lng, lat]
      };
    }
    return next();
  } catch (err) {
    return next(err);
  }
});

/**
 * Instance method: toGeoJSON
 * @returns {{ type: string, coordinates: [number, number] }}
 */
LocationSchema.methods.toGeoJSON = function () {
  return {
    type: 'Point',
    coordinates:
      this.location && Array.isArray(this.location.coordinates) && this.location.coordinates.length === 2
        ? this.location.coordinates
        : [Number(this.lng), Number(this.lat)]
  };
};

/**
 * Static method: findRecentByStaff
 * Returns the most recent `limit` pings for staffId (sorted newest first)
 *
 * @param {ObjectId|string} staffId
 * @param {number} [limit=10]
 * @returns {Promise<Array<Document>>}
 */
LocationSchema.statics.findRecentByStaff = function (staffId, limit = 10) {
  if (!staffId) {
    throw new Error('staffId is required');
  }
  const q = this.find({ staffId: staffId }).sort({ createdAt: -1 }).limit(Number(limit));
  return q.exec();
};

/**
 * Static method: findWithinRadius
 * Finds pings within radiusMeters of center { lat, lng }.
 *
 * @param {{ lat: number, lng: number }} center
 * @param {number} radiusMeters
 * @param {Object} [opts] - optional { limit, startDate, endDate, staffId }
 * @returns {Promise<Array<Document>>}
 */
LocationSchema.statics.findWithinRadius = function (center, radiusMeters, opts = {}) {
  if (!center || center.lat === undefined || center.lng === undefined) {
    throw new Error('center { lat, lng } is required');
  }
  if (!Number.isFinite(radiusMeters) || radiusMeters <= 0) {
    throw new Error('radiusMeters must be a positive number');
  }

  const geometry = {
    type: 'Point',
    coordinates: [Number(center.lng), Number(center.lat)]
  };

  const query = {
    location: {
      $nearSphere: {
        $geometry: geometry,
        $maxDistance: Number(radiusMeters) // meters
      }
    }
  };

  if (opts.staffId) query.staffId = opts.staffId;
  if (opts.startDate || opts.endDate) {
    query.createdAt = {};
    if (opts.startDate) query.createdAt.$gte = opts.startDate;
    if (opts.endDate) query.createdAt.$lte = opts.endDate;
  }

  let q = this.find(query);

  if (opts.select) q = q.select(opts.select);
  if (opts.limit) q = q.limit(Number(opts.limit));
  if (opts.sort) q = q.sort(opts.sort);
  return q.exec();
};

/**
 * Export model
 */
const Location = model('Location', LocationSchema);

export default Location;
