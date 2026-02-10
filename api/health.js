import { json } from './_lib/db.js';

export default async function handler(req, res) {
  return json(res, 200, { ok: true });
}
