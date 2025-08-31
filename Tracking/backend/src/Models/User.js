/**
 * src/models/User.js
 *
 * Mongoose model for application users (admin, manager, staff).
 * - Stores hashed passwords only (passwordHash)
 * - Provides password check helper and safe toJSON transform
 *
 * Usage:
 *   import User from '../models/User.js';
 *   const u = await User.findByEmail('a@b.com', { includePassword: true });
 *   const ok = await u.checkPassword('plaintext');
 */

import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const { Schema, model } = mongoose;

/**
 * Basic email regex for validation. Good for most cases but not exhaustive.
 * If you prefer stricter validation, consider using the "validator" package.
 */
const EMAIL_REGEX =
  /^(([^<>()\[\]\\.,;:\s@"]+(\.[^<>()\[\]\\.,;:\s@"]+)*)|(".+"))@(([^<>()[\]\.,;:\s@"]+\.)+[^<>()[\]\.,;:\s@"]{2,})$/i;

const SALT_ROUNDS = 10;

/**
 * User Schema
 * - passwordHash stored with select: false so it is not returned by default queries
 */
const UserSchema = new Schema(
  {
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      validate: {
        validator: (v) => EMAIL_REGEX.test(v),
        message: (props) => `${props.value} is not a valid email address`
      }
    },

    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true
    },

    role: {
      type: String,
      enum: ['admin', 'manager', 'staff'],
      default: 'staff'
    },

    // Store only the hashed password. Do not expose by default (select: false).
    passwordHash: {
      type: String,
      required: [true, 'Password hash is required'],
      select: false
    },

    phone: {
      type: String,
      default: null,
      trim: true
    },

    avatarUrl: {
      type: String,
      default: null,
      trim: true
    }
  },
  {
    timestamps: true,
    toJSON: {
      // Remove sensitive fields when converting to JSON (e.g., API responses)
      transform(doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      }
    },
    toObject: {
      transform(doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      }
    }
  }
);

// Create a unique index on email at the schema level (Mongo/Mongoose)
UserSchema.index({ email: 1 }, { unique: true });

/**
 * Virtual setter for "password"
 * Convenience: when setting user.password = 'plain', it will hash and store in passwordHash.
 * Note: this performs hashing synchronously in the setter. If you prefer async hashing,
 * set a pre-save hook instead.
 */
UserSchema.virtual('password').set(function (plaintext) {
  if (!plaintext) return;
  const hash = bcrypt.hashSync(String(plaintext), SALT_ROUNDS);
  this.passwordHash = hash;
});

/**
 * Instance method: checkPassword
 * Compare a plain password with the stored passwordHash using bcrypt.
 *
 * @param {string} candidatePassword - plaintext password to verify
 * @returns {Promise<boolean>}
 */
UserSchema.methods.checkPassword = async function (candidatePassword) {
  // If passwordHash was not selected on the document, try to fetch it
  if (!this.passwordHash) {
    // `this` may be a mongoose document without passwordHash (select:false).
    // Load the full doc explicitly.
    const fresh = await this.constructor.findById(this._id).select('+passwordHash').exec();
    if (!fresh || !fresh.passwordHash) {
      throw new Error('Password hash not available for this user.');
    }
    return bcrypt.compare(String(candidatePassword), fresh.passwordHash);
  }

  return bcrypt.compare(String(candidatePassword), this.passwordHash);
};

/**
 * Optional: instance method to set password (async)
 * Hash and set passwordHash (useful for controllers)
 *
 * @param {string} plaintext
 * @returns {Promise<void>}
 */
UserSchema.methods.setPassword = async function (plaintext) {
  this.passwordHash = await bcrypt.hash(String(plaintext), SALT_ROUNDS);
};

/**
 * Static method: findByEmail
 * Finds a user by email. By default does not include passwordHash unless includePassword=true.
 *
 * @param {string} email
 * @param {Object} [opts]
 * @param {boolean} [opts.includePassword=false] - whether to include passwordHash in the result
 * @returns {Promise<Document|null>}
 */
UserSchema.statics.findByEmail = function (email, opts = {}) {
  const q = this.findOne({ email: String(email).toLowerCase().trim() });
  if (opts.includePassword) q.select('+passwordHash');
  return q.exec();
};

/**
 * Ensure we never return the passwordHash in lean queries inadvertently:
 * Note: Mongoose's .lean() returns plain objects and bypasses toJSON transforms.
 * We cannot fully control third-party use of lean(), but marking passwordHash as select:false
 * reduces accidental leakage. Developers should explicitly select('+passwordHash') only when needed.
 */

/**
 * Export the model
 */
const User = model('User', UserSchema);

export default User;