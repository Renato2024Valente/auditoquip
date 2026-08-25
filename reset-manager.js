'use strict';

require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: String,
  email: { type: String, unique: true, lowercase: true },
  passwordHash: String,
  role: String,
  active: Boolean
}, { timestamps: true, versionKey: false });

const User = mongoose.model('User', userSchema);

(async () => {
  if (!process.env.MONGODB_URI) throw new Error('Configure MONGODB_URI no arquivo .env.');
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
  const email = (process.env.GESTOR_EMAIL || 'gestor@escola.local').trim().toLowerCase();
  const name = process.env.GESTOR_NAME || 'Gestor Escolar';
  const passwordHash = await bcrypt.hash(process.env.GESTOR_PASSWORD || 'Gestor@123', 12);
  const result = await User.findOneAndUpdate(
    { role: 'GESTOR' },
    { name, email, passwordHash, role: 'GESTOR', active: true },
    { new: true }
  );
  if (!result) await User.create({ name, email, passwordHash, role: 'GESTOR', active: true });
  console.log('Acesso do gestor redefinido com os dados do arquivo .env.');
  console.log(`E-mail: ${email}`);
  await mongoose.disconnect();
})().catch(async (error) => {
  console.error('Falha ao redefinir o gestor:', error.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
