'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { createClient } from '@supabase/supabase-js';

// Inisialisasi Supabase Client untuk Frontend Storage Upload
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://doynjcemlrktofjfxdpv.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_6lGRDTGixLro0zOzw62D1A_UI-aeREK';
const supabaseClient = createClient(supabaseUrl, supabaseAnonKey);

// Base API URL yang sudah langsung dipasang permanen ke backend Vercel kamu
const API_URL = 'https://healthy-bites-web.vercel.app/api';

export default function Home() {
  // State Utama Aplikasi
  const [activeTab, setActiveTab] = useState('home'); // 'home', 'favorites', 'profile', 'about', 'admin'
  const [recipes, setRecipes] = useState([]);
  const [savedRecipeIds, setSavedRecipeIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // State Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  // State Modal Detail Resep
  const [selectedRecipe, setSelectedRecipe] = useState(null);
  const [recipeDetailLoading, setRecipeDetailLoading] = useState(false);

  // State Komentar Resep
  const [comments, setComments] = useState([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [commentError, setCommentError] = useState('');
  const [commentSuccess, setCommentSuccess] = useState('');

  // State Auth & User
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isRegisterMode, setIsRegisterMode] = useState(false);

  // State Modal Tambah Resep & File Image
  const [isAddRecipeModalOpen, setIsAddRecipeModalOpen] = useState(false);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);

  // State Khusus Admin (Pending Recipes & Actions)
  const [pendingRecipes, setPendingRecipes] = useState([]);
  const [adminActionLoading, setAdminActionLoading] = useState(false);

  const [recipeForm, setRecipeForm] = useState({
    title: '',
    description: '',
    category: 'High Protein',
    calories: '',
    protein: '',
    carbs: '',
    fats: '',
    fiber: '',
    cooking_time: '',
    servings: '2',
    ingredients: '',
    instructions: ''
  });
  const [recipeSubmitError, setRecipeSubmitError] = useState('');
  const [recipeSubmitSuccess, setRecipeSubmitSuccess] = useState('');

  // Form Input Auth State
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSuccess, setAuthSuccess] = useState('');

  // Kategori Filter List
  const categories = ['All', 'High Protein', 'Low Carb', 'Vegetarian', 'Breakfast', 'Snack Sehat'];

  // 1. Fetch Resep Disetujui dari Backend
  const fetchRecipes = () => {
    setLoading(true);
    fetch(`${API_URL}/recipes`)
      .then(res => {
        if (!res.ok) throw new Error('Gagal mengambil data dari server backend');
        return res.json();
      })
      .then(data => {
        setRecipes(data);
        setLoading(false);
      })
      .catch(err => {
        setError(err.message);
        setLoading(false);
      });
  };

  // 2. Fetch Daftar Resep Pending Khusus Admin
  const fetchPendingRecipes = async (authToken) => {
    try {
      const res = await fetch(`${API_URL}/recipes/pending`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data)) {
        setPendingRecipes(data);
      }
    } catch (err) {
      console.error('Gagal mengambil data resep pending:', err);
    }
  };

  // 3. Fetch Daftar Favorit Pengguna
  const fetchSavedFavorites = (authToken) => {
    fetch(`${API_URL}/favorites/my-ids`, {
      headers: { 'Authorization': `Bearer ${authToken}` }
    })
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) {
          setSavedRecipeIds(data);
        }
      })
      .catch(err => console.error('Gagal memuat favorit:', err));
  };

  // 4. Cek Token & Ambil Profil saat pertama load
  useEffect(() => {
    const savedToken = localStorage.getItem('token');
    if (savedToken) {
      setToken(savedToken);
      fetch(`${API_URL}/auth/me`, {
        headers: { 'Authorization': `Bearer ${savedToken}` }
      })
        .then(res => res.json())
        .then(data => {
          if (data && data.id) {
            setUser(data);
            fetchSavedFavorites(savedToken);
            if (data.role === 'admin') fetchPendingRecipes(savedToken);
          } else {
            localStorage.removeItem('token');
            setToken(null);
          }
        })
        .catch(() => {
          localStorage.removeItem('token');
          setToken(null);
        });
    }
    fetchRecipes();
  }, []);

  // Fetch resep pending otomatis jika admin klik tab admin
  useEffect(() => {
    if (activeTab === 'admin' && token && user?.role === 'admin') {
      fetchPendingRecipes(token);
    }
  }, [activeTab, token, user]);

  // Handler Admin Approve / Decline Resep
  const handleRecipeStatusAction = async (recipeId, action) => {
    if (!confirm(`Apakah Anda yakin ingin melakukan ${action} pada resep ini?`)) return;

    setAdminActionLoading(true);
    try {
      const res = await fetch(`${API_URL}/recipes/${recipeId}/${action}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Gagal melakukan ${action}`);

      fetchPendingRecipes(token);
      fetchRecipes();
    } catch (err) {
      alert(err.message);
    } finally {
      setAdminActionLoading(false);
    }
  };

  // Filter Resep Berdasarkan Search Query, Tab, & Category
  const filteredRecipes = useMemo(() => {
    return recipes.filter(recipe => {
      const matchesSearch = recipe.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            recipe.description.toLowerCase().includes(searchQuery.toLowerCase());
      
      let matchesTabOrCategory = true;
      if (activeTab === 'favorites') {
        matchesTabOrCategory = savedRecipeIds.includes(recipe.id);
      } else if (selectedCategory !== 'All') {
        matchesTabOrCategory = recipe.category === selectedCategory;
      }

      return matchesSearch && matchesTabOrCategory;
    });
  }, [recipes, searchQuery, selectedCategory, activeTab, savedRecipeIds]);

  // Handle Buka Detail Resep
  const handleOpenRecipeDetail = async (recipeId) => {
    setRecipeDetailLoading(true);
    setComments([]);
    setCommentText('');
    setCommentError('');
    setCommentSuccess('');
    try {
      const res = await fetch(`${API_URL}/recipes/${recipeId}`);
      const data = await res.json();
      if (res.ok) {
        setSelectedRecipe(data);
        fetchRecipeComments(recipeId);
      }
    } catch (err) {
      console.error('Gagal memuat detail resep:', err);
    } finally {
      setRecipeDetailLoading(false);
    }
  };

  // Fetch Komentar Resep
  const fetchRecipeComments = async (recipeId) => {
    setCommentsLoading(true);
    try {
      const res = await fetch(`${API_URL}/recipes/${recipeId}/comments`);
      const data = await res.json();
      if (res.ok) {
        setComments(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Gagal memuat komentar:', err);
    } finally {
      setCommentsLoading(false);
    }
  };

  // Handle Tambah Komentar
  const handleAddCommentSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!token) {
      setIsLoginModalOpen(true);
      return;
    }
    const trimmed = commentText.trim();
    if (!trimmed) {
      setCommentError('Komentar tidak boleh kosong!');
      return;
    }
    setCommentSubmitting(true);
    setCommentError('');
    setCommentSuccess('');

    try {
      const res = await fetch(`${API_URL}/recipes/${selectedRecipe.id}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ content: trimmed })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mengirim komentar');
      }

      setCommentText('');
      setCommentSuccess('Komentar berhasil dikirim!');
      setTimeout(() => setCommentSuccess(''), 3000);

      const newComment = {
        id: data.comment?.id || Date.now(),
        content: trimmed,
        created_at: data.comment?.created_at || new Date().toISOString(),
        user_name: user?.name || 'Kamu'
      };
      setComments(prev => [newComment, ...prev]);
    } catch (err) {
      setCommentError(err.message || 'Terjadi kendala saat mengirim komentar');
    } finally {
      setCommentSubmitting(false);
    }
  };

  // IME-safe Enter Submit handler (menghindari submit prematur pada IME composition)
  const handleCommentKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (e.isComposing || e.keyCode === 229) {
        return;
      }
      if (commentText.trim() && !commentSubmitting) {
        handleAddCommentSubmit(e);
      }
    }
  };

  // Format tanggal komentar ramah pembaca
  const formatCommentDate = (dateString) => {
    if (!dateString) return '';
    try {
      const date = new Date(dateString);
      const now = new Date();
      const diffSec = Math.floor((now - date) / 1000);
      if (diffSec < 60) return 'Baru saja';
      const diffMin = Math.floor(diffSec / 60);
      if (diffMin < 60) return `${diffMin}m yang lalu`;
      const diffHour = Math.floor(diffMin / 60);
      if (diffHour < 24) return `${diffHour}j yang lalu`;
      const diffDay = Math.floor(diffHour / 24);
      if (diffDay < 7) return `${diffDay}h yang lalu`;
      return date.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      });
    } catch {
      return '';
    }
  };

  // Handle Toggle Bookmark
  const handleToggleFavorite = async (e, recipeId) => {
    e.stopPropagation();
    if (!token) {
      setIsLoginModalOpen(true);
      return;
    }

    const isAlreadySaved = savedRecipeIds.includes(recipeId);

    if (isAlreadySaved) {
      setSavedRecipeIds(prev => prev.filter(id => id !== recipeId));
    } else {
      setSavedRecipeIds(prev => [...prev, recipeId]);
    }

    try {
      if (isAlreadySaved) {
        await fetch(`${API_URL}/favorites/${recipeId}`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${token}` }
        });
      } else {
        await fetch(`${API_URL}/favorites`, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}` 
          },
          body: JSON.stringify({ recipe_id: recipeId })
        });
      }
    } catch (err) {
      console.error('Gagal update favorit:', err);
      fetchSavedFavorites(token);
    }
  };

  // Handle Login
  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');
    try {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailInput, password: passwordInput })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal login');

      localStorage.setItem('token', data.token);
      setToken(data.token);
      setUser(data.user);
      fetchSavedFavorites(data.token);
      if (data.user?.role === 'admin') fetchPendingRecipes(data.token);
      setIsLoginModalOpen(false);
      setEmailInput('');
      setPasswordInput('');
    } catch (err) {
      setAuthError(err.message);
    }
  };

  // Handle Register
  const handleRegister = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');
    try {
      const res = await fetch(`${API_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: nameInput, email: emailInput, password: passwordInput, role: 'user' })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal registrasi');

      setAuthSuccess('Registrasi berhasil! Silakan login.');
      setIsRegisterMode(false);
      setNameInput('');
      setPasswordInput('');
    } catch (err) {
      setAuthError(err.message);
    }
  };

  // Handle Logout
  const handleLogout = () => {
    localStorage.removeItem('token');
    setToken(null);
    setUser(null);
    setSavedRecipeIds([]);
    setPendingRecipes([]);
    setActiveTab('home');
  };

  // Handle File Image Selection & Preview
  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  // Handle Tambah Resep dengan Upload Gambar ke Supabase Storage
  const handleAddRecipeSubmit = async (e) => {
    e.preventDefault();
    setRecipeSubmitError('');
    setRecipeSubmitSuccess('');
    setUploadingImage(true);

    try {
      let finalImageUrl = '';

      if (imageFile) {
        const fileExt = imageFile.name.split('.').pop();
        const fileName = `${Date.now()}-${Math.random().toString(36).substring(2)}.${fileExt}`;
        const filePath = `public/${fileName}`;

        const { error: uploadError } = await supabaseClient.storage
          .from('recipe-images')
          .upload(filePath, imageFile);

        if (uploadError) throw new Error('Gagal mengunggah gambar ke storage: ' + uploadError.message);

        const { data: publicURLData } = supabaseClient.storage
          .from('recipe-images')
          .getPublicUrl(filePath);

        finalImageUrl = publicURLData.publicUrl;
      }

      const ingredientsArray = recipeForm.ingredients.split('\n').filter(i => i.trim() !== '');
      const instructionsArray = recipeForm.instructions.split('\n').filter(i => i.trim() !== '');

      const res = await fetch(`${API_URL}/recipes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          title: recipeForm.title,
          description: recipeForm.description,
          category: recipeForm.category,
          cooking_time: Number(recipeForm.cooking_time) || 15,
          servings: Number(recipeForm.servings) || 2,
          calories: Number(recipeForm.calories) || 0,
          protein: Number(recipeForm.protein) || 0,
          carbs: Number(recipeForm.carbs) || 0,
          fats: Number(recipeForm.fats) || 0,
          fiber: Number(recipeForm.fiber) || 0,
          ingredients: ingredientsArray,
          instructions: instructionsArray,
          image_url: finalImageUrl
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menambahkan resep');

      setRecipeSubmitSuccess(data.message || 'Resep berhasil ditambahkan & dikirim untuk ditinjau Admin!');
      setRecipeForm({
        title: '',
        description: '',
        category: 'High Protein',
        calories: '',
        protein: '',
        carbs: '',
        fats: '',
        fiber: '',
        cooking_time: '',
        servings: '2',
        ingredients: '',
        instructions: ''
      });
      setImageFile(null);
      setImagePreview('');
      fetchRecipes();
      if (user?.role === 'admin') fetchPendingRecipes(token);

      setTimeout(() => {
        setIsAddRecipeModalOpen(false);
        setRecipeSubmitSuccess('');
      }, 1500);
    } catch (err) {
      setRecipeSubmitError(err.message);
    } finally {
      setUploadingImage(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans selection:bg-emerald-500 selection:text-white">
      {/* NAVBAR */}
      <header className="bg-white/90 backdrop-blur-md border-b border-slate-200/80 sticky top-0 z-40 shadow-sm transition-all">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-4">
          
          {/* 1. Logo & Brand */}
          <div className="flex items-center space-x-3 cursor-pointer group shrink-0" onClick={() => { setActiveTab('home'); setSelectedCategory('All'); }}>
            <div className="w-11 h-11 bg-emerald-500/10 rounded-2xl flex items-center justify-center group-hover:scale-105 transition-transform">
              <img src="/logo.png" alt="HealthyBites Logo" className="w-8 h-8 object-contain" />
            </div>
            <span className="text-2xl font-black tracking-tight text-slate-900 hidden sm:inline">
              Healthy<span className="text-emerald-500">Bites</span>
            </span>
          </div>

          {/* 2. Navigation Links (Tengah) */}
          <nav className="hidden lg:flex items-center space-x-1 bg-slate-100/80 p-1.5 rounded-2xl border border-slate-200/60 shadow-inner">
            <button 
              onClick={() => { setActiveTab('home'); setSelectedCategory('All'); }} 
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${activeTab === 'home' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
            >
              🥗 Katalog
            </button>
            {user && (
              <button 
                onClick={() => setActiveTab('favorites')} 
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${activeTab === 'favorites' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
              >
                ❤️ Favorit ({savedRecipeIds.length})
              </button>
            )}
            <button 
              onClick={() => setActiveTab('about')} 
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${activeTab === 'about' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
            >
              ℹ️ Tentang Kami
            </button>
            {user && user.role === 'admin' && (
              <button 
                onClick={() => setActiveTab('admin')} 
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${activeTab === 'admin' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
              >
                ⚡ Admin ({pendingRecipes.length})
              </button>
            )}
          </nav>

          {/* 3. User Actions & Profile (Kanan) */}
          <div className="flex items-center space-x-2 sm:space-x-3 shrink-0">
            {user ? (
              <div className="flex items-center space-x-2 sm:space-x-3">
                <button
                  type="button"
                  onClick={() => setIsAddRecipeModalOpen(true)}
                  className="bg-emerald-500 hover:bg-emerald-600 text-white px-3.5 py-2 rounded-xl text-xs font-bold shadow-md shadow-emerald-500/20 transition-all cursor-pointer hover:scale-105 active:scale-95 flex items-center space-x-1 whitespace-nowrap"
                >
                  <span>+</span>
                  <span className="hidden sm:inline">Tambah Resep</span>
                </button>

                <div className="text-right hidden xl:block border-l border-slate-200 pl-3">
                  <p className="text-xs font-black text-slate-800 leading-tight">{user.name}</p>
                  <p className="text-[10px] text-emerald-600 capitalize font-bold tracking-wide">{user.role}</p>
                </div>

                <button
                  onClick={() => setActiveTab('profile')}
                  className={`px-3 py-2 rounded-xl text-xs font-bold transition-all border cursor-pointer whitespace-nowrap ${
                    activeTab === 'profile'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                      : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                  }`}
                >
                  👤 Profil
                </button>

                <button
                  onClick={handleLogout}
                  className="bg-rose-50 hover:bg-rose-100 text-rose-600 px-3 py-2 rounded-xl text-xs font-bold transition-colors border border-rose-200 cursor-pointer whitespace-nowrap"
                >
                  Logout
                </button>
              </div>
            ) : (
              <div className="flex items-center space-x-2">
                <button 
                  onClick={() => setActiveTab('about')} 
                  className="lg:hidden text-xs font-bold text-slate-600 px-3 py-2 bg-slate-100 rounded-xl"
                >
                  ℹ️ About
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsLoginModalOpen(true);
                    setIsRegisterMode(false);
                    setAuthError('');
                    setAuthSuccess('');
                  }}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-lg shadow-emerald-600/25 transition-all cursor-pointer hover:scale-105 active:scale-95 whitespace-nowrap"
                >
                  Masuk / Login
                </button>
              </div>
            )}
          </div>

        </div>

        {/* Sub-Navbar untuk Mobile */}
        <div className="lg:hidden flex items-center justify-around bg-slate-50 border-t border-slate-200/60 px-2 py-2 overflow-x-auto">
          <button 
            onClick={() => { setActiveTab('home'); setSelectedCategory('All'); }} 
            className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap ${activeTab === 'home' ? 'bg-emerald-600 text-white' : 'text-slate-600'}`}
          >
            🥗 Katalog
          </button>
          {user && (
            <button 
              onClick={() => setActiveTab('favorites')} 
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap ${activeTab === 'favorites' ? 'bg-emerald-600 text-white' : 'text-slate-600'}`}
            >
              ❤️ Favorit ({savedRecipeIds.length})
            </button>
          )}
          <button 
            onClick={() => setActiveTab('about')} 
            className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap ${activeTab === 'about' ? 'bg-emerald-600 text-white' : 'text-slate-600'}`}
          >
            ℹ️ Tentang
          </button>
          {user && user.role === 'admin' && (
            <button 
              onClick={() => setActiveTab('admin')} 
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap ${activeTab === 'admin' ? 'bg-emerald-600 text-white' : 'text-slate-600'}`}
            >
              ⚡ Admin ({pendingRecipes.length})
            </button>
          )}
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* TAB 1: HOME / KATALOG & FAVORIT */}
        {(activeTab === 'home' || activeTab === 'favorites') && (
          <div className="space-y-10">
            
            {/* HERO BANNER */}
            {activeTab === 'home' && (
              <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-900 text-white p-8 sm:p-12 shadow-2xl shadow-emerald-900/10">
                <div className="absolute -right-10 -bottom-10 w-96 h-96 bg-emerald-400/10 rounded-full blur-3xl pointer-events-none" />
                <div className="relative z-10 max-w-2xl space-y-4">
                  <span className="inline-flex items-center space-x-2 bg-emerald-400/20 backdrop-blur-md px-3.5 py-1.5 rounded-full text-xs font-bold tracking-wide text-emerald-200 border border-emerald-300/20">
                    ✨ Healthy Living Made Easy
                  </span>
                  <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-tight">
                    Nikmati Makanan Sehat Tanpa Kehilangan Rasa.
                  </h1>
                  <p className="text-emerald-100 text-base sm:text-lg font-medium leading-relaxed">
                    Temukan inspirasi resep bergizi tinggi, hitung kalori harianmu, dan simpan resep favoritmu ke koleksi pribadi.
                  </p>
                  <div className="pt-2 flex flex-wrap items-center gap-4 text-xs font-bold text-emerald-100">
                    <div className="flex items-center space-x-1.5 bg-white/10 px-3 py-1.5 rounded-lg border border-white/10">
                      <span>🔥</span> <span>Hitungan Kalori Presisi</span>
                    </div>
                    <div className="flex items-center space-x-1.5 bg-white/10 px-3 py-1.5 rounded-lg border border-white/10">
                      <span>⏱️</span> <span>Persiapan Kilat</span>
                    </div>
                    <div className="flex items-center space-x-1.5 bg-white/10 px-3 py-1.5 rounded-lg border border-white/10">
                      <span>❤️</span> <span>Bookmark Favorit</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* HEADER TAB FAVORIT */}
            {activeTab === 'favorites' && (
              <div className="bg-white rounded-3xl p-8 border border-slate-200 shadow-sm space-y-2">
                <h1 className="text-3xl font-black text-slate-900">❤️ Resep Favorit Saya</h1>
                <p className="text-slate-500 text-sm">Kumpulan resep pilihan yang telah kamu simpan untuk dimasak kemudian.</p>
              </div>
            )}

            {/* SEARCH & FILTER BAR */}
            <div className="space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="relative flex-1 max-w-lg">
                  <span className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400 text-lg">
                    🔍
                  </span>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari resep sehat, bahan, atau kalori..."
                    className="w-full pl-11 pr-4 py-3.5 rounded-2xl bg-white border border-slate-200 focus:outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 shadow-sm text-sm font-medium transition-all"
                  />
                  {searchQuery && (
                    <button 
                      onClick={() => setSearchQuery('')}
                      className="absolute inset-y-0 right-0 pr-4 flex items-center text-slate-400 hover:text-slate-600 text-sm font-bold"
                    >
                      ✕
                    </button>
                  )}
                </div>

                <div className="text-slate-500 text-xs font-bold tracking-wider uppercase text-right">
                  Menampilkan <span className="text-emerald-600 text-sm font-black">{filteredRecipes.length}</span> Resep
                </div>
              </div>

              {activeTab === 'home' && (
                <div className="flex items-center space-x-2 overflow-x-auto pb-2 scrollbar-none">
                  {categories.map(cat => (
                    <button
                      key={cat}
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                        selectedCategory === cat
                          ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20 scale-105'
                          : 'bg-white text-slate-600 border border-slate-200/80 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* RECIPES GRID */}
            {loading ? (
              <div className="text-center py-20 space-y-3">
                <div className="w-12 h-12 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="text-slate-500 font-bold text-sm">Memuat katalog resep lezat...</p>
              </div>
            ) : error ? (
              <div className="bg-rose-50 border border-rose-200 text-rose-700 p-6 rounded-2xl text-center space-y-2 shadow-sm">
                <p className="font-bold text-base">⚠️ {error}</p>
                <p className="text-xs text-rose-600">Pastikan server backend Node.js kamu aktif.</p>
              </div>
            ) : filteredRecipes.length === 0 ? (
              <div className="bg-white rounded-3xl border border-slate-200/80 p-12 text-center space-y-3 shadow-sm">
                <div className="text-4xl">🥗</div>
                <h3 className="text-lg font-bold text-slate-800">
                  {activeTab === 'favorites' ? 'Belum Ada Resep Favorit' : 'Tidak Ada Resep yang Cocok'}
                </h3>
                <p className="text-slate-500 text-sm max-w-sm mx-auto">
                  {activeTab === 'favorites'
                    ? 'Klik ikon hati pada card resep di katalog untuk menyimpannya ke daftar ini.'
                    : 'Coba ubah kata kunci pencarian atau ganti filter kategori kamu.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {filteredRecipes.map(recipe => {
                  const isSaved = savedRecipeIds.includes(recipe.id);
                  return (
                    <div 
                      key={recipe.id} 
                      onClick={() => handleOpenRecipeDetail(recipe.id)}
                      className="group bg-white rounded-3xl border border-slate-200/80 overflow-hidden shadow-sm hover:shadow-xl hover:border-emerald-500/30 transition-all duration-300 flex flex-col relative cursor-pointer"
                    >
                      <div className="relative h-52 overflow-hidden bg-emerald-50">
                        {recipe.image_url ? (
                          <img 
                            src={recipe.image_url} 
                            alt={recipe.title} 
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" 
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-emerald-600 font-bold text-sm bg-gradient-to-br from-emerald-50 to-teal-100/50">
                            <span className="text-3xl mb-1">🥗</span>
                            <span>HealthyBites Recipe</span>
                          </div>
                        )}
                        <span className="absolute top-4 left-4 bg-white/90 backdrop-blur-md text-emerald-700 text-xs font-black px-3 py-1 rounded-full shadow-sm border border-white/50">
                          {recipe.category}
                        </span>

                        <button
                          type="button"
                          onClick={(e) => handleToggleFavorite(e, recipe.id)}
                          className={`absolute top-4 right-4 w-10 h-10 rounded-full flex items-center justify-center backdrop-blur-md transition-all cursor-pointer hover:scale-110 active:scale-95 shadow-md ${
                            isSaved 
                              ? 'bg-rose-500 text-white' 
                              : 'bg-white/80 text-slate-400 hover:text-rose-500 hover:bg-white'
                          }`}
                          title={isSaved ? 'Hapus dari favorit' : 'Simpan ke favorit'}
                        >
                          <span className="text-base">{isSaved ? '❤️' : '🤍'}</span>
                        </button>
                      </div>

                      <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                        <div>
                          <h3 className="text-xl font-black text-slate-900 group-hover:text-emerald-600 transition-colors line-clamp-1 mb-2">
                            {recipe.title}
                          </h3>
                          <p className="text-slate-600 text-sm line-clamp-2 leading-relaxed">
                            {recipe.description}
                          </p>
                        </div>

                        <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 font-bold">
                          <div className="flex items-center space-x-1 bg-amber-50 text-amber-700 px-2.5 py-1 rounded-lg border border-amber-200/60">
                            <span>🔥</span>
                            <span>{recipe.calories || 0} kkal</span>
                          </div>
                          <div className="flex items-center space-x-1 bg-blue-50 text-blue-700 px-2.5 py-1 rounded-lg border border-blue-200/60">
                            <span>⏱️</span>
                            <span>{recipe.cooking_time || 15} Menit</span>
                          </div>
                          <div className="flex items-center space-x-1 text-slate-400">
                            <span>👤</span>
                            <span className="text-slate-600 truncate max-w-[80px]">{recipe.author_name || 'Admin'}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: TENTANG KAMI (ABOUT US) */}
        {activeTab === 'about' && (
          <div className="max-w-4xl mx-auto space-y-12 py-4">
            <div className="bg-white rounded-3xl border border-slate-200/80 p-8 sm:p-12 shadow-sm space-y-6">
              <div className="inline-flex items-center space-x-2 bg-emerald-50 text-emerald-700 px-3.5 py-1.5 rounded-full text-xs font-bold border border-emerald-200/60">
                <span>📖</span> <span>Tentang HealthyBites</span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
                Latar Belakang Pembuatan Platform
              </h1>
              <div className="space-y-4 text-slate-600 leading-relaxed text-base">
                <p>
                  <strong>HealthyBites</strong> berawal dari sebuah proyek kolaborasi akademik untuk menjawab tantangan gaya hidup sehat di era modern. Kami melihat bahwa kesadaran masyarakat terhadap pentingnya menjaga asupan nutrisi harian semakin meningkat, namun seringkali terkendala oleh minimnya informasi resep makanan sehat yang praktis, lezat, dan transparan dalam hal kandungan kalorinya.
                </p>
                <p>
                  Dibangun menggunakan teknologi web modern seperti <strong>Next.js</strong> di sisi antarmuka dan <strong>Node.js serta PostgreSQL (Supabase)</strong> di sisi server, HealthyBites hadir untuk memberikan pengalaman menjelajah kuliner sehat yang interaktif. Pengguna tidak hanya dapat menemukan berbagai resep kaya protein maupun rendah karbohidrat, tetapi juga dapat menyimpan resep favorit, menghitung kebutuhan gizi, serta berkontribusi membagikan kreasi resep sehat mereka sendiri.
                </p>
              </div>
            </div>

            <div className="space-y-6">
              <div className="text-center space-y-2">
                <h2 className="text-2xl sm:text-3xl font-black text-slate-900">👥 Tim Pengembang</h2>
                <p className="text-slate-500 text-sm">Kelompok kolaborasi mahasiswa Information Systems yang berdedikasi.</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {[
                  { name: 'Abu Rizal Ilham', role: 'Project Management & Fullstack', npm: 'Project Lead' },
                  { name: 'Ananda Rizki Ramadhan Firdaus', role: 'System Analyst & Consultant', npm: 'Project Member' },
                  { name: 'Dinar Azzahra Nuraini', role: 'Project Administrator', npm: 'Project Member' },
                  { name: 'Kayla Defianti Azelia', role: 'Assistant Project Management', npm: 'Project Chief Inspector' },
                  { name: 'Muhammad Shafwan Hannan', role: 'Public Relation', npm: 'Project Member' },
                  { name: 'Muhammad Farrel Al Ghifary', role: 'Feature Integration', npm: 'Project Member' }
                ].map((member, idx) => (
                  <div key={idx} className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between space-y-4">
                    <div className="flex items-center space-x-3">
                      <div className="w-12 h-12 bg-emerald-500/10 text-emerald-600 rounded-xl flex items-center justify-center font-black text-lg">
                        {member.name.charAt(0)}
                      </div>
                      <div>
                        <h3 className="font-bold text-slate-900 text-base leading-tight">{member.name}</h3>
                        <p className="text-xs text-emerald-600 font-semibold mt-0.5">{member.role}</p>
                      </div>
                    </div>
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400 font-medium">
                      <span>Peran</span>
                      <span className="font-bold text-slate-700">{member.npm}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: DASHBOARD ADMIN (APPROVAL SYSTEM) */}
        {activeTab === 'admin' && user && user.role === 'admin' && (
          <div className="space-y-8">
            <div>
              <h1 className="text-3xl font-black text-slate-900 tracking-tight">⚡ Dashboard Admin</h1>
              <p className="text-slate-600 mt-1">Kelola persetujuan resep masuk dari pengguna dan pantau statistik platform.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div className="bg-amber-50 p-6 rounded-3xl border border-amber-200/80 shadow-sm space-y-1">
                <span className="text-xs font-bold uppercase text-amber-700 tracking-wider">Resep Menunggu Persetujuan</span>
                <p className="text-3xl font-black text-amber-800">{pendingRecipes.length}</p>
              </div>
              <div className="bg-emerald-50 p-6 rounded-3xl border border-emerald-200/80 shadow-sm space-y-1">
                <span className="text-xs font-bold uppercase text-emerald-700 tracking-wider">Total Resep Dipublikasi</span>
                <p className="text-3xl font-black text-emerald-800">{recipes.length}</p>
              </div>
              <div className="bg-teal-50 p-6 rounded-3xl border border-teal-200/80 shadow-sm space-y-1">
                <span className="text-xs font-bold uppercase text-teal-700 tracking-wider">Status Akses</span>
                <p className="text-3xl font-black text-teal-800 capitalize">Administrator</p>
              </div>
            </div>

            <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 shadow-sm space-y-6">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-xl font-black text-slate-900">📥 Persetujuan Resep Baru</h2>
                  <p className="text-slate-500 text-xs mt-0.5">Tinjau resep yang dikirim pengguna sebelum ditayangkan ke publik.</p>
                </div>
                <span className="bg-amber-100 text-amber-800 text-xs font-bold px-3 py-1 rounded-full">
                  {pendingRecipes.length} Pending
                </span>
              </div>

              {pendingRecipes.length === 0 ? (
                <div className="py-12 text-center text-slate-400 space-y-2">
                  <span className="text-4xl">🎉</span>
                  <p className="font-bold text-slate-600 text-sm">Tidak ada resep yang menanti persetujuan.</p>
                  <p className="text-xs">Semua resep pengajuan pengguna telah selesai ditinjau.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {pendingRecipes.map(recipe => (
                    <div 
                      key={recipe.id}
                      className="bg-slate-50 rounded-2xl p-4 sm:p-5 border border-slate-200/80 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-slate-300 transition-colors"
                    >
                      <div className="flex items-start space-x-4">
                        <div className="w-20 h-20 rounded-xl overflow-hidden bg-slate-200 shrink-0 border border-slate-200">
                          {recipe.image_url ? (
                            <img src={recipe.image_url} alt={recipe.title} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-xl">🥗</div>
                          )}
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center space-x-2">
                            <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded">
                              {recipe.category}
                            </span>
                            <span className="text-xs text-slate-400">
                              Oleh: <strong className="text-slate-700">{recipe.author_name || 'User'}</strong>
                            </span>
                          </div>
                          <h3 className="font-bold text-slate-900 text-base">{recipe.title}</h3>
                          <p className="text-xs text-slate-600 line-clamp-1">{recipe.description}</p>
                          <div className="text-[11px] text-slate-500 font-medium flex items-center space-x-3 pt-1">
                            <span>🔥 {recipe.calories || 0} kkal</span>
                            <span>💪 Protein {recipe.protein || 0}g</span>
                            <span>⏱️ {recipe.cooking_time || 15} Mnt</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center space-x-2 pt-2 md:pt-0 border-t md:border-t-0 border-slate-200 justify-end">
                        <button
                          type="button"
                          disabled={adminActionLoading}
                          onClick={() => handleRecipeStatusAction(recipe.id, 'decline')}
                          className="bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
                        >
                          ❌ Tolak (Decline)
                        </button>
                        <button
                          type="button"
                          disabled={adminActionLoading}
                          onClick={() => handleRecipeStatusAction(recipe.id, 'approve')}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/20 px-5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
                        >
                          ✅ Setujui (Approve)
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: PROFIL PENGGUNA */}
        {activeTab === 'profile' && user && (
          <div className="max-w-xl mx-auto space-y-6 py-4">
            <div className="bg-white rounded-3xl border border-slate-200/80 p-8 shadow-sm space-y-6 text-center">
              <div className="w-24 h-24 bg-emerald-500/10 text-emerald-600 rounded-3xl mx-auto flex items-center justify-center font-black text-4xl border border-emerald-500/20 shadow-inner">
                {user.name?.charAt(0)}
              </div>
              <div>
                <h1 className="text-2xl font-black text-slate-900">{user.name}</h1>
                <p className="text-sm text-slate-500">{user.email}</p>
                <span className="inline-block mt-2 bg-emerald-100 text-emerald-800 text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">
                  {user.role}
                </span>
              </div>
              <div className="pt-6 border-t border-slate-100 flex items-center justify-around text-center">
                <div>
                  <p className="text-2xl font-black text-slate-900">{savedRecipeIds.length}</p>
                  <p className="text-xs text-slate-500 font-medium">Favorit Disimpan</p>
                </div>
                <div className="w-px h-8 bg-slate-200" />
                <div>
                  <p className="text-2xl font-black text-emerald-600">Aktif</p>
                  <p className="text-xs text-slate-500 font-medium">Status Akun</p>
                </div>
              </div>
            </div>
          </div>
        )}

      </main>

      {/* MODAL AUTH (LOGIN / REGISTER) */}
      {isLoginModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-8 shadow-2xl space-y-6 border border-slate-100 animate-in fade-in zoom-in duration-200">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-black text-slate-900">
                {isRegisterMode ? 'Buat Akun Baru' : 'Selamat Datang Kembali'}
              </h2>
              <button 
                onClick={() => setIsLoginModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:text-slate-800 flex items-center justify-center text-sm font-bold"
              >
                ✕
              </button>
            </div>

            {authError && (
              <div className="bg-rose-50 text-rose-700 text-xs p-3.5 rounded-xl border border-rose-200 font-semibold">
                ⚠️ {authError}
              </div>
            )}
            {authSuccess && (
              <div className="bg-emerald-50 text-emerald-700 text-xs p-3.5 rounded-xl border border-emerald-200 font-semibold">
                ✅ {authSuccess}
              </div>
            )}

            <form onSubmit={isRegisterMode ? handleRegister : handleLogin} className="space-y-4">
              {isRegisterMode && (
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Nama Lengkap</label>
                  <input
                    type="text"
                    required
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="Masukkan nama lengkap kamu"
                    className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:border-emerald-500 focus:bg-white text-sm"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Email Address</label>
                <input
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="nama@email.com"
                  className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:border-emerald-500 focus:bg-white text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Password</label>
                <input
                  type="password"
                  required
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:border-emerald-500 focus:bg-white text-sm"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-lg shadow-emerald-600/20 transition-all cursor-pointer text-sm mt-2"
              >
                {isRegisterMode ? 'Daftar Sekarang' : 'Masuk Sekarang'}
              </button>
            </form>

            <div className="text-center pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setIsRegisterMode(!isRegisterMode);
                  setAuthError('');
                  setAuthSuccess('');
                }}
                className="text-xs text-slate-600 hover:text-emerald-600 font-bold"
              >
                {isRegisterMode ? 'Sudah punya akun? Login' : 'Belum punya akun? Daftar gratis'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL TAMBAH RESEP */}
      {isAddRecipeModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl space-y-6 my-8 border border-slate-100">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-2xl font-black text-slate-900">🍳 Tambah Resep Sehat Baru</h2>
                <p className="text-slate-500 text-xs">Bagikan inspirasi kuliner bernutrisi milikmu.</p>
              </div>
              <button 
                onClick={() => setIsAddRecipeModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:text-slate-800 flex items-center justify-center text-sm font-bold"
              >
                ✕
              </button>
            </div>

            {recipeSubmitError && (
              <div className="bg-rose-50 text-rose-700 text-xs p-3.5 rounded-xl border border-rose-200 font-semibold">
                ⚠️ {recipeSubmitError}
              </div>
            )}
            {recipeSubmitSuccess && (
              <div className="bg-emerald-50 text-emerald-700 text-xs p-3.5 rounded-xl border border-emerald-200 font-semibold">
                ✅ {recipeSubmitSuccess}
              </div>
            )}

            <form onSubmit={handleAddRecipeSubmit} className="space-y-4 text-xs font-bold text-slate-700 uppercase tracking-wider">
              <div className="space-y-1">
                <label>Judul Resep</label>
                <input
                  type="text"
                  required
                  value={recipeForm.title}
                  onChange={(e) => setRecipeForm({ ...recipeForm, title: e.target.value })}
                  placeholder="Contoh: Salad Dada Ayam Panggang Avocado"
                  className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:border-emerald-500 focus:bg-white text-sm font-normal uppercase-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label>Kategori</label>
                  <select
                    value={recipeForm.category}
                    onChange={(e) => setRecipeForm({ ...recipeForm, category: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:border-emerald-500 focus:bg-white text-sm font-normal"
                  >
                    {categories.filter(c => c !== 'All').map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label>Waktu Masak (Menit)</label>
                  <input
                    type="number"
                    value={recipeForm.cooking_time}
                    onChange={(e) => setRecipeForm({ ...recipeForm, cooking_time: e.target.value })}
                    placeholder="25"
                    className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:border-emerald-500 focus:bg-white text-sm font-normal"
                  />
                </div>
              </div>

              {/* Upload Foto / Gambar */}
              <div className="space-y-2">
                <label>Foto Masakan (Dari Perangkat)</label>
                <div className="flex items-center space-x-4">
                  <label className="flex-1 border-2 border-dashed border-slate-300 hover:border-emerald-500 rounded-2xl p-4 text-center cursor-pointer transition-colors bg-slate-50 hover:bg-emerald-50/50">
                    <span className="text-2xl">📷</span>
                    <p className="text-xs font-bold text-slate-700 mt-1">Klik untuk pilih foto / ambil gambar</p>
                    <p className="text-[10px] text-slate-400 font-normal">PNG, JPG, WEBP (Maks. 5MB)</p>
                    <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
                  </label>

                  {imagePreview && (
                    <div className="w-24 h-24 rounded-2xl overflow-hidden border border-slate-200 shrink-0 relative group">
                      <img src={imagePreview} alt="Preview" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => { setImageFile(null); setImagePreview(''); }}
                        className="absolute inset-0 bg-slate-900/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-xs font-bold"
                      >
                        Hapus
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Nutrisi */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label>Kalori (kkal)</label>
                  <input
                    type="number"
                    value={recipeForm.calories}
                    onChange={(e) => setRecipeForm({ ...recipeForm, calories: e.target.value })}
                    placeholder="350"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-normal"
                  />
                </div>
                <div className="space-y-1">
                  <label>Protein (g)</label>
                  <input
                    type="number"
                    value={recipeForm.protein}
                    onChange={(e) => setRecipeForm({ ...recipeForm, protein: e.target.value })}
                    placeholder="30"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-normal"
                  />
                </div>
                <div className="space-y-1">
                  <label>Karbo (g)</label>
                  <input
                    type="number"
                    value={recipeForm.carbs}
                    onChange={(e) => setRecipeForm({ ...recipeForm, carbs: e.target.value })}
                    placeholder="15"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-normal"
                  />
                </div>
                <div className="space-y-1">
                  <label>Lemak (g)</label>
                  <input
                    type="number"
                    value={recipeForm.fats}
                    onChange={(e) => setRecipeForm({ ...recipeForm, fats: e.target.value })}
                    placeholder="10"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-normal"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label>Deskripsi Singkat</label>
                <textarea
                  rows="2"
                  value={recipeForm.description}
                  onChange={(e) => setRecipeForm({ ...recipeForm, description: e.target.value })}
                  placeholder="Gambarkan rasa dan keunikan menu resep ini..."
                  className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:border-emerald-500 focus:bg-white text-sm font-normal"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label>Bahan-Bahan (1 per baris)</label>
                  <textarea
                    rows="4"
                    value={recipeForm.ingredients}
                    onChange={(e) => setRecipeForm({ ...recipeForm, ingredients: e.target.value })}
                    placeholder="250g Dada Ayam&#10;1 buah Alpukat&#10;1 sdm Minyak Zaitun"
                    className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:border-emerald-500 focus:bg-white text-sm font-normal"
                  />
                </div>
                <div className="space-y-1">
                  <label>Langkah Pembuatan (1 per baris)</label>
                  <textarea
                    rows="4"
                    value={recipeForm.instructions}
                    onChange={(e) => setRecipeForm({ ...recipeForm, instructions: e.target.value })}
                    placeholder="1. Marinasi ayam dengan lada&#10;2. Panggang hingga matang&#10;3. Potong dadu alpukat"
                    className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:border-emerald-500 focus:bg-white text-sm font-normal"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={uploadingImage}
                className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-lg shadow-emerald-600/20 transition-all cursor-pointer text-sm mt-4 disabled:opacity-50"
              >
                {uploadingImage ? 'Mengunggah Gambar & Menyimpan...' : 'Kirim Resep'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DETAIL RESEP */}
      {selectedRecipe && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl space-y-6 my-8 border border-slate-100 relative max-h-[90vh] overflow-y-auto">
            <button 
              onClick={() => setSelectedRecipe(null)}
              className="absolute top-6 right-6 w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center text-sm font-bold z-10 cursor-pointer transition-colors"
            >
              ✕
            </button>

            {recipeDetailLoading ? (
              <div className="py-12 text-center text-slate-400">Memuat detail resep...</div>
            ) : (
              <div className="space-y-6">
                <div className="h-64 rounded-2xl overflow-hidden bg-emerald-50 border border-slate-200 relative">
                  {selectedRecipe.image_url ? (
                    <img src={selectedRecipe.image_url} alt={selectedRecipe.title} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-emerald-600 font-bold text-lg">🥗 HealthyBites</div>
                  )}
                  <span className="absolute top-4 left-4 bg-white/90 backdrop-blur-md text-emerald-700 text-xs font-black px-3 py-1 rounded-full shadow-sm">
                    {selectedRecipe.category}
                  </span>
                </div>

                <div>
                  <h2 className="text-2xl font-black text-slate-900">{selectedRecipe.title}</h2>
                  <p className="text-slate-600 text-sm mt-1 leading-relaxed">{selectedRecipe.description}</p>
                </div>

                {/* Macro Nutrisi */}
                <div className="grid grid-cols-4 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200/80 text-center">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400">Kalori</span>
                    <p className="text-base font-black text-amber-600">{selectedRecipe.calories || 0} kkal</p>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400">Protein</span>
                    <p className="text-base font-black text-emerald-600">{selectedRecipe.protein || 0}g</p>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400">Karbo</span>
                    <p className="text-base font-black text-blue-600">{selectedRecipe.carbs || 0}g</p>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400">Lemak</span>
                    <p className="text-base font-black text-rose-600">{selectedRecipe.fats || 0}g</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm mb-2">🥕 Bahan-Bahan:</h3>
                    <ul className="list-disc list-inside space-y-1 text-xs text-slate-600">
                      {Array.isArray(selectedRecipe.ingredients) ? selectedRecipe.ingredients.map((ing, i) => (
                        <li key={i}>{ing}</li>
                      )) : <li>{selectedRecipe.ingredients}</li>}
                    </ul>
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm mb-2">👩‍🍳 Langkah Pembuatan:</h3>
                    <ol className="list-decimal list-inside space-y-1 text-xs text-slate-600">
                      {Array.isArray(selectedRecipe.instructions) ? selectedRecipe.instructions.map((inst, i) => (
                        <li key={i}>{inst}</li>
                      )) : <li>{selectedRecipe.instructions}</li>}
                    </ol>
                  </div>
                </div>

                {/* BAGIAN KOMENTAR DAN DISKUSI RESEP */}
                <div className="pt-6 border-t border-slate-200/80 space-y-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2.5">
                      <span className="text-xl">💬</span>
                      <h3 className="font-black text-slate-900 text-base">Diskusi & Komentar</h3>
                      <span className="bg-emerald-100 text-emerald-800 text-xs font-black px-2.5 py-0.5 rounded-full">
                        {comments.length}
                      </span>
                    </div>
                    <span className="text-xs text-slate-400 font-medium hidden sm:inline">
                      Bagikan review & tips memasakmu
                    </span>
                  </div>

                  {/* FORMULIR KIRIM KOMENTAR */}
                  {user ? (
                    <form onSubmit={handleAddCommentSubmit} className="bg-slate-50/90 rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-xs space-y-3">
                      <div className="flex items-center space-x-2.5 mb-1">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-emerald-500 to-teal-400 text-white font-black text-xs flex items-center justify-center shadow-xs">
                          {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
                        </div>
                        <div className="text-xs">
                          <span className="font-bold text-slate-800">{user.name}</span>
                          <span className="text-slate-400 ml-1.5 font-normal">Tulis ulasan atau modifikasi bahan</span>
                        </div>
                      </div>

                      <div className="relative">
                        <label htmlFor="recipe-comment-input" className="sr-only">
                          Tulis komentar resep
                        </label>
                        <textarea
                          id="recipe-comment-input"
                          name="comment"
                          rows="3"
                          value={commentText}
                          onChange={(e) => {
                            setCommentText(e.target.value);
                            if (commentError) setCommentError('');
                          }}
                          onKeyDown={handleCommentKeyDown}
                          placeholder="Tulis pendapatmu... Contoh: Saya coba ganti susu almond dengan oat milk, rasanya tetap creamy dan lezat! 😋"
                          className="w-full bg-white rounded-xl border border-slate-200 p-3.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all resize-y min-h-[80px]"
                          disabled={commentSubmitting}
                          maxLength={500}
                        />
                      </div>

                      {commentError && (
                        <p className="text-xs text-rose-500 font-semibold flex items-center space-x-1" aria-live="polite">
                          <span>⚠️</span>
                          <span>{commentError}</span>
                        </p>
                      )}

                      {commentSuccess && (
                        <p className="text-xs text-emerald-600 font-semibold flex items-center space-x-1" aria-live="polite">
                          <span>✅</span>
                          <span>{commentSuccess}</span>
                        </p>
                      )}

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                        <div className="flex items-center space-x-2 text-[11px] text-slate-400">
                          <kbd className="hidden sm:inline px-1.5 py-0.5 bg-slate-200/60 rounded text-[10px] font-mono text-slate-600">Enter</kbd>
                          <span className="hidden sm:inline">kirim,</span>
                          <kbd className="hidden sm:inline px-1.5 py-0.5 bg-slate-200/60 rounded text-[10px] font-mono text-slate-600">Shift+Enter</kbd>
                          <span className="hidden sm:inline">baris baru •</span>
                          <span>{commentText.length}/500</span>
                        </div>

                        <button
                          type="submit"
                          disabled={commentSubmitting || !commentText.trim()}
                          className={`inline-flex items-center justify-center space-x-2 px-5 py-2.5 rounded-xl font-bold text-xs shadow-xs transition-all ${
                            commentSubmitting || !commentText.trim()
                              ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                              : 'bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white hover:shadow-md hover:shadow-emerald-600/20 cursor-pointer'
                          }`}
                        >
                          {commentSubmitting ? (
                            <>
                              <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                              <span>Mengirim...</span>
                            </>
                          ) : (
                            <>
                              <span>Kirim Komentar</span>
                              <svg className="w-3.5 h-3.5 rotate-45 transform -translate-y-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                              </svg>
                            </>
                          )}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="bg-gradient-to-r from-emerald-50 via-teal-50/60 to-emerald-50 border border-emerald-200/70 rounded-2xl p-5 text-center sm:text-left sm:flex items-center justify-between gap-4">
                      <div className="space-y-1">
                        <p className="font-bold text-slate-900 text-sm flex items-center justify-center sm:justify-start gap-1.5">
                          <span>✨</span>
                          <span>Tertarik ikut berdiskusi tentang resep ini?</span>
                        </p>
                        <p className="text-xs text-slate-600">
                          Masuk ke akunmu untuk membagikan tips memasak, ulasan rasa, atau modifikasi bahan.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setIsLoginModalOpen(true);
                          setIsRegisterMode(false);
                        }}
                        className="mt-3 sm:mt-0 whitespace-nowrap bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow-xs hover:shadow-md transition-all cursor-pointer active:scale-95"
                      >
                        Masuk untuk Komentar
                      </button>
                    </div>
                  )}

                  {/* DAFTAR KOMENTAR */}
                  <div className="space-y-3 pt-1">
                    {commentsLoading ? (
                      <div className="space-y-3 py-2">
                        {[1, 2].map((n) => (
                          <div key={n} className="bg-slate-50 border border-slate-100 rounded-2xl p-4 animate-pulse space-y-2">
                            <div className="flex items-center space-x-2.5">
                              <div className="w-7 h-7 bg-slate-200 rounded-full"></div>
                              <div className="w-24 h-3 bg-slate-200 rounded"></div>
                              <div className="w-16 h-2 bg-slate-100 rounded"></div>
                            </div>
                            <div className="w-3/4 h-3 bg-slate-200 rounded ml-9"></div>
                          </div>
                        ))}
                      </div>
                    ) : comments.length === 0 ? (
                      <div className="text-center py-8 px-4 bg-slate-50/60 rounded-2xl border border-dashed border-slate-200 space-y-2">
                        <span className="text-3xl block">💭</span>
                        <p className="font-bold text-sm text-slate-700">Belum ada diskusi untuk resep ini</p>
                        <p className="text-xs text-slate-400 max-w-sm mx-auto">
                          Jadilah yang pertama memberikan ulasan, tips memasak, atau variasi bahan!
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                        {comments.map((comment) => (
                          <div
                            key={comment.id}
                            className="bg-slate-50/70 hover:bg-slate-50 transition-colors border border-slate-100 rounded-2xl p-4 space-y-2"
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center space-x-2.5">
                                <div className="w-7 h-7 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white font-bold text-xs flex items-center justify-center shadow-xs">
                                  {comment.user_name ? comment.user_name.charAt(0).toUpperCase() : 'U'}
                                </div>
                                <div className="flex items-center space-x-2">
                                  <span className="font-black text-xs text-slate-800">
                                    {comment.user_name || 'Pengguna'}
                                  </span>
                                  {selectedRecipe.author_name && comment.user_name === selectedRecipe.author_name && (
                                    <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-2 py-0.5 rounded-full border border-amber-200/80">
                                      Pembuat Resep
                                    </span>
                                  )}
                                </div>
                              </div>
                              <span className="text-[11px] text-slate-400 font-medium">
                                {formatCommentDate(comment.created_at)}
                              </span>
                            </div>
                            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed pl-9.5 whitespace-pre-line break-words">
                              {comment.content}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* FOOTER */}
      <footer className="bg-white border-t border-slate-200/80 mt-16 py-8">
        <div className="max-w-7xl mx-auto px-4 text-center text-xs text-slate-500 font-medium space-y-2">
          <p>© 2026 HealthyBites Project. All rights reserved.</p>
          <p className="text-slate-400">Dikembangkan oleh Tim Information Systems Gunadarma.</p>
        </div>
      </footer>
    </div>
  );
}