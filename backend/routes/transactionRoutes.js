const express = require('express');
const {
  createTransaction,
  getAllTransactions,
  getTodayTransactions,
  getTransactionSummary,
  getSalesAnalytics,
} = require('../controllers/transactionController');

const router = express.Router();

router.post('/', createTransaction);
router.get('/', getAllTransactions);
router.get('/today', getTodayTransactions);
router.get('/sales-analytics', getSalesAnalytics);
router.get('/summary', getTransactionSummary);

module.exports = router;
