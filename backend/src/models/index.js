import mongoose from 'mongoose';
import { makeSchema, dateField, refField, text, money, enumOf } from './base.js';
import { VEHICLE_TYPES, VEHICLE_STATUS, DRIVER_STATUS, EXPENSE_CATEGORIES, INCOME_TYPES, PAY_METHODS, PAID_BY } from './constants.js';

/* ---------- User (owner login) ---------- */
export const User = mongoose.model('User', makeSchema({
  name: text(100, true, 'Name'),
  email: { type: String, required: [true, 'Email is required'], unique: true, lowercase: true, trim: true, match: [/^\S+@\S+\.\S+$/, 'Email is not valid'] },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['owner'], default: 'owner' },
}, {}, ['passwordHash']));

/* ---------- Settings (single document) ---------- */
export const DEFAULT_SETTINGS = { company: 'Roman Empire', tagline: 'Fleet · Rentals', currency: '₹' };
export const Settings = mongoose.model('Settings', makeSchema({
  key: { type: String, default: 'main', unique: true },
  company: text(80, true, 'Business name'),
  tagline: text(80, false, 'Tagline'),
  currency: text(4, false, 'Currency'),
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
