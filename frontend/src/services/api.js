const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://healthy-bites-web.vercel.app/api';

// Fungsi helper untuk mengambil token dari localStorage
const getAuthHeader = () => {
  const token = localStorage.getItem('token');
  return token ? { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
};

// 1. AUTH API
export const loginUser = async (email, password) => {
  const res = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal login');
  return data;
};

export const registerUser = async (name, email, password, role) => {
  const res = await fetch(`${API_URL}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password, role })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal registrasi');
  return data;
};

export const getProfile = async () => {
  const res = await fetch(`${API_URL}/auth/me`, {
    headers: getAuthHeader()
  });
  if (!res.ok) throw new Error('Gagal memuat profil');
  return res.json();
};

// 2. RECIPES API
export const getRecipes = async (category = '') => {
  const url = category ? `${API_URL}/recipes?category=${category}` : `${API_URL}/recipes`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Gagal mengambil data resep');
  return res.json();
};

export const submitRecipe = async (recipeData) => {
  const res = await fetch(`${API_URL}/recipes`, {
    method: 'POST',
    headers: getAuthHeader(),
    body: JSON.stringify(recipeData)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal mengirim resep');
  return data;
};

// 3. ADMIN API
export const getPendingRecipes = async () => {
  const res = await fetch(`${API_URL}/admin/pending-recipes`, {
    headers: getAuthHeader()
  });
  if (!res.ok) throw new Error('Gagal mengambil resep pending');
  return res.json();
};

export const moderateRecipe = async (id, status, notes = '') => {
  const res = await fetch(`${API_URL}/admin/recipes/${id}/status`, {
    method: 'PATCH',
    headers: getAuthHeader(),
    body: JSON.stringify({ status, notes })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal memoderasi resep');
  return data;
};

// 4. COMMENTS API
export const getComments = async (recipeId) => {
  const res = await fetch(`${API_URL}/recipes/${recipeId}/comments`);
  if (!res.ok) throw new Error('Gagal memuat komentar');
  return res.json();
};

export const addComment = async (recipeId, content) => {
  const res = await fetch(`${API_URL}/recipes/${recipeId}/comments`, {
    method: 'POST',
    headers: getAuthHeader(),
    body: JSON.stringify({ content })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal mengirim komentar');
  return data;
};
