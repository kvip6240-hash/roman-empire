/* Add / edit forms for every record type. Use: const forms = useForms(); forms.vehicle(existing?) */
import { useApp } from './context/AppContext.jsx';
import { get, post, put } from './lib/api.js';
import { today } from './lib/format.js';
import { suggestAmount, suggestCommission } from './lib/tripCalc.js';

const vehicleOpts = (vs) => vs.map((v) => [v.id, `${v.name} · ${v.plate}`]);
const withNone = (list, label) => [['', label], ...list.map((x) => [x.id, x.name])];

export function useForms() {
  const { openForm, meta, notify, settings } = useApp();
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

    async trip(t) {
      const [vehicles, drivers, careOfs] = await Promise.all([get('/vehicles'), get('/drivers'), get('/careofs')]);
      const rates = settings?.rates || {};
      const coOf = (id) => careOfs.find((c) => c.id === id);
      openForm({
        title: t ? `Edit trip ${t.tripNo}` : 'Add trip',
        success: t ? 'Trip updated' : 'Trip added',
        values: t
          ? { ...t, driverId: t.driverId || '', vehicleId: t.vehicleId || '', careOfId: t.careOfId || '', hours: t.hours ?? '' }
          : { date: today(), tripType: 'Full Day', extraHours: 0, expense: 0, paymentStatus: 'Pending', amount: suggestAmount({ tripType: 'Full Day' }, rates), commission: 0 },
        // an existing trip keeps its saved driver; amount/commission are kept only if they differ from the suggestion
        touched: t ? [
          'driverId',
          ...(Number(t.amount) !== suggestAmount(t, rates) ? ['amount'] : []),
          ...(Number(t.commission) !== suggestCommission(t.amount, coOf(t.careOfId)) ? ['commission'] : []),
        ] : [],
        fields: [
          { name: 'date', label: 'Date', type: 'date', required: true },
          { name: 'tripType', label: 'Trip type', type: 'select', options: m.tripTypes || [] },
          { name: 'hours', label: 'Hours booked', type: 'number', min: 0, step: '0.5', hidden: (v) => v.tripType !== 'Hourly' },
          { name: 'extraHours', label: 'Extra hours', type: 'number', min: 0, step: '0.5', hidden: (v) => v.tripType === 'Transfer' || v.tripType === 'Point to Point' },
          { name: 'driverId', label: 'Driver', type: 'select', required: true, options: withNone(drivers, '— No driver —') },
          { name: 'vehicleId', label: 'Vehicle', type: 'select', required: true, options: [['', '— No vehicle —'], ...vehicleOpts(vehicles)] },
          { name: 'guestName', label: 'Guest name', full: true },
          { name: 'pickup', label: 'Pickup' },
          { name: 'dropoff', label: 'Drop off' },
          { name: 'careOfId', label: 'Care Of (came through)', type: 'select', options: withNone(careOfs, '— Direct (no Care Of) —'), full: true },
          { name: 'amount', label: 'Amount', type: 'number', min: 0, step: '0.01', required: true, help: 'Filled from the rate card until you type your own.', reset: 'Use rate card' },
          { name: 'commission', label: 'Commission', type: 'number', min: 0, step: '0.01', hidden: (v) => !v.careOfId, help: 'Filled from the Care Of terms until you type your own.', reset: 'Use Care Of rate' },
          { name: 'expense', label: 'Trip expense', type: 'number', min: 0, step: '0.01' },
          { name: 'expenseDetails', label: 'Expense details' },
          { name: 'paymentStatus', label: 'Payment status', type: 'select', options: m.paymentStatus || ['Pending', 'Paid'] },
          { name: 'paidDate', label: 'Paid on', type: 'date', hidden: (v) => v.paymentStatus !== 'Paid' },
          { name: 'notes', label: 'Notes', type: 'textarea' },
        ],
        onChange: (name, vals, touched, how) => {
          const patch = {};
          if (name === 'vehicleId' && !touched.has('driverId')) {
            const v = vehicles.find((y) => y.id === vals.vehicleId);
            if (v && v.driverId) patch.driverId = v.driverId;
          }
          if (name === 'paymentStatus' && vals.paymentStatus === 'Paid' && !vals.paidDate) patch.paidDate = today();
          if (name === 'careOfId') touched.delete('commission');
          if (['tripType', 'hours', 'extraHours', 'careOfId', 'amount'].includes(name) || how === 'reset') {
            let amount = vals.amount;
            if ((name !== 'amount' || how) && !touched.has('amount')) { amount = suggestAmount(vals, rates); patch.amount = amount; }
            if ((name !== 'commission' || how) && !touched.has('commission')) patch.commission = suggestCommission(amount, coOf(vals.careOfId));
          }
          return patch;
        },
        onSave: save('/trips', t),
      });
    },

    careOf(c) {
      openForm({
        title: c ? 'Edit Care Of' : 'Add Care Of',
        success: c ? 'Care Of updated' : 'Care Of added',
        values: c || { commissionType: 'percent', commissionValue: 10 },
        fields: [
          { name: 'name', label: 'Name', required: true },
          { name: 'phone', label: 'Phone', type: 'tel' },
          { name: 'commissionType', label: 'Commission type', type: 'select', options: (m.commissionTypes || ['percent', 'fixed']).map((x) => [x, x === 'percent' ? 'Percent of amount' : x === 'fixed' ? 'Fixed per trip' : x]) },
          { name: 'commissionValue', label: 'Commission value', type: 'number', min: 0, step: '0.01', required: true, help: 'A percentage, or an amount per trip, depending on the type.' },
          { name: 'notes', label: 'Notes', type: 'textarea' },
        ],
        onSave: save('/careofs', c),
      });
    },

    async careOfPayout(py, careOfId) {
      const list = await get('/careofs');
      if (!list.length) { notify('Add a Care Of first'); return; }
      openForm({
        title: py ? 'Edit Care Of payment' : 'Pay Care Of',
        success: py ? 'Payment updated' : 'Payment recorded',
        values: py || { careOfId: careOfId || list[0].id, date: today(), method: 'Cash' },
        fields: [
          { name: 'careOfId', label: 'Care Of', type: 'select', options: list.map((p) => [p.id, p.name]), required: true },
          { name: 'date', label: 'Date', type: 'date', required: true },
          { name: 'amount', label: 'Amount paid', type: 'number', min: 0.01, step: '0.01', required: true },
          { name: 'method', label: 'Method', type: 'select', options: m.payMethods },
          { name: 'note', label: 'Note', type: 'textarea' },
        ],
        onSave: save('/careof-payouts', py),
      });
    },
  };
}
