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
  if (!process.env.MONGODB_URI || !process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) {
    throw new Error('Configure MONGODB_URI, ADMIN_EMAIL e ADMIN_PASSWORD no arquivo .env.');
  }
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
  const email = process.env.ADMIN_EMAIL.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 12);
  const result = await User.findOneAndUpdate(
    { role: 'ADMIN' },
    { name: process.env.ADMIN_NAME || 'Administrador', email, passwordHash, role: 'ADMIN', active: true },
    { new: true }
  );
  if (!result) await User.create({ name: process.env.ADMIN_NAME || 'Administrador', email, passwordHash, role: 'ADMIN', active: true });
  console.log('Administrador redefinido com os dados do arquivo .env.');
  console.log(`E-mail: ${email}`);
  await mongoose.disconnect();
})().catch(async (error) => {
  console.error('Falha ao redefinir administrador:', error.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
