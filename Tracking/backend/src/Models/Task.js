/**
 * src/models/Task.js
 *
 * Mongoose model for tasks assigned to staff in FieldOps Manager.
 *
 * Fields:
 *  - title: short description (required, trimmed)
 *  - description: optional detailed text
 *  - assigneeId: ObjectId ref "Staff" (required)
 *  - status: enum (assigned, in-progress, done, cancelled)
 *  - priority: enum (low, medium, high)
 *  - dueDate: optional Date
 *  - location: optional { lat: Number, lng: Number }
 *  - meta: Mixed, optional for arbitrary metadata
 *  - timestamps: createdAt, updatedAt
 *
 * Indexes:
 *  - assigneeId
 *  - compound: { status: 1, assigneeId: 1 }
 *
 * Instance methods:
 *  - markComplete()
 *  - updateStatus(newStatus)
 *
 * Static methods:
 *  - findByAssignee(staffId)
 *  - findPending()
 *
 * Note: The referenced "Staff" model should exist (e.g., src/models/Staff.js or use User).
 */

import mongoose from 'mongoose';

const { Schema, model, Types } = mongoose;

/** Allowed enums */
const STATUS_ENUM = ['assigned', 'in-progress', 'done', 'cancelled'];
const PRIORITY_ENUM = ['low', 'medium', 'high'];

/**
 * Location sub-schema (simple lat/lng pair)
 */
const LocationSchema = new Schema(
  {
    lat: { type: Number, required: true },
    lng: { type: Number, required: true }
  },
  { _id: false }
);

/**
 * Task schema
 */
const TaskSchema = new Schema(
  {
    title: {
      type: String,
      required: [true, 'Task title is required'],
      trim: true
    },

    description: {
      type: String,
      trim: true,
      default: null
    },

    assigneeId: {
      type: Types.ObjectId,
      ref: 'Staff', // Adjust if your staff model uses a different name (e.g., 'User')
      required: [true, 'Assignee (staff) is required']
    },

    status: {
      type: String,
      enum: {
        values: STATUS_ENUM,
        message: 'Status `{VALUE}` is not valid'
      },
      default: 'assigned'
    },

    priority: {
      type: String,
      enum: {
        values: PRIORITY_ENUM,
        message: 'Priority `{VALUE}` is not valid'
      },
      default: 'medium'
    },

    dueDate: {
      type: Date,
      default: null
    },

    location: {
      type: LocationSchema,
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
        // tidy up the returned object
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
 * Indexes
 */
TaskSchema.index({ assigneeId: 1 });
TaskSchema.index({ status: 1, assigneeId: 1 });

/**
 * Instance Methods
 */

/**
 * Mark the task as complete (status -> "done") and save.
 * @returns {Promise<Document>} saved task document
 */
TaskSchema.methods.markComplete = async function () {
  this.status = 'done';
  return this.save();
};

/**
 * Update status after validating against allowed enum values.
 * @param {string} newStatus
 * @returns {Promise<Document>}
 */
TaskSchema.methods.updateStatus = async function (newStatus) {
  if (!newStatus || typeof newStatus !== 'string') {
    throw new Error('newStatus must be a non-empty string');
  }
  const normalized = String(newStatus).trim();
  if (!STATUS_ENUM.includes(normalized)) {
    throw new Error(`Invalid status "${normalized}". Allowed: ${STATUS_ENUM.join(', ')}`);
  }
  this.status = normalized;
  return this.save();
};

/**
 * Static Methods
 */

/**
 * Find tasks by assignee id.
 * @param {string|ObjectId} staffId
 * @param {Object} [opts] - optional query options (e.g., projection, sort)
 * @returns {Query}
 */
TaskSchema.statics.findByAssignee = function (staffId, opts = {}) {
  if (!staffId) throw new Error('staffId is required');
  const q = this.find({ assigneeId: staffId });
  if (opts.select) q.select(opts.select);
  if (opts.sort) q.sort(opts.sort);
  return q.exec();
};

/**
 * Find pending tasks (not "done" and not "cancelled").
 * @param {Object} [opts] - optional query options
 * @returns {Query}
 */
TaskSchema.statics.findPending = function (opts = {}) {
  const q = this.find({ status: { $nin: ['done', 'cancelled'] } });
  if (opts.assigneeId) q.where({ assigneeId: opts.assigneeId });
  if (opts.select) q.select(opts.select);
  if (opts.sort) q.sort(opts.sort);
  return q.exec();
};

/**
 * Export model
 */
const Task = model('Task', TaskSchema);

export default Task;
