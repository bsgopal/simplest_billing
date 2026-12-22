import mongoose from 'mongoose';

const idempotencyKeySchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, index: true },
  route: { type: String, required: true },
  statusCode: { type: Number, required: true },
  responseBody: { type: mongoose.Schema.Types.Mixed },
  createdAt: { type: Date, default: Date.now, expires: 86400 } // 24h TTL
});

export default mongoose.models.IdempotencyKey || mongoose.model('IdempotencyKey', idempotencyKeySchema);
