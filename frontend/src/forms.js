/* Add / edit forms for every record type. Use: const forms = useForms(); forms.vehicle(existing?) */
import { useApp } from './context/AppContext.jsx';
import { get, post, put } from './lib/api.js';
import { today } from './lib/format.js';

const vehicleOpts = (vs) => vs.map((v) => [v.id, `${v.name} · ${v.plate}`]);
const withNone = (list, label) => [['', label], ...list.map((x) => [x.id, x.name])];

export function useForms() {
  const { openForm, meta, notify } = useApp();
  const m = meta || {};

  const save = (path, rec) => (body) => (rec ? put(`${path}/${rec.id}`, body) : post(path, body));

  return {
    async vehicle(v) {
      const [drivers, partners] = await Promise.all([get('/drivers'), get('/partners')]);
      openForm({
        title: v ? 'Edit vehicle' : 'Add vehicle',
        success: v ? 'Vehicle updated' : 'Vehicle added',
        values: v ? { ...v, driverId: v.driverId || '', partnerId: v.partnerId || '', year: v.year ?? '' } : { type: 'Bike', status: 'Active', partnerShare: 50, purchaseDate: today() },
        fields: [
          { name: 'name', label: 'Vehicle name / model', required: true, placeholder: 'e.g. Royal Enfield Classic 350' },
          { name: 'plate', label: 'Number plate', required: true, placeholder: 'e.g. TN 10 CD 5678' },
          { name: 'type', label: 'Type', type: 'select', options: m.vehicleTypes },
          { name: 'year', label: 'Model year', type: 'number', min: 1950, max: 2100, placeholder: '2024' },
          { name: 'status', label: 'Status', type: 'select', options: m.vehicleStatus },
          { name: 'driverId', label: 'Driver', type: 'select', options: withNone(drivers, '— No driver —') },
          { name: 'partnerId', label: 'Partner (co-owner)', type: 'select', options: withNone(partners, '— No partner (100% company) —'), help: 'Pick a partner if this vehicle is shared. Profit and loss is split with them.' },
          { name: 'partnerShare', label: 'Partner share %', type: 'number', min: 0, max: 100, step: 1, help: '50 = split equally.' },
          { name: 'purchaseDate', label: 'Added / purchase date', type: 'date' },
          { name: 'notes', label: 'Notes', type: 'textarea' },
        ],
        onSave: save('/vehicles', v),
      });
    },

    driver(d) {
      openForm({
        title: d ? 'Edit driver' : 'Add driver',
        success: d ? 'Driver updated' : 'Driver added',
        values: d || { status: 'Active', joinDate: today() },
        fields: [
          { name: 'name', label: 'Full name', required: true },
          { name: 'phone', label: 'Phone', type: 'tel', required: true },
          { name: 'licenseNo', label: 'Licence number' },
          { name: 'licenseExpiry', label: 'Licence expiry', type: 'date' },
          { name: 'joinDate', label: 'Joined on', type: 'date' },
          { name: 'status', label: 'Status', type: 'select', options: m.driverStatus },
          { name: 'address', label: 'Address', full: true },
          { name: 'notes', label: 'Notes', type: 'textarea' },
        ],
        onSave: save('/drivers', d),
      });
    },

    partner(p) {
      openForm({
        title: p ? 'Edit partner' : 'Add partner',
        success: p ? 'Partner updated' : 'Partner added',
        values: p || { joinDate: today() },
        fields: [
          { name: 'name', label: 'Full name', required: true },
          { name: 'phone', label: 'Phone', type: 'tel', required: true },
          { name: 'email', label: 'Email', type: 'email' },
          { name: 'idNumber', label: 'ID number (Aadhaar / PAN)' },
          { name: 'joinDate', label: 'Partner since', type: 'date' },
          { name: 'address', label: 'Address' },
          { name: 'notes', label: 'Notes', type: 'textarea' },
        ],
        onSave: save('/partners', p),
      });
    },

    async expense(e, preset) {
      const vehicles = await get('/vehicles');
      if (!vehicles.length) { notify('Add a vehicle first'); return; }
      openForm({
        title: e ? 'Edit expense' : 'Add expense',
        success: e ? 'Expense updated' : 'Expense added',
        values: e || { date: today(), category: 'Fuel', paidBy: 'Company', vehicleId: vehicles[0].id, ...(preset || {}) },
        fields: [
          { name: 'vehicleId', label: 'Vehicle', type: 'select', options: vehicleOpts(vehicles), required: true, full: true },
          { name: 'date', label: 'Date', type: 'date', required: true },
          { name: 'category', label: 'Category', type: 'select', options: m.expenseCategories },
          { name: 'amount', label: 'Amount', type: 'number', min: 0.01, step: '0.01', required: true },
          { name: 'paidBy', label: 'Paid by', type: 'select', options: [['Company', 'Company (me)'], ['Partner', 'Partner (from own pocket)']], help: 'Only matters for shared vehicles. A partner who paid gets it back in their balance.' },
          { name: 'note', label: 'Note', type: 'textarea' },
        ],
        onSave: save('/expenses', e),
      });
    },

    async income(x, preset) {
      const [vehicles, drivers] = await Promise.all([get('/vehicles'), get('/drivers')]);
      if (!vehicles.length) { notify('Add a vehicle first'); return; }
      const first = vehicles[0];
      openForm({
        title: x ? 'Edit income' : 'Add income',
        success: x ? 'Income updated' : 'Income added',
        values: x ? { ...x, driverId: x.driverId || '' } : { date: today(), type: 'Rent', vehicleId: first.id, driverId: first.driverId || '', ...(preset || {}) },
        fields: [
          { name: 'vehicleId', label: 'Vehicle', type: 'select', options: vehicleOpts(vehicles), required: true, full: true },
          { name: 'date', label: 'Date', type: 'date', required: true },
          { name: 'type', label: 'Income type', type: 'select', options: m.incomeTypes },
          { name: 'amount', label: 'Amount received', type: 'number', min: 0.01, step: '0.01', required: true },
          { name: 'driverId', label: 'Driver', type: 'select', options: withNone(drivers, '— No driver —') },
          { name: 'note', label: 'Note', type: 'textarea', placeholder: 'Customer, trip details…' },
        ],
        // picking a vehicle fills in its driver
        onChange: (name, vals) => {
          if (name !== 'vehicleId') return null;
          const v = vehicles.find((y) => y.id === vals.vehicleId);
          return { driverId: (v && v.driverId) || '' };
        },
        onSave: save('/income', x),
      });
    },

    async payout(py, partnerId) {
      const partners = await get('/partners');
      if (!partners.length) { notify('Add a partner first'); return; }
      openForm({
        title: py ? 'Edit partner payment' : 'Pay partner',
        success: py ? 'Payment updated' : 'Payment recorded',
        values: py || { partnerId: partnerId || partners[0].id, date: today(), method: 'Cash' },
        fields: [
          { name: 'partnerId', label: 'Partner', type: 'select', options: partners.map((p) => [p.id, p.name]), required: true },
          { name: 'date', label: 'Date', type: 'date', required: true },
          { name: 'amount', label: 'Amount paid', type: 'number', min: 0.01, step: '0.01', required: true },
          { name: 'method', label: 'Method', type: 'select', options: m.payMethods },
          { name: 'note', label: 'Note', type: 'textarea' },
        ],
        onSave: save('/payouts', py),
      });
    },
  };
}
