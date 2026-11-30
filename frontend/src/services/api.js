import axios from 'axios';
import { normalizeApiBaseUrl } from './apiConfig.js';

const configuredApiUrl = import.meta.env.VITE_API_URL?.trim();
if (import.meta.env.PROD && !configuredApiUrl) {
  throw new Error('VITE_API_URL is required for production. Set it to the deployed backend API URL.');
}
const API_BASE_URL = normalizeApiBaseUrl(configuredApiUrl || (import.meta.env.PROD ? '/api' : 'http://localhost:5001/api'));

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 10000,
  withCredentials: true,
});

api.interceptors.response.use((response) => response, (error) => {
  const isProtectedRoute = window.location.pathname.match(/^\/(?:dashboard|choose-language|gemini-live)(?:\/|$)/);
  if (error?.response?.status === 401 && isProtectedRoute) window.dispatchEvent(new Event('voicesakhi-unauthorized'));
  return Promise.reject(error);
});
export async function register(payload) { return (await api.post('/auth/register', payload)).data; }
export async function login(payload) { return (await api.post('/auth/login', payload)).data; }
export async function logout() { return (await api.post('/auth/logout')).data; }
export async function getProfile() { return (await api.get('/auth/me')).data; }
export async function updateUserPreferences(preferences) { return (await api.patch('/auth/preferences', preferences)).data; }

function extractErrorMessage(error, fallback) {
  return (
    error?.response?.data?.message ||
    error?.message ||
    fallback ||
    'Something went wrong. Please try again.'
  );
}

// Transaction APIs
export async function createTransaction(payload, idempotencyKey) {
  try {
    const response = await api.post('/transactions', payload, idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : undefined);
    return response.data;
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Failed to save transaction.'));
  }
}

export async function getTransactions() {
  try {
    const response = await api.get('/transactions');
    return response.data;
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Failed to load transactions.'));
  }
}

export async function getTodayTransactions() {
  try {
    const response = await api.get('/transactions/today');
    return response.data;
  } catch (error) {
    throw new Error(extractErrorMessage(error, "Failed to load today's transactions."));
  }
}

export async function getDashboardSummary() {
  try {
    const response = await api.get('/transactions/summary');
    return response.data;
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Failed to load dashboard summary.'));
  }
}

export async function getSalesAnalytics(startDate, endDate) {
  try {
    const response = await api.get('/transactions/sales-analytics', { params: { startDate, endDate } });
    return response.data;
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Failed to load sales analytics.'));
  }
}

// Inventory APIs
export async function getProducts() {
  try { const response = await api.get('/products'); return response.data; }
  catch (error) { throw new Error(extractErrorMessage(error, 'Failed to load inventory.')); }
}
export async function getProductSummary() {
  try { const response = await api.get('/products/summary'); return response.data; }
  catch (error) { throw new Error(extractErrorMessage(error, 'Failed to load inventory summary.')); }
}
export async function createProduct(payload) {
  try { const response = await api.post('/products', payload); return response.data; }
  catch (error) { throw new Error(extractErrorMessage(error, 'Failed to add product.')); }
}
export async function updateProduct(id, payload) {
  try { const response = await api.put(`/products/${id}`, payload); return response.data; }
  catch (error) { throw new Error(extractErrorMessage(error, 'Failed to update product.')); }
}
export async function deleteProduct(id) {
  try { const response = await api.delete(`/products/${id}`); return response.data; }
  catch (error) { throw new Error(extractErrorMessage(error, 'Failed to delete product.')); }
}
export async function adjustProductStock(id, quantity, confirmed) {
  if (confirmed !== true) throw new Error('Confirm the stock adjustment before saving.');
  try { const response = await api.patch(`/products/${id}/stock`, { quantity, confirmed }); return response.data; }
  catch (error) { throw new Error(extractErrorMessage(error, 'Failed to adjust stock.')); }
}
export async function getProductByName(name) {
  try { const response = await api.get('/products/by-name', { params: { name } }); return response.data; }
  catch (error) { throw new Error(extractErrorMessage(error, 'Failed to find product.')); }
}

// Customer & Udhaar APIs
export async function getCustomers() {
  try {
    const response = await api.get('/customers');
    return response.data;
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Failed to load customers.'));
  }
}

export async function createCustomer(payload) {
  try {
    const response = await api.post('/customers', payload);
    return response.data;
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Failed to create customer.'));
  }
}

export async function getCustomerById(id) {
  try {
    const response = await api.get(`/customers/${id}`);
    return response.data;
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Failed to load customer details.'));
  }
}

export async function getCustomerTransactions(id) {
  try {
    const response = await api.get(`/customers/${id}/transactions`);
    return response.data;
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Failed to load customer transactions.'));
  }
}

export async function recordCustomerPayment(id, payload) {
  try {
    const response = await api.post(`/customers/${id}/payment`, payload);
    return response.data;
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Failed to record payment.'));
  }
}

export async function getPaymentSummary() {
  try {
    const response = await api.get('/payments/summary');
    return response.data;
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Failed to load payment summary.'));
  }
}

export async function getPaymentHistory() {
  try {
    const response = await api.get('/payments/history');
    return response.data;
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Failed to load payment history.'));
  }
}

export default api;
