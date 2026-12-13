import http from 'k6/http';
import { BASE_URL } from '../config/env.js';
import { ENDPOINTS, observe, tagged } from '../utils/tags.js';

const jsonHeaders = { 'Content-Type': 'application/json' };

export function registerUser(user) {
  return observe(
    http.post(`${BASE_URL}/auth/register`, JSON.stringify(user), {
      headers: jsonHeaders,
      tags: tagged(ENDPOINTS.register),
    }),
    ENDPOINTS.register,
  );
}

export function login(email, password) {
  return observe(
    http.post(`${BASE_URL}/auth/login`, JSON.stringify({ email, password }), {
      headers: jsonHeaders,
      tags: tagged(ENDPOINTS.login),
    }),
    ENDPOINTS.login,
  );
}

export function getCurrentUser(token) {
  return observe(
    http.get(`${BASE_URL}/users/me`, {
      headers: { Authorization: `Bearer ${token}` },
      tags: tagged(ENDPOINTS.me),
    }),
    ENDPOINTS.me,
  );
}
