// Rebrand the ZI CAB copy at taxi.buytogetherindia.com to Appzeto. Only visible text changes.
// node rebrand.mjs files <dir...>   [--apply]   : web build / backend source
// node rebrand.mjs db                [--apply]   : config collections in the app's MongoDB
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs'
import { join, extname } from 'node:path'

const RULES = [
  [/Zicab Group Private Limited/g, 'BudgetAddaa E-Commerce Services Private Limited'],
  [/zicabofficial@gmail\.com/g, 'support@appzeto.com'],
  [/support@zicab\.in/g, 'support@appzeto.com'],
  [/https:\/\/zicab\.in/g, 'https://taxi.buytogetherindia.com'],
  [/(?<![\w@./-])zicab\.in(?![\w-])/g, 'taxi.buytogetherindia.com'],
  [/\/zicab-logo\.jpg/g, '/appzeto-logo.svg'],
  [/\bZI CAB\b/g, 'Appzeto'], [/\bZI ?Cab\b/g, 'Appzeto'], [/\bZi ?Cab\b/g, 'Appzeto'], [/\bZICAB\b/g, 'Appzeto'], [/\bZicab\b/g, 'Appzeto'],
  [/\bZ[Ii] Bus\b/g, 'Appzeto Bus'],
  [/\bZi (?=[A-Z][a-z])/g, 'Appzeto '], [/\bZI (?=[A-Z][a-z])/g, 'Appzeto '],
]
export const T = s => RULES.reduce((a, [re, to]) => a.replace(re, to), s)
const apply = process.argv.includes('--apply'), mode = process.argv[2]

if (mode === 'files') {
  const roots = process.argv.slice(3).filter(a => !a.startsWith('--'))
  const ok = new Set(['.js', '.mjs', '.cjs', '.jsx', '.css', '.html', '.json', '.txt', '.svg', '.webmanifest'])
  let files = 0, total = 0
  const walk = d => { for (const f of readdirSync(d)) { const p = join(d, f); if (f === 'node_modules' || f === 'uploads') continue; if (statSync(p).isDirectory()) walk(p); else if (ok.has(extname(f))) one(p) } }
  const one = p => {
    const s = readFileSync(p, 'utf8'), t = T(s)
    if (s === t) return
    let n = 0; for (const [re] of RULES) n += (s.match(re) || []).length
    files++; total += n
    console.log(`${n.toString().padStart(4)}  ${p}`)
    if (apply) writeFileSync(p, t)
  }
  for (const r of roots) statSync(r).isDirectory() ? walk(r) : one(r)
  console.log(`${apply ? 'Changed' : 'Would change'} ${total} places in ${files} files`)
}

if (mode === 'db') {
  const { default: mongoose } = await import(join(process.cwd(), 'node_modules/mongoose/index.js'))
  const { default: dotenv } = await import(join(process.cwd(), 'node_modules/dotenv/lib/main.js'))
  dotenv.config()
  await mongoose.connect(process.env.MONGODB_URI, { dbName: process.env.MONGODB_DB_NAME })
  const db = mongoose.connection.db
  const CONFIG = /setting|banner|module|landing|content|page|template|notification|faq|policy|vehicle|service|categor|promo|offer|plan|subscription|bus|^taxiadmins$/i
  const SKIP = /activit|ride(s)?$|wallet|transaction|ledger|otp|session|token|log/i
  let changed = 0
  for (const { name } of await db.listCollections().toArray()) {
    if (!CONFIG.test(name) || SKIP.test(name)) continue
    const col = db.collection(name)
    for await (const doc of col.find({})) {
      const set = {}
      const walk = (o, p) => {
        if (typeof o === 'string') { const t = T(o); if (t !== o) set[p] = t; return }
        if (Array.isArray(o)) o.forEach((v, i) => walk(v, `${p}.${i}`))
        else if (o && typeof o === 'object' && !(o instanceof Date) && !o._bsontype) for (const k in o) if (k !== '_id') walk(o[k], p ? `${p}.${k}` : k)
      }
      walk(doc, '')
      for (const [k, v] of Object.entries(set)) console.log(`${name} :: ${k.replace(/\.\d+/g, '[]')}  →  ${v.slice(0, 80)}`)
      if (Object.keys(set).length) { changed += Object.keys(set).length; if (apply) await col.updateOne({ _id: doc._id }, { $set: set }) }
    }
  }
  console.log(`${apply ? 'Changed' : 'Would change'} ${changed} fields`)
  await mongoose.disconnect()
}
