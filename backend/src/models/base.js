import mongoose from 'mongoose';
import { isValidDate } from '../utils/dates.js';

/** Schema with timestamps and JSON output that uses `id` instead of `_id`. */
export function makeSchema(definition, options = {}, hide = []) {
  const schema = new mongoose.Schema(definition, { timestamps: true, ...options });
  schema.set('toJSON', {
    versionKey: false,
    transform(_doc, ret) {
      ret.id = String(ret._id);
      delete ret._id;
      hide.forEach((k) => delete ret[k]);
      return ret;
    },
  });
  return schema;
}

export const dateField = (required = false, label = 'Date') => ({
  type: String,
  trim: true,
  default: required ? undefined : '',
  required: required ? [true, `${label} is required`] : false,
  validate: { validator: (v) => v === '' || isValidDate(v), message: `${label} must be a valid date (YYYY-MM-DD)` },
});

export const refField = (model, required = false, label = model) => ({
  type: mongoose.Schema.Types.ObjectId,
  ref: model,
  default: null,
  required: required ? [true, `${label} is required`] : false,
});

export const text = (max = 200, required = false, label = 'Field') => ({
  type: String,
  trim: true,
  default: '',
  maxlength: [max, `${label} is too long (max ${max} characters)`],
  required: required ? [true, `${label} is required`] : false,
});

export const money = (label = 'Amount') => ({
  type: Number,
  required: [true, `${label} is required`],
  min: [0.01, `${label} must be more than 0`],
  max: [1e12, `${label} is too large`],
});

export const enumOf = (values, def, label) => ({
  type: String,
  enum: { values, message: `${label} must be one of: ${values.join(', ')}` },
  default: def,
});
