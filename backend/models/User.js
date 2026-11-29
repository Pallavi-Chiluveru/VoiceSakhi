const mongoose = require('mongoose');
const userSchema = new mongoose.Schema({
  ownerName: { type: String, required: true, trim: true },
  shopName: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone: { type: String, required: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  preferredUiLanguage: { type: String, enum: ['en', 'te', 'hi'], default: null },
}, { timestamps: true, versionKey: false });
module.exports = mongoose.model('User', userSchema);
