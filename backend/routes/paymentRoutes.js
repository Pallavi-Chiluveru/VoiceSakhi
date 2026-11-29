const express = require('express');
const {
  getPaymentSummary,
  getPaymentHistory,
  recordPayment,
} = require('../controllers/paymentController');

const router = express.Router();

router.get('/summary', getPaymentSummary);
router.get('/history', getPaymentHistory);
router.post('/:customerId', recordPayment);

module.exports = router;
