'use strict';

require('dotenv').config();
const path = require('path');
const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const required = ['MONGODB_URI', 'JWT_SECRET', 'ADMIN_EMAIL', 'ADMIN_PASSWORD'];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) {
  console.error(`Faltam variáveis no arquivo .env: ${missing.join(', ')}`);
  process.exit(1);
}
if (process.env.JWT_SECRET.length < 32) {
  console.error('JWT_SECRET precisa ter pelo menos 32 caracteres.');
  process.exit(1);
}

const app = express();
const port = Number(process.env.PORT || 3000);
const school = process.env.ESCOLA || 'EE Monsenhor Bicudo';
const schemaOptions = { timestamps: true, versionKey: false };
let databaseReady = false;

app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
app.use(express.json({ limit: '3mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['ADMIN', 'AUDITOR'], default: 'AUDITOR' },
  active: { type: Boolean, default: true }
}, schemaOptions);

const locationSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true, trim: true, maxlength: 100 },
  type: { type: String, enum: ['Sala', 'Laboratório', 'Outro'], default: 'Sala' },
  description: { type: String, trim: true, maxlength: 300, default: '' },
  active: { type: Boolean, default: true }
}, schemaOptions);

const equipmentGroupSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 40 },
  name: { type: String, required: true, trim: true, maxlength: 140 },
  category: { type: String, enum: ['Notebook', 'Desktop', 'Tablet', 'Monitor', 'Periférico', 'Outro'], default: 'Notebook' },
  brand: { type: String, trim: true, maxlength: 80, default: '' },
  model: { type: String, trim: true, maxlength: 100, default: '' },
  location: { type: mongoose.Schema.Types.ObjectId, ref: 'Location', required: true },
  container: { type: String, trim: true, maxlength: 120, default: '' },
  expectedQty: { type: Number, min: 0, max: 9999, default: 0 },
  responsible: { type: String, trim: true, maxlength: 120, default: '' },
  status: { type: String, enum: ['Ativo', 'Em manutenção', 'Baixado'], default: 'Ativo' },
  notes: { type: String, trim: true, maxlength: 1000, default: '' }
}, schemaOptions);

const countItemSchema = new mongoose.Schema({
  group: { type: mongoose.Schema.Types.ObjectId, ref: 'EquipmentGroup', required: true },
  code: String,
  name: String,
  category: String,
  locationName: String,
  container: String,
  expectedQty: { type: Number, min: 0, default: 0 },
  foundQty: { type: Number, min: 0, default: 0 },
  damagedQty: { type: Number, min: 0, default: 0 },
  maintenanceQty: { type: Number, min: 0, default: 0 },
  observation: { type: String, maxlength: 500, default: '' }
}, { _id: false });

const countSessionSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 160 },
  date: { type: Date, required: true, default: Date.now },
  location: { type: mongoose.Schema.Types.ObjectId, ref: 'Location', default: null },
  locationName: { type: String, default: 'Todas as áreas' },
  auditor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  auditorName: { type: String, required: true },
  status: { type: String, enum: ['EM_ANDAMENTO', 'CONCLUIDA'], default: 'EM_ANDAMENTO' },
  notes: { type: String, trim: true, maxlength: 1500, default: '' },
  items: { type: [countItemSchema], default: [] },
  totals: {
    expected: { type: Number, default: 0 },
    found: { type: Number, default: 0 },
    missing: { type: Number, default: 0 },
    extra: { type: Number, default: 0 },
    damaged: { type: Number, default: 0 },
    maintenance: { type: Number, default: 0 }
  }
}, schemaOptions);

const activitySchema = new mongoose.Schema({
  userName: { type: String, default: 'Sistema' },
  userEmail: { type: String, default: '' },
  action: { type: String, required: true },
  entity: { type: String, required: true },
  entityId: { type: String, default: '' },
  details: { type: String, maxlength: 700, default: '' },
  ip: { type: String, default: '' }
}, schemaOptions);

const User = mongoose.model('User', userSchema);
const Location = mongoose.model('Location', locationSchema);
const EquipmentGroup = mongoose.model('EquipmentGroup', equipmentGroupSchema);
const CountSession = mongoose.model('CountSession', countSessionSchema);
const Activity = mongoose.model('Activity', activitySchema);

const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
const text = (value, max = 500) => String(value ?? '').trim().slice(0, max);
const qty = (value) => Math.max(0, Math.min(9999, Number(value) || 0));

function auth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) throw new Error('token ausente');
    req.user = jwt.verify(header.slice(7), process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Sessão inválida ou expirada.' });
  }
}

function admin(req, res, next) {
  if (req.user.role !== 'ADMIN') return res.status(403).json({ error: 'Acesso restrito ao administrador.' });
  next();
}

async function registerActivity(req, action, entity, entityId, details = '') {
  try {
    await Activity.create({
      userName: req.user?.name || 'Sistema',
      userEmail: req.user?.email || '',
      action,
      entity,
      entityId: String(entityId || ''),
      details: text(details, 700),
      ip: req.ip
    });
  } catch (error) {
    console.error('Falha ao registrar histórico:', error.message);
  }
}

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Muitas tentativas. Aguarde alguns minutos.' }
});

function healthResponse(_req, res) {
  res.status(200).json({
    ok: true,
    server: 'online',
    database: databaseReady ? 'conectado' : 'conectando',
    school
  });
}

app.get('/health', healthResponse);
app.get('/api/health', healthResponse);

app.get('/api/config', (_req, res) => res.json({ school, version: '2.0.0' }));

app.post('/api/auth/login', loginLimiter, asyncRoute(async (req, res) => {
  const email = text(req.body.email, 160).toLowerCase();
  const user = await User.findOne({ email, active: true });
  if (!user || !(await bcrypt.compare(String(req.body.password || ''), user.passwordHash))) {
    return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
  }
  const payload = { id: user.id, name: user.name, email: user.email, role: user.role };
  const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '8h' });
  res.json({ token, user: payload });
}));

app.get('/api/auth/me', auth, (req, res) => res.json({ user: req.user }));

app.put('/api/auth/password', auth, asyncRoute(async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user || !(await bcrypt.compare(String(req.body.currentPassword || ''), user.passwordHash))) {
    return res.status(400).json({ error: 'Senha atual incorreta.' });
  }
  const nextPassword = String(req.body.newPassword || '');
  if (nextPassword.length < 8) return res.status(400).json({ error: 'A nova senha precisa ter pelo menos 8 caracteres.' });
  user.passwordHash = await bcrypt.hash(nextPassword, 12);
  await user.save();
  await registerActivity(req, 'ALTERAR', 'Senha', user.id, 'Senha do usuário alterada');
  res.json({ ok: true });
}));

app.get('/api/dashboard', auth, asyncRoute(async (_req, res) => {
  const [groups, locations, sessionCount, recent] = await Promise.all([
    EquipmentGroup.find().populate('location', 'name').lean(),
    Location.find({ active: true }).sort({ name: 1 }).lean(),
    CountSession.countDocuments(),
    CountSession.find().sort({ date: -1, createdAt: -1 }).limit(5).lean()
  ]);
  const expectedUnits = groups.reduce((sum, item) => sum + qty(item.expectedQty), 0);
  const activeGroups = groups.filter((item) => item.status === 'Ativo').length;
  const locationSummary = locations.map((location) => {
    const list = groups.filter((group) => String(group.location?._id || group.location) === String(location._id));
    return {
      id: location._id,
      name: location.name,
      groups: list.length,
      expected: list.reduce((sum, group) => sum + qty(group.expectedQty), 0)
    };
  });
  res.json({ groups: groups.length, expectedUnits, activeGroups, locations: locations.length, sessionCount, locationSummary, recent });
}));

app.get('/api/locations', auth, asyncRoute(async (_req, res) => {
  res.json(await Location.find({ active: true }).sort({ name: 1 }).lean());
}));

app.post('/api/locations', auth, admin, asyncRoute(async (req, res) => {
  const location = await Location.create({ name: text(req.body.name, 100), type: req.body.type, description: text(req.body.description, 300) });
  await registerActivity(req, 'CRIAR', 'Área', location.id, location.name);
  res.status(201).json(location);
}));

app.put('/api/locations/:id', auth, admin, asyncRoute(async (req, res) => {
  const location = await Location.findByIdAndUpdate(req.params.id, { name: text(req.body.name, 100), type: req.body.type, description: text(req.body.description, 300) }, { new: true, runValidators: true });
  if (!location) return res.status(404).json({ error: 'Área não encontrada.' });
  await registerActivity(req, 'EDITAR', 'Área', location.id, location.name);
  res.json(location);
}));

app.delete('/api/locations/:id', auth, admin, asyncRoute(async (req, res) => {
  const inUse = await EquipmentGroup.exists({ location: req.params.id });
  if (inUse) return res.status(409).json({ error: 'Esta área possui equipamentos cadastrados.' });
  const location = await Location.findByIdAndDelete(req.params.id);
  if (!location) return res.status(404).json({ error: 'Área não encontrada.' });
  await registerActivity(req, 'EXCLUIR', 'Área', location.id, location.name);
  res.status(204).end();
}));

app.get('/api/groups', auth, asyncRoute(async (req, res) => {
  const filter = {};
  if (req.query.location) filter.location = req.query.location;
  if (req.query.q) {
    const query = text(req.query.q, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = ['code', 'name', 'brand', 'model', 'container', 'responsible'].map((field) => ({ [field]: { $regex: query, $options: 'i' } }));
  }
  res.json(await EquipmentGroup.find(filter).populate('location', 'name type').sort({ code: 1 }).lean());
}));

app.post('/api/groups', auth, admin, asyncRoute(async (req, res) => {
  const group = await EquipmentGroup.create(normalizeGroup(req.body));
  await registerActivity(req, 'CRIAR', 'Grupo de equipamentos', group.id, `${group.code} - ${group.name}`);
  res.status(201).json(await group.populate('location', 'name type'));
}));

app.put('/api/groups/:id', auth, admin, asyncRoute(async (req, res) => {
  const group = await EquipmentGroup.findByIdAndUpdate(req.params.id, normalizeGroup(req.body), { new: true, runValidators: true }).populate('location', 'name type');
  if (!group) return res.status(404).json({ error: 'Grupo de equipamentos não encontrado.' });
  await registerActivity(req, 'EDITAR', 'Grupo de equipamentos', group.id, `${group.code} - ${group.name}`);
  res.json(group);
}));

app.delete('/api/groups/:id', auth, admin, asyncRoute(async (req, res) => {
  const group = await EquipmentGroup.findByIdAndDelete(req.params.id);
  if (!group) return res.status(404).json({ error: 'Grupo de equipamentos não encontrado.' });
  await registerActivity(req, 'EXCLUIR', 'Grupo de equipamentos', group.id, group.code);
  res.status(204).end();
}));

app.get('/api/counts', auth, asyncRoute(async (_req, res) => {
  res.json(await CountSession.find().sort({ date: -1, createdAt: -1 }).limit(300).lean());
}));

app.get('/api/counts/:id', auth, asyncRoute(async (req, res) => {
  const session = await CountSession.findById(req.params.id).lean();
  if (!session) return res.status(404).json({ error: 'Contagem não encontrada.' });
  res.json(session);
}));

app.post('/api/counts', auth, asyncRoute(async (req, res) => {
  const data = await normalizeCount(req.body, req.user);
  const session = await CountSession.create(data);
  await registerActivity(req, 'CRIAR', 'Contagem', session.id, `${session.title} - ${session.status}`);
  res.status(201).json(session);
}));

app.put('/api/counts/:id', auth, asyncRoute(async (req, res) => {
  const data = await normalizeCount(req.body, req.user);
  const session = await CountSession.findByIdAndUpdate(req.params.id, data, { new: true, runValidators: true });
  if (!session) return res.status(404).json({ error: 'Contagem não encontrada.' });
  await registerActivity(req, 'EDITAR', 'Contagem', session.id, `${session.title} - ${session.status}`);
  res.json(session);
}));

app.delete('/api/counts/:id', auth, admin, asyncRoute(async (req, res) => {
  const session = await CountSession.findByIdAndDelete(req.params.id);
  if (!session) return res.status(404).json({ error: 'Contagem não encontrada.' });
  await registerActivity(req, 'EXCLUIR', 'Contagem', session.id, session.title);
  res.status(204).end();
}));

app.get('/api/activities', auth, asyncRoute(async (_req, res) => {
  res.json(await Activity.find().sort({ createdAt: -1 }).limit(500).lean());
}));

app.get('/api/backup', auth, admin, asyncRoute(async (_req, res) => {
  const [locations, groups, counts, activities] = await Promise.all([
    Location.find().lean(), EquipmentGroup.find().lean(), CountSession.find().lean(), Activity.find().lean()
  ]);
  const backup = { application: 'AuditaEquip Bicudo', version: '2.0.0', generatedAt: new Date().toISOString(), school, locations, groups, counts, activities };
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="backup-auditaequip-${new Date().toISOString().slice(0, 10)}.json"`);
  res.send(JSON.stringify(backup, null, 2));
}));

function normalizeGroup(body) {
  return {
    code: text(body.code, 40).toUpperCase(),
    name: text(body.name, 140),
    category: body.category,
    brand: text(body.brand, 80),
    model: text(body.model, 100),
    location: body.location,
    container: text(body.container, 120),
    expectedQty: qty(body.expectedQty),
    responsible: text(body.responsible, 120),
    status: body.status,
    notes: text(body.notes, 1000)
  };
}

async function normalizeCount(body, currentUser) {
  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (!rawItems.length) throw Object.assign(new Error('Adicione pelo menos um item à contagem.'), { status: 400 });
  const ids = rawItems.map((item) => item.group).filter(Boolean);
  const groups = await EquipmentGroup.find({ _id: { $in: ids } }).populate('location', 'name').lean();
  const byId = new Map(groups.map((group) => [String(group._id), group]));
  const items = rawItems.map((item) => {
    const group = byId.get(String(item.group));
    if (!group) throw Object.assign(new Error('Um equipamento da contagem não foi encontrado.'), { status: 400 });
    return {
      group: group._id,
      code: group.code,
      name: group.name,
      category: group.category,
      locationName: group.location?.name || '',
      container: group.container,
      expectedQty: qty(group.expectedQty),
      foundQty: qty(item.foundQty),
      damagedQty: qty(item.damagedQty),
      maintenanceQty: qty(item.maintenanceQty),
      observation: text(item.observation, 500)
    };
  });
  const expected = items.reduce((sum, item) => sum + item.expectedQty, 0);
  const found = items.reduce((sum, item) => sum + item.foundQty, 0);
  const totals = {
    expected,
    found,
    missing: Math.max(0, expected - found),
    extra: Math.max(0, found - expected),
    damaged: items.reduce((sum, item) => sum + item.damagedQty, 0),
    maintenance: items.reduce((sum, item) => sum + item.maintenanceQty, 0)
  };
  let locationName = 'Todas as áreas';
  if (body.location) {
    const location = await Location.findById(body.location).lean();
    if (!location) throw Object.assign(new Error('Área não encontrada.'), { status: 400 });
    locationName = location.name;
  }
  return {
    title: text(body.title, 160),
    date: body.date ? new Date(body.date) : new Date(),
    location: body.location || null,
    locationName,
    auditor: currentUser.id,
    auditorName: currentUser.name,
    status: body.status === 'CONCLUIDA' ? 'CONCLUIDA' : 'EM_ANDAMENTO',
    notes: text(body.notes, 1500),
    items,
    totals
  };
}

app.use((req, res, next) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Rota não encontrada.' });
  if (req.method !== 'GET') return next();
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.use((error, _req, res, _next) => {
  console.error(error);
  if (error.code === 11000) return res.status(409).json({ error: 'Já existe um cadastro com esse código ou nome.' });
  if (error.name === 'ValidationError' || error.name === 'CastError') return res.status(400).json({ error: error.message });
  res.status(error.status || 500).json({ error: error.status ? error.message : 'Erro interno do servidor.' });
});

const seedLocations = [
  { name: 'INFO 01', type: 'Sala', description: 'Sala com Carrinho 01, Carrinho 02 e computadores desktop.' },
  { name: 'Laboratório', type: 'Laboratório', description: 'Laboratório com carrinho próprio de equipamentos.' },
  { name: 'Sala Maker', type: 'Sala', description: 'Sala Maker com carrinho de equipamentos.' },
  { name: 'Sala de Informática', type: 'Sala', description: 'Sala equipada com computadores desktop.' },
  { name: 'Sala de Leitura', type: 'Sala', description: 'Sala com Carrinho Positivo do Técnico.' }
];

const seedGroups = [
  { code: 'INF01-C01', name: 'Notebooks do Carrinho 01', category: 'Notebook', location: 'INFO 01', container: 'Carrinho 01' },
  { code: 'INF01-C02', name: 'Notebooks do Carrinho 02', category: 'Notebook', location: 'INFO 01', container: 'Carrinho 02' },
  { code: 'INF01-DESK', name: 'Computadores desktop da INFO 01', category: 'Desktop', location: 'INFO 01', container: 'Bancadas da sala' },
  { code: 'LAB-C01', name: 'Notebooks do carrinho do Laboratório', category: 'Notebook', location: 'Laboratório', container: 'Carrinho do Laboratório' },
  { code: 'MAKER-C01', name: 'Notebooks do carrinho da Sala Maker', category: 'Notebook', location: 'Sala Maker', container: 'Carrinho da Sala Maker' },
  { code: 'INFO-DESK', name: 'Computadores desktop da Sala de Informática', category: 'Desktop', location: 'Sala de Informática', container: 'Bancadas da sala' },
  { code: 'LEIT-POS', name: 'Notebooks Positivo do Técnico', category: 'Notebook', brand: 'Positivo', location: 'Sala de Leitura', container: 'Carrinho Positivo do Técnico', responsible: 'Técnico' }
];

async function seedDatabase() {
  const email = process.env.ADMIN_EMAIL.toLowerCase().trim();
  if (!(await User.exists({ email }))) {
    await User.create({ name: process.env.ADMIN_NAME || 'Administrador', email, passwordHash: await bcrypt.hash(process.env.ADMIN_PASSWORD, 12), role: 'ADMIN' });
    console.log(`Administrador inicial criado: ${email}`);
  }
  for (const item of seedLocations) await Location.updateOne({ name: item.name }, { $setOnInsert: item }, { upsert: true });
  const locations = await Location.find({ name: { $in: seedLocations.map((item) => item.name) } }).lean();
  const locationMap = new Map(locations.map((item) => [item.name, item._id]));
  for (const item of seedGroups) {
    const { location, ...rest } = item;
    await EquipmentGroup.updateOne({ code: item.code }, { $setOnInsert: { ...rest, location: locationMap.get(location), expectedQty: 0, status: 'Ativo' } }, { upsert: true });
  }
}

app.listen(port, '0.0.0.0', () => {
  console.log(`AuditaEquip disponível na porta ${port}`);
});

async function connectDatabase() {
  try {
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
    await seedDatabase();
    databaseReady = true;
    console.log(`Banco conectado: ${mongoose.connection.name}`);
  } catch (error) {
    databaseReady = false;
    console.error('Falha ao conectar ao MongoDB:', error.message);
    console.error('Nova tentativa em 10 segundos...');
    setTimeout(connectDatabase, 10000);
  }
}

mongoose.connection.on('disconnected', () => {
  databaseReady = false;
  console.error('MongoDB desconectado. Tentando reconectar...');
});

connectDatabase();
