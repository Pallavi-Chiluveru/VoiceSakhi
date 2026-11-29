const mongoose = require('mongoose');

const agentWorkflowSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  conversationId: { type: String, required: true, index: true },
  instruction: { type: String, trim: true, maxlength: 1000, default: '' },
  language: { type: String, enum: ['en', 'te', 'hi', 'mixed', 'unknown'], default: 'unknown' },
  intent: { type: String, trim: true, maxlength: 100, default: '' },
  status: { type: String, enum: ['Listening', 'Understanding', 'Validating', 'Waiting for confirmation', 'Waiting for approval', 'Executing', 'Completed', 'Failed', 'Cancelled'], default: 'Listening', index: true },
  events: [{ at: { type: Date, default: Date.now }, type: { type: String, required: true }, tool: String, input: mongoose.Schema.Types.Mixed, result: mongoose.Schema.Types.Mixed, message: String }],
  latencyMs: { type: Number, min: 0, default: null },
  startedAt: { type: Date, default: Date.now },
  finishedAt: { type: Date, default: null },
}, { timestamps: true });

agentWorkflowSchema.index({ owner: 1, startedAt: -1 });
module.exports = mongoose.model('AgentWorkflow', agentWorkflowSchema);
