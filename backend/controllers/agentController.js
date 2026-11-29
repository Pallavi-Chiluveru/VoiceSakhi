const AgentWorkflow = require('../models/AgentWorkflow');
const { generateBusinessAnswer } = require('../services/businessAnalysis');

exports.listWorkflows = async (req, res, next) => {
  try {
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
    const records = await AgentWorkflow.find({ owner: req.user.id }).sort({ startedAt: -1 }).limit(limit).lean();
    return res.json({ success: true, count: records.length, data: records });
  } catch (error) { return next(error); }
};

exports.businessAnalysisChat = async (req, res, next) => {
  try {
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    const language = ['en', 'hi', 'te'].includes(req.body?.language) ? req.body.language : 'en';
    if (!question || question.length > 1000) return res.status(400).json({ success: false, message: 'Enter a question of 1 to 1000 characters.' });
    const result = await generateBusinessAnswer({ ownerId: req.user.id, question, language });
    return res.json({ success: true, data: result });
  } catch (error) { return next(error); }
};
