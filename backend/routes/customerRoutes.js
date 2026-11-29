const express = require('express');
const {
  getAllCustomers,
  createCustomer,
  getCustomerById,
  getCustomerTransactions,
  recordCustomerPayment,
} = require('../controllers/customerController');

const router = express.Router();

router.get('/', getAllCustomers);
router.post('/', createCustomer);
router.get('/:id', getCustomerById);
router.get('/:id/transactions', getCustomerTransactions);
router.post('/:id/payment', recordCustomerPayment);

module.exports = router;
