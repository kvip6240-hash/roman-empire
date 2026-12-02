import { Router } from 'express';
import mongoose from 'mongoose';
import { badRequest, notFound } from './httpError.js';

export const isId = (v) => typeof v === 'string' && mongoose.isValidObjectId(v) && /^[a-f0-9]{24}$/i.test(v);

/** Read an optional ObjectId from the query string (400 if malformed). */
export function queryId(q, name) {
  const v = q[name];
  if (v == null || v === '') return undefined;
  if (!isId(String(v))) throw badRequest(`${name} is not valid`);
  return String(v);
}

export const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Builds list / get / create / update / delete routes for a model.
 *
 * fields    – the only body fields that may be written
 * refs      – { field: Model } references that must point to an existing record
 * numbers   – optional numeric fields where '' means "empty" (stored as null)
 * filter    – (query) => mongo filter for GET /
 * afterList – async (items, req) => items   (attach calculated values)
 * beforeDelete – async (doc) => void        (clean up related data)
 * extend    – (router) => void              (extra routes, registered before /:id)
 */
export function crudRouter({ model, fields, refs = {}, numbers = [], sort = { createdAt: -1 }, filter, afterList, afterGet, beforeDelete, extend, normalise, prepare }) {
  const router = Router();

  async function clean(body = {}) {
    if (typeof body !== 'object' || Array.isArray(body)) throw badRequest('Request body must be an object');
    const out = {};
    for (const f of fields) {
      if (!(f in body)) continue;
      let v = body[f];
      if (typeof v === 'string') v = v.trim();
      if (f in refs || numbers.includes(f)) v = v === '' || v === undefined ? null : v;
      out[f] = v;
    }
    const errors = {};
    for (const [f, Model] of Object.entries(refs)) {
      const v = out[f];
      if (v == null) continue;
      if (!isId(String(v))) { errors[f] = `${f} is not valid`; continue; }
      if (!(await Model.exists({ _id: v }))) errors[f] = `${Model.modelName} not found`;
    }
    if (Object.keys(errors).length) throw badRequest(Object.values(errors)[0], errors);
    if (normalise) normalise(out);
    return out;
  }

  async function load(id) {
    if (!isId(id)) throw notFound(`${model.modelName} not found`);
    const doc = await model.findById(id);
    if (!doc) throw notFound(`${model.modelName} not found`);
    return doc;
  }

  if (extend) extend(router, { load });

  router.get('/', async (req, res) => {
    const docs = await model.find(filter ? filter(req.query) : {}).sort(sort);
    let items = docs.map((d) => d.toJSON());
    if (afterList) items = await afterList(items, req);
    res.json(items);
  });

  router.get('/:id', async (req, res) => {
    let item = (await load(req.params.id)).toJSON();
    if (afterGet) item = await afterGet(item, req);
    res.json(item);
  });

  router.post('/', async (req, res) => {
    const out = await clean(req.body);
    if (prepare) await prepare(out, req, null);
    let doc;
    try {
      doc = await model.create(out);
    } catch (err) {
      // two creates raced for the same auto number: take the next one and retry once
      if (err?.code !== 11000 || !err.keyPattern?.tripNo || !prepare) throw err;
      await prepare(out, req, null);
      doc = await model.create(out);
    }
    res.status(201).json(doc.toJSON());
  });

  const update = async (req, res) => {
    const doc = await load(req.params.id);
    const out = await clean(req.body);
    if (prepare) await prepare(out, req, doc);
    doc.set(out);
    await doc.save();
    res.json(doc.toJSON());
  };
  router.put('/:id', update);
  router.patch('/:id', update);

  router.delete('/:id', async (req, res) => {
    const doc = await load(req.params.id);
    const extra = beforeDelete ? await beforeDelete(doc) : undefined;
    await doc.deleteOne();
    res.json({ ok: true, id: req.params.id, ...(extra || {}) });
  });

  return router;
}
