const express = require('express');
const { getProducts, getProductSummary, createProduct, updateProduct, deleteProduct, adjustStock, getProductByName } = require('../controllers/productController');
const router = express.Router();

router.get('/summary', getProductSummary);
router.get('/by-name', getProductByName);
router.get('/', getProducts);
router.post('/', createProduct);
router.patch('/:id/stock', adjustStock);
router.put('/:id', updateProduct);
router.delete('/:id', deleteProduct);

module.exports = router;
