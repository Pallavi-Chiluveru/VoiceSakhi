const express = require('express');
const { listWorkflows, businessAnalysisChat } = require('../controllers/agentController');
const router = express.Router();
router.get('/workflows', listWorkflows);
router.post('/analysis/chat', businessAnalysisChat);
module.exports = router;
