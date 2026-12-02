import mongoose from 'mongoose';
import { makeSchema, dateField, refField, text, money, enumOf } from './base.js';
import { VEHICLE_TYPES, VEHICLE_STATUS, DRIVER_STATUS, EXPENSE_CATEGORIES, INCOME_TYPES, PAY_METHODS, PAID_BY, TRIP_TYPES, PAYMENT_STATUS, COMMISSION_TYPES } from './constants.js';

/* ---------- User (owner login) ---------- */
export const User = mongoose.model('User', makeSchema({
  name: text(100, true, 'Name'),
  email: { type: String, required: [true, 'Email is required'], unique: true, lowercase: true, trim: true, match: [/^\S+@\S+\.\S+$/, 'Email is not valid'] },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['owner'], default: 'owner' },
}, {}, ['passwordHash']));

/* ---------- Settings (single document) ---------- */
export const DEFAULT_SETTINGS = { company: 'Roman Empire', tagline: 'Fleet · Rentals', currency: 'AED' };
const rate = (label) => ({ type: Number, default: 0, min: [0, `${label} cannot be negative`] });
export const Settings = mongoose.model('Settings', makeSchema({
  key: { type: String, default: 'main', unique: true },
  company: text(80, true, 'Business name'),
  tagline: text(80, false, 'Tagline'),
  currency: text(4, false, 'Currency'),
  rates: {
    fullDay: rate('Full day rate'),
    halfDay: rate('Half day rate'),
    hourly: rate('Hourly rate'),
    transfer: rate('Transfer rate'),
    pointToPoint: rate('Point to point rate'),
    extraHour: rate('Extra hour rate'),
  },
}, {}, ['key']));

/* ---------- Partner ---------- */
export const Partner = mongoose.model('Partner', makeSchema({
  name: text(100, true, 'Name'),
  phone: text(30, true, 'Phone'),
  email: text(120, false, 'Email'),
  idNumber: text(60, false, 'ID number'),
  joinDate: dateField(false, 'Partner since'),
  address: text(300, false, 'Address'),
  notes: text(2000, false, 'Notes'),
}));

/* ---------- Driver ---------- */
export const Driver = mongoose.model('Driver', makeSchema({
  name: text(100, true, 'Name'),
  phone: text(30, true, 'Phone'),
  licenseNo: text(60, false, 'Licence number'),
  licenseExpiry: dateField(false, 'Licence expiry'),
  joinDate: dateField(false, 'Joined on'),
  status: enumOf(DRIVER_STATUS, 'Active', 'Status'),
  address: text(300, false, 'Address'),
  notes: text(2000, false, 'Notes'),
}));

/* ---------- Vehicle ---------- */
const vehicleSchema = makeSchema({
  name: text(120, true, 'Vehicle name'),
  plate: text(30, true, 'Number plate'),
  plateKey: { type: String, unique: true }, // normalised plate, used to block duplicates
  type: enumOf(VEHICLE_TYPES, 'Bike', 'Type'),
  year: { type: Number, default: null, min: [1950, 'Year looks wrong'], max: [2100, 'Year looks wrong'] },
  status: enumOf(VEHICLE_STATUS, 'Active', 'Status'),
  driverId: refField('Driver', false, 'Driver'),
  partnerId: refField('Partner', false, 'Partner'),
  partnerShare: { type: Number, default: 50, min: [0, 'Partner share must be 0–100'], max: [100, 'Partner share must be 0–100'] },
  purchaseDate: dateField(false, 'Purchase date'),
  notes: text(2000, false, 'Notes'),
}, {}, ['plateKey']);
vehicleSchema.pre('validate', function () {
  this.plateKey = String(this.plate || '').replace(/\s+/g, '').toUpperCase();
});
export const Vehicle = mongoose.model('Vehicle', vehicleSchema);

/* ---------- Income ---------- */
const incomeSchema = makeSchema({
  vehicleId: refField('Vehicle', true, 'Vehicle'),
  driverId: refField('Driver', false, 'Driver'),
  date: dateField(true, 'Date'),
  type: enumOf(INCOME_TYPES, 'Rent', 'Income type'),
  amount: money('Amount'),
  note: text(1000, false, 'Note'),
});
incomeSchema.index({ date: -1 });
incomeSchema.index({ vehicleId: 1, date: -1 });
export const Income = mongoose.model('Income', incomeSchema, 'income');

/* ---------- Expense ---------- */
const expenseSchema = makeSchema({
  vehicleId: refField('Vehicle', true, 'Vehicle'),
  date: dateField(true, 'Date'),
  category: enumOf(EXPENSE_CATEGORIES, 'Fuel', 'Category'),
  amount: money('Amount'),
  paidBy: enumOf(PAID_BY, 'Company', 'Paid by'),
  note: text(1000, false, 'Note'),
});
expenseSchema.index({ date: -1 });
expenseSchema.index({ vehicleId: 1, date: -1 });
export const Expense = mongoose.model('Expense', expenseSchema);

/* ---------- Payout (money paid to a partner) ---------- */
const payoutSchema = makeSchema({
  partnerId: refField('Partner', true, 'Partner'),
  date: dateField(true, 'Date'),
  amount: money('Amount'),
  method: enumOf(PAY_METHODS, 'Cash', 'Method'),
  note: text(1000, false, 'Note'),
});
payoutSchema.index({ partnerId: 1, date: -1 });
export const Payout = mongoose.model('Payout', payoutSchema);

/* ---------- Care Of (people a job came through; earn commission) ---------- */
const careOfSchema = makeSchema({
  name: text(100, true, 'Name'),
  phone: text(30, false, 'Phone'),
  notes: text(2000, false, 'Notes'),
  commissionType: enumOf(COMMISSION_TYPES, 'percent', 'Commission type'),
  commissionValue: { type: Number, default: 0, min: [0, 'Commission cannot be negative'], max: [1e12, 'Commission is too large'] },
});
careOfSchema.path('commissionValue').validate({
  validator(v) { return this.commissionType !== 'percent' || v <= 100; },
  message: 'Commission percent must be 0–100',
});
export const CareOf = mongoose.model('CareOf', careOfSchema, 'careof');

/* ---------- Care Of payout (commission paid out) ---------- */
const careOfPayoutSchema = makeSchema({
  careOfId: refField('CareOf', true, 'Care Of'),
  date: dateField(true, 'Date'),
  amount: money('Amount'),
  method: enumOf(PAY_METHODS, 'Cash', 'Method'),
  note: text(1000, false, 'Note'),
});
careOfPayoutSchema.index({ careOfId: 1, date: -1 });
export const CareOfPayout = mongoose.model('CareOfPayout', careOfPayoutSchema);

/* ---------- Trip ---------- */
const hoursField = (def, label) => ({ type: Number, default: def, min: [0, `${label} cannot be negative`], max: [1000, `${label} is too large`] });
const tripSchema = makeSchema({
  tripNo: { type: String, trim: true, unique: true, sparse: true },
  date: dateField(true, 'Date'),
  driverId: refField('Driver', true, 'Driver'),
  vehicleId: refField('Vehicle', true, 'Vehicle'),
  guestName: text(120, false, 'Guest name'),
  pickup: text(200, false, 'Pickup'),
  dropoff: text(200, false, 'Drop-off'),
  tripType: enumOf(TRIP_TYPES, 'Full Day', 'Trip type'),
  hours: hoursField(null, 'Hours'),
  extraHours: hoursField(0, 'Extra hours'),
  amount: { type: Number, required: [true, 'Amount is required'], min: [0, 'Amount cannot be negative'], max: [1e12, 'Amount is too large'] },
  expense: { type: Number, default: 0, min: [0, 'Expense cannot be negative'], max: [1e12, 'Expense is too large'] },
  expenseDetails: text(500, false, 'Expense details'),
  careOfId: refField('CareOf', false, 'Care Of'),
  commission: { type: Number, default: 0, min: [0, 'Commission cannot be negative'], max: [1e12, 'Commission is too large'] },
  paymentStatus: enumOf(PAYMENT_STATUS, 'Pending', 'Payment status'),
  paidDate: dateField(false, 'Paid date'),
  notes: text(2000, false, 'Notes'),
});
tripSchema.index({ date: -1 });
tripSchema.index({ driverId: 1, date: -1 });
tripSchema.index({ careOfId: 1 });
export const Trip = mongoose.model('Trip', tripSchema);
